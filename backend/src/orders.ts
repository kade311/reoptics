import { z } from 'zod'
import type { Queryable } from './db.ts'
import { getSettings, type Settings } from './settings.ts'

export class UserError extends Error {
  status: 400 | 404 | 409
  constructor(message: string, status: 400 | 404 | 409 = 400) { super(message); this.status = status }
}

const text = (max: number) => z.string().trim().max(max)
export const phone = text(40).refine((p) => /^[+\d\s/()-]+$/.test(p) && /^\d{6,15}$/.test(p.replace(/\D/g, '')), 'Unesite ispravan broj telefona.')
export const email = z.union([z.literal(''), z.email('Unesite ispravnu e-mail adresu.').max(120)]).optional()
export const personName = text(80).min(2, 'Unesite ime i prezime.')

const quarter = (min: number, max: number) =>
  z.number().min(min).max(max).refine((n) => Number.isInteger(n * 4), 'Dioptrija ide u koracima od 0,25.')
const eye = z.object({
  sph: quarter(-20, 20),
  cyl: quarter(-8, 8),
  axis: z.number().int().min(0).max(180).nullable(),
}).refine((e) => e.cyl === 0 || e.axis !== null, 'Uz cilindar je potrebna i osa.')

const lensConfig = z.object({
  kind: z.literal('stakla'),
  type: z.string().max(40),
  index: z.string().max(40),
  coatings: z.array(z.string().max(40)).max(12),
  rx: z.discriminatedUnion('mode', [
    z.object({ mode: z.literal('unos'), od: eye, os: eye, pd: z.number().min(45).max(80).nullable(), add: quarter(0.5, 4).nullable() }),
    z.object({ mode: z.literal('nalaz') }),
    z.object({ mode: z.literal('pregled') }),
  ]),
})
const contactConfig = z.object({ kind: z.literal('sociva'), power: quarter(-20, 20) })

export const orderSchema = z.object({
  name: personName,
  phone,
  email,
  delivery: z.enum(['dostava', 'preuzimanje']),
  address: text(160).optional(),
  city: text(60).optional(),
  zip: text(12).optional(),
  note: text(1000).optional(),
  items: z.array(z.object({
    variantId: z.number().int().positive(),
    qty: z.number().int().min(1).max(20),
    config: z.union([lensConfig, contactConfig]).nullable().optional(),
  })).min(1, 'Korpa je prazna.').max(30),
}).refine((o) => o.delivery === 'preuzimanje' || (o.address && o.city && o.zip), 'Za dostavu su potrebni adresa, poštanski broj i grad.')
export type OrderInput = z.infer<typeof orderSchema>

type Config = NonNullable<OrderInput['items'][number]['config']>

/** Cijenu uvijek računa server; iznos iz browsera se ne koristi. */
function priceConfig(s: Settings, category: string, attrs: any, config: Config | null | undefined) {
  if (category === 'sociva') {
    if (config?.kind !== 'sociva') throw new UserError('Odaberite dioptriju za kontaktna sočiva.')
    if (config.power < attrs.powerMin || config.power > attrs.powerMax) throw new UserError('Ta dioptrija nije dostupna za odabrana sočiva.')
    return { extra: 0, stored: config }
  }
  if (!config) return { extra: 0, stored: {} }
  if (config.kind !== 'stakla' || (category !== 'okviri' && category !== 'suncane')) throw new UserError('Ovaj proizvod nema opciju stakala.')
  const type = s.lensTypes.find((o) => o.id === config.type)
  const index = s.lensIndexes.find((o) => o.id === config.index)
  const coatings = [...new Set(config.coatings)].map((id) => s.lensCoatings.find((o) => o.id === id))
  if (!type || !index || coatings.some((c) => !c)) throw new UserError('Ponuda stakala se promijenila. Uklonite naočale iz korpe i podesite ih ponovo.', 409)
  const labels = [type.name, index.name, ...coatings.map((c) => c!.name)]
  const extra = type.price + index.price + coatings.reduce((n, c) => n + c!.price, 0)
  return { extra, stored: { ...config, labels } }
}

export async function createOrder(q: Queryable, o: OrderInput) {
  const s = await getSettings(q)
  const lines = []
  // Isti redoslijed zaključavanja za sve narudžbe sprečava deadlock.
  for (const item of [...o.items].sort((a, b) => a.variantId - b.variantId)) {
    const [v] = await q.query(
      `select v.id, v.name as vname, v.stock, p.id as pid, p.name, p.brand, p.category, p.price, p.attrs, p.active
       from variants v join products p on p.id = v.product_id where v.id = $1 for update of v`, [item.variantId])
    if (!v || !v.active) throw new UserError('Jedan od proizvoda više nije u ponudi. Uklonite ga iz korpe.', 409)
    if (v.stock < item.qty)
      throw new UserError(v.stock ? `${v.name} (${v.vname}): na stanju je još ${v.stock} kom.` : `${v.name} (${v.vname}) više nije na stanju.`, 409)
    const { extra, stored } = priceConfig(s, v.category, v.attrs, item.config)
    await q.query('update variants set stock = stock - $2 where id = $1', [v.id, item.qty])
    lines.push({ v, qty: item.qty, unit: v.price + extra, stored })
  }
  const subtotal = lines.reduce((n, l) => n + l.unit * l.qty, 0)
  const fee = o.delivery === 'dostava' && subtotal < s.freeDeliveryFrom ? s.deliveryFee : 0
  const home = o.delivery === 'dostava'
  const [order] = await q.query(
    `insert into orders (number, name, phone, email, delivery, address, city, zip, note, subtotal, delivery_fee, total)
     values ('N-' || nextval('order_number_seq'), $1, $2, $3, $4, $5, $6, $7, $8, $9::int, $10::int, $9::int + $10::int)
     returning id, number, subtotal, delivery_fee as "deliveryFee", total`,
    [o.name, o.phone, o.email || null, o.delivery, home ? o.address : null, home ? o.city : null, home ? o.zip : null, o.note || null, subtotal, fee])
  for (const l of lines)
    await q.query(
      `insert into order_items (order_id, product_id, variant_id, name, variant_name, qty, unit_price, config)
       values ($1, $2, $3, $4, $5, $6, $7, $8::jsonb)`,
      [order.id, l.v.pid, l.v.id, `${l.v.brand} ${l.v.name}`, l.v.vname, l.qty, l.unit, JSON.stringify(l.stored)])
  const { id: _, ...pub } = order
  return pub
}

export async function setOrderStatus(q: Queryable, id: number, status: string) {
  const [o] = await q.query('select status from orders where id = $1 for update', [id])
  if (!o) throw new UserError('Narudžba ne postoji.', 404)
  const was = o.status === 'otkazana', now = status === 'otkazana'
  if (was !== now) {
    // Otkazivanje vraća robu na stanje, a ponovno aktiviranje je opet skida.
    const items = await q.query('select variant_id, qty, name from order_items where order_id = $1 and variant_id is not null order by variant_id', [id])
    for (const i of items) {
      const ok = await q.query('update variants set stock = stock + $2::int where id = $1 and stock + $2::int >= 0 returning id', [i.variant_id, now ? i.qty : -i.qty])
      if (!ok.length) throw new UserError(`Nema dovoljno na stanju za ponovno aktiviranje: ${i.name}.`, 409)
    }
  }
  await q.query('update orders set status = $2 where id = $1', [id, status])
}

export const orderItems = `coalesce((select json_agg(json_build_object(
  'name', i.name, 'variantName', i.variant_name, 'qty', i.qty, 'unitPrice', i.unit_price, 'config', i.config) order by i.id)
  from order_items i where i.order_id = o.id), '[]'::json) as items`
