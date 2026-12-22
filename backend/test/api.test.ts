import assert from 'node:assert/strict'
import { after, before, test } from 'node:test'
import { createApp } from '../src/app.ts'
import { addDays, weekday } from '../src/booking.ts'
import { migrate, openDb, type Db } from '../src/db.ts'
import { seedIfEmpty } from '../src/seed.ts'

let db: Db, app: ReturnType<typeof createApp>, token = '', ip = 0
before(async () => {
  db = await openDb(process.env.TEST_DATABASE_URL)
  await migrate(db)
  await migrate(db) // ponovno pokretanje ne smije ništa pokvariti
  await seedIfEmpty(db)
  await seedIfEmpty(db)
  app = createApp({ db, auth: { email: 'a@b.ba', password: 'tajna-lozinka', secret: 's' }, origins: ['http://x'] })
  token = (await call('POST', '/api/admin/login', { email: 'A@b.ba', password: 'tajna-lozinka' })).json.token
})
after(() => db.close())

async function call(method: string, path: string, body?: unknown, auth = false) {
  const r = await app.request(path, {
    method,
    headers: { 'Content-Type': 'application/json', 'cf-connecting-ip': `10.0.0.${++ip}`, ...(auth ? { Authorization: `Bearer ${token}` } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  })
  return { status: r.status, json: (await r.json()) as any }
}
const shop = async () => (await call('GET', '/api/shop')).json
const find = async (name: string) => (await shop()).products.find((p: any) => p.name === name)
const buyer = { name: 'Test Kupac', phone: '061 123 456', delivery: 'preuzimanje' }
const nextOpen = (n = 3) => { let d = addDays(new Date().toISOString().slice(0, 10), n); while (weekday(d) > 4) d = addDays(d, 1); return d }

test('katalog', async () => {
  const s = await shop()
  assert.equal(s.products.length, 25)
  assert.equal(s.services.length, 6)
  assert.ok(s.products.every((p: any) => p.variants.length))
})

test('narudžba: server računa cijenu, skida i vraća stanje', async () => {
  const una = await find('Una'), v = una.variants[0]
  const zero = { sph: -1.25, cyl: -0.5, axis: 90 }
  const config = { kind: 'stakla', type: 'jednojacinska', index: 'tanka', coatings: ['antirefleks', 'antirefleks'], rx: { mode: 'unos', od: zero, os: zero, pd: 63, add: null } }
  const r = await call('POST', '/api/orders', { ...buyer, items: [{ variantId: v.id, qty: 2, config, price: 1 }] })
  assert.equal(r.status, 201)
  assert.equal(r.json.total, 2 * (18900 + 6000 + 6000 + 3000))
  assert.equal((await find('Una')).variants[0].stock, v.stock - 2)
  const [o] = (await call('GET', '/api/admin/orders', undefined, true)).json
  assert.equal(o.items[0].config.rx.od.axis, 90)
  await call('PATCH', `/api/admin/orders/${o.id}`, { status: 'otkazana' }, true)
  await call('PATCH', `/api/admin/orders/${o.id}`, { status: 'otkazana' }, true)
  assert.equal((await find('Una')).variants[0].stock, v.stock)
  assert.equal((await call('POST', '/api/orders/track', { number: r.json.number.toLowerCase(), phone: '+387 61 123 456' })).json.status, 'otkazana')
  assert.equal((await call('POST', '/api/orders/track', { number: r.json.number, phone: '062 999 999' })).status, 404)
})

test('narudžba: prevelika količina ne mijenja stanje', async () => {
  const una = await find('Una'), [a, b] = una.variants
  const r = await call('POST', '/api/orders', { ...buyer, items: [{ variantId: a.id, qty: 1 }, { variantId: b.id, qty: 20 }] })
  assert.equal(r.status, 409)
  assert.equal((await find('Una')).variants[0].stock, a.stock)
})

test('narudžba: dostava, sočiva i neispravan unos', async () => {
  const soc = (await find('Dnevna 30')).variants[0].id
  const home = { ...buyer, delivery: 'dostava', address: 'A 1', city: 'Zenica', zip: '72000' }
  assert.equal((await call('POST', '/api/orders', { ...home, items: [{ variantId: soc, qty: 1, config: { kind: 'sociva', power: -2.25 } }] })).json.total, 3900 + 900)
  assert.equal((await call('POST', '/api/orders', { ...home, items: [{ variantId: soc, qty: 4, config: { kind: 'sociva', power: -2.25 } }] })).json.deliveryFee, 0)
  assert.equal((await call('POST', '/api/orders', { ...home, items: [{ variantId: soc, qty: 1 }] })).status, 400)
  assert.equal((await call('POST', '/api/orders', { ...home, items: [{ variantId: soc, qty: 1, config: { kind: 'sociva', power: -2.3 } }] })).status, 400)
  assert.equal((await call('POST', '/api/orders', { ...home, zip: '', items: [{ variantId: soc, qty: 1, config: { kind: 'sociva', power: -2 } }] })).status, 400)
  assert.match((await call('POST', '/api/orders', { ...buyer, phone: 'abc', items: [{ variantId: soc, qty: 1 }] })).json.error, /telefon/)
})

test('termini: istovremeni pokušaji, preklapanje, nedjelja', async () => {
  const s = (await shop()).services, vid = s[0].id, sociva = s[2].id
  const date = nextOpen()
  const a = { serviceId: vid, date, time: '10:00', name: 'Ana A', phone: '061222333' }
  const rs = await Promise.all([1, 2, 3].map(() => call('POST', '/api/appointments', a)))
  assert.deepEqual(rs.map((r) => r.status).sort(), [201, 409, 409])
  const day = (await call('GET', `/api/availability?service=${sociva}&from=${date}&days=1`)).json.days[0]
  assert.ok(!day.slots.includes('09:30') && !day.slots.includes('10:00') && day.slots.includes('09:00') && day.slots.includes('10:30'))
  assert.equal(day.slots.at(-1), '18:00')
  assert.equal((await call('POST', '/api/appointments', { ...a, time: '10:10' })).status, 409)
  let sun = date; while (weekday(sun) !== 6) sun = addDays(sun, 1)
  assert.equal((await call('POST', '/api/appointments', { ...a, date: sun })).status, 409)
  const list = (await call('GET', `/api/admin/appointments?from=${date}`, undefined, true)).json
  assert.equal(list[0].time, '10:00')
  await call('PATCH', `/api/admin/appointments/${list[0].id}`, { status: 'otkazan' }, true)
  assert.equal((await call('POST', '/api/appointments', a)).status, 201)
  assert.equal((await call('PATCH', `/api/admin/appointments/${list[0].id}`, { status: 'zakazan' }, true)).status, 409)
})

test('admin: zaštita, proizvodi, slike, postavke', async () => {
  for (const p of ['overview', 'orders', 'products', 'messages']) assert.equal((await call('GET', `/api/admin/${p}`)).status, 401)
  assert.equal((await call('POST', '/api/admin/login', { email: 'a@b.ba', password: 'x' })).status, 401)
  assert.equal((await app.request('/api/admin/orders', { headers: { Authorization: `Bearer ${Date.now() + 1e9}.abc` } })).status, 401)

  const una = await find('Una')
  const { id, slug, createdAt, ...edit } = una
  const saved = await call('PUT', `/api/admin/products/${id}`, { ...edit, price: 100, variants: edit.variants.slice(1) }, true)
  assert.equal(saved.json.price, 100)
  assert.equal(saved.json.variants.length, 2)
  const neu = await call('POST', '/api/admin/products', { ...edit, name: 'Šđčćž', variants: [{ ...edit.variants[0], id: undefined }] }, true)
  assert.equal(neu.json.slug, 'drina-studio-sdjccz')
  assert.equal((await call('DELETE', `/api/admin/products/${neu.json.id}`, undefined, true)).status, 200)

  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64')
  const up = await app.request('/api/admin/media', { method: 'POST', headers: { Authorization: `Bearer ${token}` }, body: png })
  const img = await app.request(`/api/media/${((await up.json()) as any).id}`)
  assert.equal(img.headers.get('content-type'), 'image/png')
  assert.deepEqual(Buffer.from(await img.arrayBuffer()), png)
  const bad = await app.request('/api/admin/media', { method: 'POST', headers: { Authorization: `Bearer ${token}` }, body: '<svg onload=alert(1)>' })
  assert.equal(bad.status, 400)

  const { settings } = await shop()
  assert.equal((await call('PUT', '/api/admin/settings', { ...settings, shopName: 'Optika Test' }, true)).status, 200)
  assert.equal((await shop()).settings.shopName, 'Optika Test')
  assert.equal((await call('PUT', '/api/admin/settings', { ...settings, accent: 'red;}' }, true)).status, 400)
  assert.equal((await call('GET', '/api/admin/overview', undefined, true)).json.sales.length, 14)
})
