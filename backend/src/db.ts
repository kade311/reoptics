import { readdir, readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import path from 'node:path'
import pg from 'pg'

export type Row = Record<string, any>
export interface Queryable {
  query<T extends Row = Row>(text: string, params?: unknown[]): Promise<T[]>
}
export interface Db extends Queryable {
  tx<T>(fn: (q: Queryable) => Promise<T>): Promise<T>
  exec(sql: string): Promise<void>
  close(): Promise<void>
}

const DATE_OID = 1082

/** Neon u produkciji; ugrađeni Postgres (PGlite) lokalno kad DATABASE_URL nije postavljen. */
export async function openDb(url: string | undefined, localDir?: string): Promise<Db> {
  if (url) return openPg(url)
  if (process.env.NODE_ENV === 'production') throw new Error('DATABASE_URL nije postavljen.')
  return openPglite(localDir)
}

function openPg(url: string): Db {
  pg.types.setTypeParser(DATE_OID, (v) => v)
  const pool = new pg.Pool({ connectionString: url, max: 8, idleTimeoutMillis: 30_000, connectionTimeoutMillis: 15_000 })
  // Neon gasi neaktivne konekcije; bez ovoga bi takva greška srušila proces.
  pool.on('error', (e) => console.error('pg pool:', e.message))
  const wrap = (c: pg.Pool | pg.PoolClient): Queryable => ({
    query: async (text, params) => (await c.query(text, params as any[])).rows as any,
  })
  return {
    ...wrap(pool),
    async tx(fn) {
      const c = await pool.connect()
      let broken: Error | undefined
      try {
        await c.query('begin')
        const out = await fn(wrap(c))
        await c.query('commit')
        return out
      } catch (e) {
        await c.query('rollback').catch((r) => { broken = r })
        throw e
      } finally {
        c.release(broken)
      }
    },
    exec: async (sql) => void (await pool.query(sql)),
    close: () => pool.end(),
  }
}

async function openPglite(dir?: string): Promise<Db> {
  const { PGlite } = await import('@electric-sql/pglite')
  const lite = await PGlite.create({ dataDir: dir, parsers: { [DATE_OID]: (v: string) => v } })
  const wrap = (c: { query: (t: string, p?: any[]) => Promise<{ rows: unknown[] }> }): Queryable => ({
    query: async (text, params) => (await c.query(text, params as any[])).rows as any,
  })
  return {
    ...wrap(lite),
    tx: (fn) => lite.transaction((t) => fn(wrap(t))) as any,
    exec: async (sql) => void (await lite.exec(sql)),
    close: () => lite.close(),
  }
}

const MIGRATIONS = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'migrations')

export async function migrate(db: Db) {
  await db.exec('create table if not exists schema_migrations (name text primary key, applied_at timestamptz not null default now())')
  const files = (await readdir(MIGRATIONS)).filter((f) => f.endsWith('.sql')).sort()
  for (const name of files) {
    const sql = await readFile(path.join(MIGRATIONS, name), 'utf8')
    await db.tx(async (q) => {
      await q.query('select pg_advisory_xact_lock(727001)')
      if ((await q.query('select 1 from schema_migrations where name = $1', [name])).length) return
      for (const stmt of splitSql(sql)) await q.query(stmt)
      await q.query('insert into schema_migrations (name) values ($1)', [name])
      console.log('Migracija primijenjena:', name)
    })
  }
}

/** Migracije su obični DDL bez funkcija, pa je dovoljno podijeliti po ";" na kraju reda. */
const splitSql = (sql: string) =>
  sql.replace(/^\s*--.*$/gm, '').split(/;\s*$/m).map((s) => s.trim()).filter(Boolean)
