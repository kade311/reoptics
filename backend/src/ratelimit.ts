import type { Context, MiddlewareHandler } from 'hono'
import { getConnInfo } from '@hono/node-server/conninfo'

// Render stoji iza Cloudflarea, koji sam postavlja cf-connecting-ip.
function clientIp(c: Context) {
  return c.req.header('cf-connecting-ip')
    ?? c.req.header('x-forwarded-for')?.split(',').at(-1)?.trim()
    ?? (() => { try { return getConnInfo(c).remote.address } catch { return undefined } })()
    ?? 'nepoznat'
}

/** Jednostavan limit po IP adresi; dovoljan za jednu instancu servera. */
export function rateLimit(max: number, windowMs: number): MiddlewareHandler {
  const hits = new Map<string, { n: number; reset: number }>()
  return async (c, next) => {
    const now = Date.now()
    if (hits.size > 5000) for (const [k, v] of hits) if (v.reset < now) hits.delete(k)
    const ip = clientIp(c)
    const h = hits.get(ip)
    if (!h || h.reset < now) hits.set(ip, { n: 1, reset: now + windowMs })
    else if (++h.n > max) return c.json({ error: 'Previše pokušaja. Sačekajte nekoliko minuta pa probajte ponovo.' }, 429)
    await next()
  }
}
