export type Category = 'okviri' | 'suncane' | 'sociva' | 'oprema'
export type Pattern = 'puna' | 'kornjaca' | 'prelaz' | 'prozirna'
export interface Variant {
  id: number; name: string; color: string; color2: string | null; pattern: Pattern
  tint: string | null; stock: number; mediaId: string | null
}
export interface Product {
  id: number; slug: string; name: string; brand: string; category: Category
  gender: 'zenske' | 'muske' | 'unisex' | 'djecije'
  shape: string | null; material: string | null
  lensWidth: number | null; bridge: number | null; temple: number | null
  price: number; oldPrice: number | null; description: string
  attrs: Record<string, string | number>
  featured: boolean; active: boolean; variants: Variant[]
}
export interface Service {
  id: number; slug: string; name: string; summary: string; description: string
  duration: number; price: number; bookable: boolean; active: boolean; sort: number
}
export interface Option { id: string; name: string; desc: string; price: number }
export type Hours = { open: string; close: string } | null
export interface Settings {
  shopName: string; city: string; address: string; phone: string; email: string
  instagram: string; facebook: string; accent: string; about: string
  deliveryFee: number; freeDeliveryFrom: number
  hours: Hours[]; closedDates: string[]
  lensTypes: Option[]; lensIndexes: Option[]; lensCoatings: Option[]
}
export interface Shop { settings: Settings; products: Product[]; services: Service[] }

export interface Eye { sph: number; cyl: number; axis: number | null }
export type Rx = { mode: 'unos'; od: Eye; os: Eye; pd: number | null; add: number | null } | { mode: 'nalaz' } | { mode: 'pregled' }
export type LensConfig = { kind: 'stakla'; type: string; index: string; coatings: string[]; rx: Rx }
export type ItemConfig = LensConfig | { kind: 'sociva'; power: number }

export const API = (import.meta.env.VITE_API_URL ?? 'http://localhost:4000').replace(/\/$/, '')
export const mediaUrl = (id: string) => `${API}/api/media/${id}`

export class ApiError extends Error {
  status: number
  constructor(message: string, status: number) { super(message); this.status = status }
}

export async function api<T>(path: string, init: { method?: string; body?: unknown; token?: string; signal?: AbortSignal } = {}): Promise<T> {
  const headers: Record<string, string> = {}
  let body: BodyInit | undefined
  if (init.body instanceof Blob) body = init.body
  else if (init.body !== undefined) { body = JSON.stringify(init.body); headers['Content-Type'] = 'application/json' }
  if (init.token) headers.Authorization = `Bearer ${init.token}`
  let r: Response
  try {
    r = await fetch(API + path, { method: init.method ?? (body ? 'POST' : 'GET'), headers, body, signal: init.signal })
  } catch (e) {
    if ((e as Error).name === 'AbortError') throw e
    throw new ApiError('Nema veze sa serverom. Provjerite internet i pokušajte ponovo.', 0)
  }
  const json = await r.json().catch(() => null)
  if (!r.ok) throw new ApiError(json?.error ?? 'Server trenutno ne odgovara. Pokušajte ponovo.', r.status)
  return json as T
}
