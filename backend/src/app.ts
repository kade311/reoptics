import { Hono, type Context } from 'hono'
import { bodyLimit } from 'hono/body-limit'
import { cors } from 'hono/cors'
import { secureHeaders } from 'hono/secure-headers'
import { z } from 'zod'
import { login, verify, type AuthConfig } from './auth.ts'
import { availability, HORIZON_DAYS, TZ, addDays } from './booking.ts'
import { getProduct, listProducts, listServices } from './catalog.ts'
import type { Db, Queryable } from './db.ts'
import { createOrder, email, orderItems, orderSchema, personName, phone, setOrderStatus, UserError } from './orders.ts'
import { rateLimit } from './ratelimit.ts'
import { getSettings, saveSettings, settingsSchema } from './settings.ts'

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine((d) => {
  const t = new Date(`${d}T00:00:00Z`)
  return !Number.isNaN(+t) && t.toISOString().startsWith(d)
}, 'Neispravan datum.')
const id = z.coerce.number().int().positive().max(2_147_483_647)
const hex = z.string().regex(/^#[0-9a-fA-F]{6}$/)
const money = z.number().int().min(0).max(10_000_000)
const mm = z.number().int().min(1).max(200).nullable()

const appointmentSchema = z.object({
  serviceId: id, date: isoDate, time: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),
  name: personName, phone, email, note: z.string().trim().max(1000).optional(),
})

const productSchema = z.object({
  name: z.string().trim().min(1).max(80),
  brand: z.string().trim().min(1).max(60),
  category: z.enum(['okviri', 'suncane', 'sociva', 'oprema']),
  gender: z.enum(['zenske', 'muske', 'unisex', 'djecije']),
  shape: z.string().max(40).nullable(),
  material: z.string().trim().max(60).nullable(),
  lensWidth: mm, bridge: mm, temple: mm,
  price: money, oldPrice: money.nullable(),
  description: z.string().max(3000),
  attrs: z.record(z.string(), z.union([z.string().max(200), z.number()])),
  featured: z.boolean(), active: z.boolean(),
  variants: z.array(z.object({
    id: id.optional(), name: z.string().trim().min(1).max(60),
    color: hex, color2: hex.nullable(), pattern: z.enum(['puna', 'kornjaca', 'prelaz', 'prozirna']),
    tint: hex.nullable(), stock: z.number().int().min(0).max(100_000), mediaId: z.uuid().nullable(),
  })).min(1, 'Potrebna je bar jedna boja.').max(20),
})
  .refine((p) => p.oldPrice === null || p.oldPrice > p.price, 'Stara cijena mora biti veća od nove.')
  .refine((p) => p.category !== 'sociva' || (typeof p.attrs.powerMin === 'number' && typeof p.attrs.powerMax === 'number' && p.attrs.powerMin <= p.attrs.powerMax), 'Kontaktna sočiva trebaju raspon dioptrija.')

const serviceSchema = z.object({
  name: z.string().trim().min(1).max(80), summary: z.string().trim().max(200), description: z.string().max(3000),
  duration: z.number().int().min(5).max(240), price: money, bookable: z.boolean(), active: z.boolean(), sort: z.number().int().min(0).max(1000),
})

export const slugify = (s: string) =>
  s.toLowerCase().replace(/đ/g, 'dj').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'stavka'

async function body<T extends z.ZodType>(c: Context, schema: T): Promise<z.output<T>> {
  const raw = await c.req.json().catch(() => { throw new UserError('Neispravan zahtjev.') })
  return schema.parse(raw)
}
const paramId = (c: Context) => id.parse(c.req.param('id'))

async function uniqueSlug(q: Queryable, table: 'products' | 'services', base: string) {
  for (let n = 1; ; n++) {
    const slug = n === 1 ? base : `${base}-${n}`
    if (!(await q.query(`select 1 from ${table} where slug = $1`, [slug])).length) return slug
  }
}

function imageMime(b: Uint8Array) {
  const s = Buffer.from(b.subarray(0, 12)).toString('latin1')
  if (s.startsWith('\x89PNG')) return 'image/png'
  if (s.startsWith('\xff\xd8\xff')) return 'image/jpeg'
  if (s.startsWith('RIFF') && s.slice(8, 12) === 'WEBP') return 'image/webp'
  return null
}

export function createApp({ db, auth, origins }: { db: Db; auth: AuthConfig; origins: string[] }) {
  const app = new Hono()

  app.use(secureHeaders({ crossOriginResourcePolicy: 'cross-origin' }))
  app.use('/api/*', cors({ origin: origins, allowHeaders: ['Content-Type', 'Authorization'], maxAge: 86400 }))
  app.use('/api/*', bodyLimit({ maxSize: 2 * 1024 * 1024, onError: (c) => c.json({ error: 'Datoteka je prevelika (najviše 2 MB).' }, 413) }))

  app.onError((e, c) => {
    if (e instanceof UserError) return c.json({ error: e.message }, e.status)
    if (e instanceof z.ZodError) {
      const i = e.issues[0]
      // Poruke pisane u shemama su na našem jeziku; ugrađene engleske zamjenjujemo opštom.
      const own = i.code === 'custom' || /[čćšžđ]|^(Unesite|Potreb|Neisprav|Korpa|Uz )/i.test(i.message)
      return c.json({ error: own ? i.message : `Provjerite polje: ${i.path.join('.') || 'unos'}.`, field: i.path.join('.') }, 400)
    }
    console.error(e)
    return c.json({ error: 'Greška na serveru. Pokušajte ponovo.' }, 500)
  })
  app.notFound((c) => c.json({ error: 'Nije pronađeno.' }, 404))

  // ---------- Javni dio ----------
  app.get('/', (c) => c.json({ ok: true }))
  app.get('/health', (c) => c.json({ ok: true }))

  /** Sve što prodavnici treba u jednom zahtjevu, da buđenje servera košta samo jednom. */
  app.get('/api/shop', async (c) => {
    const [settings, products, services] = await Promise.all([getSettings(db), listProducts(db), listServices(db)])
    return c.json({ settings, products, services })
  })

  app.get('/api/media/:id', async (c) => {
    const mid = z.uuid().safeParse(c.req.param('id'))
    const [m] = mid.success ? await db.query('select mime, bytes from media where id = $1', [mid.data]) : []
    if (!m) return c.notFound()
    return c.body(new Uint8Array(m.bytes), 200, { 'Content-Type': m.mime, 'Cache-Control': 'public, max-age=31536000, immutable' })
  })

  app.get('/api/availability', async (c) => {
    const p = z.object({ service: id, from: isoDate, days: z.coerce.number().int().min(1).max(31).default(7) }).parse(c.req.query())
    const [s] = await db.query('select duration from services where id = $1 and active and bookable', [p.service])
    if (!s) throw new UserError('Ova usluga se ne može zakazati.', 404)
    return c.json({ days: await availability(db, await getSettings(db), s.duration, p.from, p.days), horizon: HORIZON_DAYS })
  })

  const book = async (a: z.output<typeof appointmentSchema>) => {
    const [s] = await db.query('select id, name, duration from services where id = $1 and active and bookable', [a.serviceId])
    if (!s) throw new UserError('Ova usluga se ne može zakazati.', 404)
    const [day] = await availability(db, await getSettings(db), s.duration, a.date, 1)
    if (!day.slots.includes(a.time)) throw new UserError('Taj termin više nije slobodan. Odaberite drugi.', 409)
    try {
      const [row] = await db.query(
        `with t as (select (($2::date + $3::time) at time zone '${TZ}') as s)
         insert into appointments (service_id, service_name, starts_at, ends_at, name, phone, email, note)
         select $1, $4, t.s, t.s + make_interval(mins => $5::int), $6, $7, $8, $9 from t returning id`,
        [s.id, a.date, a.time, s.name, s.duration, a.name, a.phone, a.email || null, a.note || null])
      return { id: row.id, service: s.name, date: a.date, time: a.time, duration: s.duration }
    } catch (e: any) {
      if (e?.code === '23P01') throw new UserError('Taj termin je upravo zauzet. Odaberite drugi.', 409)
      throw e
    }
  }
  const writes = rateLimit(20, 10 * 60_000)
  app.post('/api/appointments', writes, async (c) => {
    const { id: _, ...pub } = await book(await body(c, appointmentSchema))
    return c.json(pub, 201)
  })

  app.post('/api/orders', writes, async (c) => {
    const input = await body(c, orderSchema)
    return c.json(await db.tx((q) => createOrder(q, input)), 201)
  })

  app.post('/api/orders/track', rateLimit(30, 10 * 60_000), async (c) => {
    const p = await body(c, z.object({ number: z.string().trim().max(20), phone }))
    const [o] = await db.query(
      `select o.number, o.status, o.delivery, o.total, o.created_at as "createdAt", o.phone, ${orderItems} from orders o where upper(o.number) = upper($1)`, [p.number])
    // Zadnjih 8 cifara: isti broj može biti upisan sa 061 ili +387 61.
    const tail = (s: string) => s.replace(/\D/g, '').slice(-8)
    if (!o || tail(o.phone) !== tail(p.phone)) throw new UserError('Nema narudžbe s tim brojem i telefonom.', 404)
    return c.json({
      number: o.number, status: o.status, delivery: o.delivery, total: o.total, createdAt: o.createdAt,
      items: o.items.map((i: any) => ({ name: i.name, variantName: i.variantName, qty: i.qty })),
    })
  })

  app.post('/api/messages', writes, async (c) => {
    const m = await body(c, z.object({ name: personName, contact: z.string().trim().min(5, 'Unesite telefon ili e-mail.').max(120), body: z.string().trim().min(5, 'Unesite poruku.').max(3000) }))
    await db.query('insert into messages (name, contact, body) values ($1, $2, $3)', [m.name, m.contact, m.body])
    return c.json({ ok: true }, 201)
  })

  // ---------- Administracija ----------
  app.post('/api/admin/login', rateLimit(10, 15 * 60_000), async (c) => {
    const p = await body(c, z.object({ email: z.string().max(200), password: z.string().max(200) }))
    const token = login(auth, p.email, p.password)
    return token ? c.json({ token }) : c.json({ error: 'Pogrešan e-mail ili lozinka.' }, 401)
  })

  const admin = new Hono()
  admin.use(async (c, next) => {
    const token = c.req.header('Authorization')?.match(/^Bearer (.+)$/)?.[1]
    if (!token || !verify(auth, token)) return c.json({ error: 'Prijavite se ponovo.' }, 401)
    c.header('Cache-Control', 'no-store')
    await next()
  })

  const APPT = `a.id, a.service_id as "serviceId", a.service_name as "serviceName", a.name, a.phone, a.email, a.note, a.status,
    to_char(a.starts_at at time zone '${TZ}', 'YYYY-MM-DD') as date,
    to_char(a.starts_at at time zone '${TZ}', 'HH24:MI') as time,
    to_char(a.ends_at at time zone '${TZ}', 'HH24:MI') as "endTime"`

  admin.get('/overview', async (c) => {
    const [[n], today, sales, low] = await Promise.all([
      db.query(`select
        (select count(*)::int from orders where status = 'nova') as "newOrders",
        (select count(*)::int from messages where not handled) as "newMessages",
        (select coalesce(sum(total), 0)::int from orders where status <> 'otkazana'
          and created_at >= date_trunc('month', now() at time zone '${TZ}') at time zone '${TZ}') as "monthTotal",
        (select count(*)::int from orders where status <> 'otkazana'
          and created_at >= date_trunc('month', now() at time zone '${TZ}') at time zone '${TZ}') as "monthOrders"`),
      db.query(`select ${APPT} from appointments a where a.status <> 'otkazan'
        and (a.starts_at at time zone '${TZ}')::date = (now() at time zone '${TZ}')::date order by a.starts_at`),
      db.query(`select d::date::text as day, coalesce(sum(o.total), 0)::int as total, count(o.id)::int as orders
        from generate_series((now() at time zone '${TZ}')::date - 13, (now() at time zone '${TZ}')::date, interval '1 day') d
        left join orders o on (o.created_at at time zone '${TZ}')::date = d::date and o.status <> 'otkazana'
        group by d order by d`),
      db.query(`select p.id, p.brand || ' ' || p.name as name, v.name as "variantName", v.stock from variants v
        join products p on p.id = v.product_id where p.active and v.stock <= 2 order by v.stock, p.name limit 12`),
    ])
    return c.json({ ...n, today, sales, low })
  })

  admin.get('/orders', async (c) => c.json(await db.query(
    `select o.id, o.number, o.status, o.name, o.phone, o.email, o.delivery, o.address, o.city, o.zip, o.note,
      o.subtotal, o.delivery_fee as "deliveryFee", o.total, o.created_at as "createdAt", ${orderItems}
     from orders o order by o.id desc limit 500`)))
  admin.patch('/orders/:id', async (c) => {
    const { status } = await body(c, z.object({ status: z.enum(['nova', 'potvrdjena', 'u_izradi', 'spremna', 'poslana', 'zavrsena', 'otkazana']) }))
    const oid = paramId(c)
    await db.tx((q) => setOrderStatus(q, oid, status))
    return c.json({ ok: true })
  })

  admin.get('/appointments', async (c) => {
    const { from } = z.object({ from: isoDate }).parse(c.req.query())
    return c.json(await db.query(
      `select ${APPT} from appointments a where (a.starts_at at time zone '${TZ}')::date >= $1::date
        and (a.starts_at at time zone '${TZ}')::date < $2::date order by a.starts_at`, [from, addDays(from, 7)]))
  })
  admin.post('/appointments', async (c) => c.json(await book(await body(c, appointmentSchema)), 201))
  admin.patch('/appointments/:id', async (c) => {
    const { status } = await body(c, z.object({ status: z.enum(['zakazan', 'zavrsen', 'nije_dosao', 'otkazan']) }))
    try {
      const r = await db.query('update appointments set status = $2 where id = $1 returning id', [paramId(c), status])
      if (!r.length) throw new UserError('Termin ne postoji.', 404)
    } catch (e: any) {
      if (e?.code === '23P01') throw new UserError('Taj termin je u međuvremenu zauzeo neko drugi.', 409)
      throw e
    }
    return c.json({ ok: true })
  })

  admin.get('/products', async (c) => c.json(await listProducts(db, true)))
  const saveProduct = async (c: Context, pid: number | null) => {
    const p = await body(c, productSchema)
    const out = await db.tx(async (q) => {
      const cols = [p.name, p.brand, p.category, p.gender, p.shape, p.material, p.lensWidth, p.bridge, p.temple, p.price, p.oldPrice, p.description, JSON.stringify(p.attrs), p.featured, p.active]
      if (pid) {
        const r = await q.query(`update products set name=$1, brand=$2, category=$3, gender=$4, shape=$5, material=$6, lens_width=$7, bridge=$8,
          temple=$9, price=$10, old_price=$11, description=$12, attrs=$13::jsonb, featured=$14, active=$15 where id=$16 returning id`, [...cols, pid])
        if (!r.length) throw new UserError('Proizvod ne postoji.', 404)
      } else {
        const slug = await uniqueSlug(q, 'products', slugify(`${p.brand} ${p.name}`))
        const [r] = await q.query(`insert into products (name, brand, category, gender, shape, material, lens_width, bridge, temple, price, old_price,
          description, attrs, featured, active, slug) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13::jsonb,$14,$15,$16) returning id`, [...cols, slug])
        pid = r.id as number
      }
      const keep = p.variants.flatMap((v) => v.id ?? [])
      await q.query('delete from variants where product_id = $1 and not (id = any($2::int[]))', [pid, keep])
      for (const [sort, v] of p.variants.entries()) {
        const vals = [pid, v.name, v.color, v.color2, v.pattern, v.tint, v.stock, v.mediaId, sort]
        if (v.id) await q.query('update variants set name=$2, color=$3, color2=$4, pattern=$5, tint=$6, stock=$7, media_id=$8, sort=$9 where product_id=$1 and id=$10', [...vals, v.id])
        else await q.query('insert into variants (product_id, name, color, color2, pattern, tint, stock, media_id, sort) values ($1,$2,$3,$4,$5,$6,$7,$8,$9)', vals)
      }
      return getProduct(q, pid!)
    })
    return c.json(out)
  }
  admin.post('/products', (c) => saveProduct(c, null))
  admin.put('/products/:id', (c) => saveProduct(c, paramId(c)))
  admin.delete('/products/:id', async (c) => {
    await db.query('delete from products where id = $1', [paramId(c)])
    return c.json({ ok: true })
  })

  admin.get('/services', async (c) => c.json(await listServices(db, true)))
  admin.post('/services', async (c) => {
    const s = await body(c, serviceSchema)
    await db.query('insert into services (slug, name, summary, description, duration, price, bookable, active, sort) values ($1,$2,$3,$4,$5,$6,$7,$8,$9)',
      [await uniqueSlug(db, 'services', slugify(s.name)), s.name, s.summary, s.description, s.duration, s.price, s.bookable, s.active, s.sort])
    return c.json({ ok: true }, 201)
  })
  admin.put('/services/:id', async (c) => {
    const s = await body(c, serviceSchema)
    const r = await db.query('update services set name=$2, summary=$3, description=$4, duration=$5, price=$6, bookable=$7, active=$8, sort=$9 where id=$1 returning id',
      [paramId(c), s.name, s.summary, s.description, s.duration, s.price, s.bookable, s.active, s.sort])
    if (!r.length) throw new UserError('Usluga ne postoji.', 404)
    return c.json({ ok: true })
  })

  admin.get('/messages', async (c) => c.json(await db.query('select id, name, contact, body, handled, created_at as "createdAt" from messages order by handled, id desc limit 300')))
  admin.patch('/messages/:id', async (c) => {
    const { handled } = await body(c, z.object({ handled: z.boolean() }))
    await db.query('update messages set handled = $2 where id = $1', [paramId(c), handled])
    return c.json({ ok: true })
  })

  admin.put('/settings', async (c) => {
    const s = await body(c, settingsSchema)
    await saveSettings(db, s)
    return c.json(s)
  })

  admin.post('/media', async (c) => {
    const bytes = new Uint8Array(await c.req.arrayBuffer())
    const mime = imageMime(bytes)
    if (!mime) throw new UserError('Podržane su slike JPG, PNG i WebP.')
    const [m] = await db.query('insert into media (mime, bytes) values ($1, $2) returning id', [mime, Buffer.from(bytes)])
    return c.json({ id: m.id }, 201)
  })

  app.route('/api/admin', admin)
  return app
}
