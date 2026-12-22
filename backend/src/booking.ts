import type { Queryable } from './db.ts'
import type { Settings } from './settings.ts'

export const TZ = 'Europe/Sarajevo'
const STEP = 30
const LEAD = 60
export const HORIZON_DAYS = 60

const toMin = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5))
const toTime = (m: number) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`

export function addDays(date: string, n: number) {
  const d = new Date(`${date}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() + n)
  return d.toISOString().slice(0, 10)
}
/** Ponedjeljak = 0 */
export const weekday = (date: string) => (new Date(`${date}T00:00:00Z`).getUTCDay() + 6) % 7

/** Slobodni termini po danima, sve u lokalnom vremenu radnje. */
export async function availability(q: Queryable, s: Settings, duration: number, from: string, days: number) {
  const [now] = await q.query<{ day: string; min: number }>(
    `select (now() at time zone '${TZ}')::date::text as day,
      (extract(hour from now() at time zone '${TZ}') * 60 + extract(minute from now() at time zone '${TZ}'))::int as min`)
  const taken = await q.query<{ day: string; a: number; b: number }>(
    `select (starts_at at time zone '${TZ}')::date::text as day,
      (extract(epoch from (starts_at at time zone '${TZ}')::time) / 60)::int as a,
      (extract(epoch from (starts_at at time zone '${TZ}')::time) / 60 + extract(epoch from ends_at - starts_at) / 60)::int as b
     from appointments
     where status <> 'otkazan'
       and starts_at >= ($1::date::timestamp at time zone '${TZ}')
       and starts_at < (($1::date + $2::int)::timestamp at time zone '${TZ}')`,
    [from, days])

  const last = addDays(now.day, HORIZON_DAYS)
  return Array.from({ length: days }, (_, i) => {
    const date = addDays(from, i)
    const h = s.hours[weekday(date)]
    if (!h || s.closedDates.includes(date) || date < now.day || date > last) return { date, closed: true, slots: [] as string[] }
    const busy = taken.filter((t) => t.day === date)
    const slots: string[] = []
    for (let m = toMin(h.open); m + duration <= toMin(h.close); m += STEP) {
      if (date === now.day && m < now.min + LEAD) continue
      if (busy.some((t) => m < t.b && m + duration > t.a)) continue
      slots.push(toTime(m))
    }
    return { date, closed: false, slots }
  })
}
