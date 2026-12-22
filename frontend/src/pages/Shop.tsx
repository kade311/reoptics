import { SlidersHorizontal, X } from 'lucide-react'
import { useState } from 'react'
import { useSearchParams } from 'react-router'
import type { Product } from '../api'
import { ShapeIcon } from '../art/Frame'
import { CATEGORY, GENDER, SHAPE } from '../format'
import { useShop, useTitle } from '../store'
import { ProductCard } from '../ui'

const norm = (s: string) => s.toLowerCase().replace(/đ/g, 'd').normalize('NFD').replace(/[\u0300-\u036f]/g, '')
const FACETS: [key: string, label: string, get: (p: Product) => string | null, name: (v: string) => string][] = [
  ['oblik', 'Oblik', (p) => p.shape, (v) => SHAPE[v] ?? v],
  ['za', 'Za koga', (p) => p.gender, (v) => GENDER[v] ?? v],
  ['materijal', 'Materijal', (p) => p.material, (v) => v],
  ['brend', 'Brend', (p) => p.brand, (v) => v],
]

export default function ShopPage() {
  const { products } = useShop()
  const [q, setQ] = useSearchParams()
  const [open, setOpen] = useState(false)
  const cat = q.get('vrsta') ?? ''
  useTitle(CATEGORY[cat] ?? 'Prodavnica')

  const set = (key: string, val: string | null) => {
    const n = new URLSearchParams(q)
    if (val) n.set(key, val); else n.delete(key)
    setQ(n, { replace: true, preventScrollReset: true })
  }
  const toggle = (key: string, v: string) => {
    const n = new URLSearchParams(q), all = n.getAll(key)
    n.delete(key)
    for (const x of all.includes(v) ? all.filter((y) => y !== v) : [...all, v]) n.append(key, v === x ? v : x)
    setQ(n, { replace: true, preventScrollReset: true })
  }
  const inCat = products.filter((p) => !cat || p.category === cat)
  const words = norm(q.get('trazi') ?? '').split(/\s+/).filter(Boolean)
  const base = inCat.filter((p) => {
    const hay = norm([p.name, p.brand, p.material, SHAPE[p.shape ?? ''], CATEGORY[p.category], ...p.variants.map((v) => v.name)].join(' '))
    return words.every((w) => hay.includes(w)) && (!q.get('snizeno') || p.oldPrice) && (!q.get('stanje') || p.variants.some((v) => v.stock > 0))
  })
  // "Za sve" modeli odgovaraju i muškom i ženskom izboru.
  const match = (p: Product, key: string, get: (p: Product) => string | null) => {
    const want = q.getAll(key), v = get(p)
    return !want.length || (v !== null && (want.includes(v) || (key === 'za' && v === 'unisex' && want.some((w) => w === 'muske' || w === 'zenske'))))
  }
  const list = base.filter((p) => FACETS.every(([k, , get]) => match(p, k, get)))
  const sort = q.get('red')
  if (sort === 'jeftinije') list.sort((a, b) => a.price - b.price)
  if (sort === 'skuplje') list.sort((a, b) => b.price - a.price)
  if (sort === 'novo') list.sort((a, b) => b.id - a.id)

  const active = FACETS.reduce((n, [k]) => n + q.getAll(k).length, 0) + (q.get('snizeno') ? 1 : 0) + (q.get('stanje') ? 1 : 0)
  const clear = () => setQ(cat ? { vrsta: cat } : {}, { replace: true, preventScrollReset: true })

  return (
    <div className="wrap page">
      <h1>{CATEGORY[cat] ?? 'Prodavnica'}</h1>
      <div className="tabs" role="group" aria-label="Vrsta proizvoda">
        {[['', 'Sve'], ...Object.entries(CATEGORY)].map(([id, t]) => <button key={id} aria-pressed={cat === id} onClick={() => setQ(id ? { vrsta: id } : {}, { preventScrollReset: true })}>{t}</button>)}
      </div>
      <div className="shop">
        <aside className={open ? 'filters open' : 'filters'} id="filteri" aria-label="Filteri">
          {FACETS.map(([key, label, get, name]) => {
            const vals = [...new Set(inCat.map(get).filter((v): v is string => !!v))].sort((a, b) => name(a).localeCompare(name(b), 'bs'))
            if (vals.length < 2) return null
            return (
              <fieldset key={key}><legend>{label}</legend>
                <div className={key === 'oblik' ? 'shapes' : 'checks'}>
                  {vals.map((v) => key === 'oblik'
                    ? <button key={v} aria-pressed={q.getAll(key).includes(v)} onClick={() => toggle(key, v)}><ShapeIcon shape={v} />{name(v)}</button>
                    : <label key={v}><input type="checkbox" checked={q.getAll(key).includes(v)} onChange={() => toggle(key, v)} />{name(v)}</label>)}
                </div>
              </fieldset>
            )
          })}
          <fieldset><legend>Dostupnost</legend><div className="checks">
            <label><input type="checkbox" checked={!!q.get('stanje')} onChange={(e) => set('stanje', e.target.checked ? '1' : null)} />Na stanju</label>
            <label><input type="checkbox" checked={!!q.get('snizeno')} onChange={(e) => set('snizeno', e.target.checked ? '1' : null)} />Sniženo</label>
          </div></fieldset>
          <button className="btn filters-done" onClick={() => setOpen(false)}>Prikaži {list.length}</button>
        </aside>
        <div>
          <div className="shop-bar">
            <input type="search" aria-label="Pretraga" placeholder="Traži po nazivu, brendu ili boji" value={q.get('trazi') ?? ''} onChange={(e) => set('trazi', e.target.value)} />
            <button className="btn ghost small filters-toggle" aria-expanded={open} aria-controls="filteri" onClick={() => setOpen(!open)}><SlidersHorizontal size={16} /> Filteri{active ? ` (${active})` : ''}</button>
            <select aria-label="Redoslijed" value={sort ?? ''} onChange={(e) => set('red', e.target.value)}>
              <option value="">Preporučeno</option><option value="novo">Najnovije</option><option value="jeftinije">Cijena, niža prva</option><option value="skuplje">Cijena, viša prva</option>
            </select>
          </div>
          <p className="fine shop-count" role="status">{list.length} {list.length % 10 === 1 && list.length % 100 !== 11 ? 'proizvod' : 'proizvoda'}{active > 0 && <button className="link" onClick={clear}><X size={14} /> Poništi filtere</button>}</p>
          {list.length ? <div className="grid three">{list.map((p) => <ProductCard key={p.id} p={p} />)}</div>
            : <div className="empty"><p>Ništa ne odgovara izabranim filterima.</p><button className="btn ghost" onClick={clear}>Poništi filtere</button></div>}
        </div>
      </div>
    </div>
  )
}
