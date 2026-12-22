import { z } from 'zod'
import type { Queryable } from './db.ts'

const hhmm = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/)
const option = z.object({
  id: z.string().regex(/^[a-z0-9-]{1,40}$/),
  name: z.string().trim().min(1).max(80),
  desc: z.string().max(300),
  price: z.number().int().min(0).max(1_000_000),
})

export const settingsSchema = z.object({
  shopName: z.string().trim().min(1).max(60),
  city: z.string().trim().min(1).max(60),
  address: z.string().trim().max(120),
  phone: z.string().trim().max(40),
  email: z.string().trim().max(120),
  instagram: z.string().trim().max(60),
  facebook: z.string().trim().max(60),
  accent: z.string().regex(/^#[0-9a-fA-F]{6}$/),
  about: z.string().max(3000),
  deliveryFee: z.number().int().min(0).max(100_000),
  freeDeliveryFrom: z.number().int().min(0).max(10_000_000),
  /** Ponedjeljak = 0 ... nedjelja = 6. null = zatvoreno. */
  hours: z.array(z.object({ open: hhmm, close: hhmm }).refine((h) => h.open < h.close, 'Otvaranje mora biti prije zatvaranja').nullable()).length(7),
  closedDates: z.array(z.string().regex(/^\d{4}-\d{2}-\d{2}$/)).max(200),
  lensTypes: z.array(option).min(1).max(12),
  lensIndexes: z.array(option).min(1).max(12),
  lensCoatings: z.array(option).max(12),
})
export type Settings = z.infer<typeof settingsSchema>

export async function getSettings(q: Queryable): Promise<Settings> {
  const [row] = await q.query("select value from settings where key = 'shop'")
  if (!row) throw new Error('Postavke radnje ne postoje u bazi.')
  return row.value as Settings
}

export async function saveSettings(q: Queryable, s: Settings) {
  await q.query(
    "insert into settings (key, value) values ('shop', $1::jsonb) on conflict (key) do update set value = excluded.value",
    [JSON.stringify(s)],
  )
}
