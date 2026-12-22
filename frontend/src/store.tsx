import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { api, type ItemConfig, type Product, type Shop, type Variant } from './api'

// ---------- Podaci radnje ----------
interface ShopCtx extends Shop { reload: () => Promise<void> }
const ShopContext = createContext<ShopCtx | null>(null)
export const useShop = () => useContext(ShopContext)!

const lum = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => { const v = parseInt(hex.slice(i, i + 2), 16) / 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4 })
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}
/** Boja radnje dolazi iz postavki; tekst preko nje bira se prema kontrastu. */
export function applyAccent(hex: string) {
  const l = lum(hex), st = document.documentElement.style
  st.setProperty('--accent', hex)
  st.setProperty('--on-accent', 1.05 / (l + 0.05) >= 4.5 ? '#fff' : '#10231e')
  st.setProperty('--accent-text', 1.05 / (l + 0.05) >= 4.5 ? hex : '#10231e')
}

export function ShopProvider({ children }: { children: ReactNode }) {
  const [shop, setShop] = useState<Shop | null>(null)
  const [error, setError] = useState('')
  const [slow, setSlow] = useState(false)

  const load = useCallback(async () => {
    const s = await api<Shop>('/api/shop')
    applyAccent(s.settings.accent)
    setShop(s)
  }, [])

  const start = useCallback(async () => {
    setError(''); setSlow(false)
    const t = setTimeout(() => setSlow(true), 3500)
    try {
      // Besplatni Render server se budi do minutu, pa prvi neuspjeh nije kraj.
      for (let i = 0; ; i++) {
        try { await load(); break } catch (e) { if (i === 4) throw e; await new Promise((r) => setTimeout(r, 2500 * (i + 1))) }
      }
    } catch (e) { setError((e as Error).message) } finally { clearTimeout(t) }
  }, [load])
  useEffect(() => { void start() }, [start])

  const value = useMemo(() => shop && { ...shop, reload: load }, [shop, load])
  if (value) return <ShopContext value={value}>{children}</ShopContext>
  return (
    <div className="boot" role="status">
      <svg viewBox="-60 -30 120 60" width="150" aria-hidden="true"><g fill="none" stroke="currentColor" strokeWidth="5"><circle cx="-29" r="20" /><circle cx="29" r="20" /><path d="M-10 -5Q0 -12 10 -5" /></g></svg>
      {error ? <><p>{error}</p><button className="btn" onClick={() => void start()}>Pokušaj ponovo</button></>
        : <p>{slow ? 'Otvaramo prodavnicu, još malo strpljenja…' : 'Učitavanje…'}</p>}
    </div>
  )
}

// ---------- Korpa ----------
export interface CartItem { key: string; variantId: number; qty: number; config: ItemConfig | null }
export interface CartLine extends CartItem { product: Product; variant: Variant; unit: number }
interface CartCtx {
  lines: CartLine[]; count: number; subtotal: number
  add: (variantId: number, config: ItemConfig | null, qty?: number) => void
  setQty: (key: string, qty: number) => void
  remove: (key: string) => void
  clear: () => void
}
const CartContext = createContext<CartCtx | null>(null)
export const useCart = () => useContext(CartContext)!
const KEY = 'korpa-v1'

const read = (): CartItem[] => {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? '[]')
    return Array.isArray(v) ? v.filter((i) => i && Number.isInteger(i.variantId) && i.qty > 0 && typeof i.key === 'string') : []
  } catch { return [] }
}

export function CartProvider({ children }: { children: ReactNode }) {
  const { products, settings } = useShop()
  const [items, setItems] = useState(read)
  useEffect(() => { try { localStorage.setItem(KEY, JSON.stringify(items)) } catch { /* privatni način rada */ } }, [items])
  useEffect(() => {
    const on = (e: StorageEvent) => { if (e.key === KEY) setItems(read()) }
    window.addEventListener('storage', on)
    return () => window.removeEventListener('storage', on)
  }, [])

  const value = useMemo<CartCtx>(() => {
    const lines = items.flatMap((i): CartLine[] => {
      const product = products.find((p) => p.variants.some((v) => v.id === i.variantId))
      const variant = product?.variants.find((v) => v.id === i.variantId)
      if (!product || !variant) return []
      let unit = product.price
      if (i.config?.kind === 'stakla') {
        const c = i.config
        const parts = [settings.lensTypes.find((o) => o.id === c.type), settings.lensIndexes.find((o) => o.id === c.index), ...c.coatings.map((id) => settings.lensCoatings.find((o) => o.id === id))]
        if (parts.some((p) => !p)) return []
        unit += parts.reduce((n, p) => n + p!.price, 0)
      }
      return [{ ...i, product, variant, unit }]
    })
    return {
      lines,
      count: lines.reduce((n, l) => n + l.qty, 0),
      subtotal: lines.reduce((n, l) => n + l.qty * l.unit, 0),
      add: (variantId, config, qty = 1) => {
        const key = `${variantId}:${JSON.stringify(config)}`
        setItems((all) => (all.some((i) => i.key === key) ? all.map((i) => (i.key === key ? { ...i, qty: Math.min(20, i.qty + qty) } : i)) : [...all, { key, variantId, qty, config }]))
      },
      setQty: (key, qty) => setItems((all) => all.map((i) => (i.key === key ? { ...i, qty: Math.max(1, Math.min(20, qty)) } : i))),
      remove: (key) => setItems((all) => all.filter((i) => i.key !== key)),
      clear: () => setItems([]),
    }
  }, [items, products, settings])
  return <CartContext value={value}>{children}</CartContext>
}

export function useTitle(title?: string) {
  const { settings } = useShop()
  useEffect(() => { document.title = title ? `${title} | ${settings.shopName}` : `${settings.shopName}, optika ${settings.city}` }, [title, settings.shopName, settings.city])
}
