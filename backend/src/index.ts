import { serve } from '@hono/node-server'
import { createApp } from './app.ts'
import { migrate, openDb } from './db.ts'
import { seedIfEmpty } from './seed.ts'

const prod = process.env.NODE_ENV === 'production'
const need = (name: string, devValue: string) => {
  const v = process.env[name]
  if (v) return v
  if (prod) throw new Error(`Nedostaje varijabla okruženja ${name}.`)
  return devValue
}

const auth = {
  email: need('ADMIN_EMAIL', 'admin@reoptics.ba'),
  password: need('ADMIN_PASSWORD', 'demo-lokalno'),
  secret: need('SESSION_SECRET', 'samo-za-lokalni-razvoj'),
}
if (prod && auth.password.length < 10) throw new Error('ADMIN_PASSWORD mora imati najmanje 10 znakova.')
if (prod && auth.secret.length < 32) throw new Error('SESSION_SECRET mora imati najmanje 32 znaka.')

const db = await openDb(process.env.DATABASE_URL, '.localdb')
await migrate(db)
await seedIfEmpty(db)

const origins = need('CORS_ORIGIN', 'http://localhost:5173').split(',').map((s) => s.trim().replace(/\/$/, '')).filter(Boolean)
const app = createApp({ db, auth, origins })
const port = Number(process.env.PORT ?? 4000)
const server = serve({ fetch: app.fetch, port, hostname: '0.0.0.0' }, () => console.log(`API radi na portu ${port} (${process.env.DATABASE_URL ? 'Postgres' : 'lokalna baza'})`))

for (const sig of ['SIGTERM', 'SIGINT'] as const)
  process.on(sig, () => server.close(() => void db.close().finally(() => process.exit(0))))
