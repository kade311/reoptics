import { ImageUp, Plus, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { mediaUrl, type Category, type Pattern, type Product, type Variant } from '../api'
import { ProductArt } from '../art/ProductArt'
import { CATEGORY, GENDER, km, SHAPE } from '../format'
import { useShop } from '../store'
import { Field } from '../ui'
import { useAdmin, useList } from './Admin'

type Draft = Omit<Product, 'id' | 'slug' | 'variants'> & { id?: number; variants: (Omit<Variant, 'id'> & { id?: number })[] }
const newVariant = (): Draft['variants'][number] => ({ name: 'Crna', color: '#1B1C1F', color2: null, pattern: 'puna', tint: null, stock: 1, mediaId: null })
const blank = (): Draft => ({ name: '', brand: '', category: 'okviri', gender: 'unisex', shape: 'trapez', material: 'Acetat', lensWidth: 52, bridge: 18, temple: 145, price: 0, oldPrice: null, description: '', attrs: {}, featured: false, active: true, variants: [newVariant()] })
const PATTERN: Record<Pattern, string> = { puna: 'Jednobojna', kornjaca: 'Kornjačevina', prelaz: 'Prelaz', prozirna: 'Prozirna' }

/** Iznos u KM u feninge; prihvata i zarez. */
export const toMinor = (s: string) => { const n = Math.round(Number(s.replace(/\s/g, '').replace(',', '.')) * 100); return Number.isFinite(n) && n >= 0 && s.trim() !== '' ? n : null }
export function Money({ label, value, onChange, optional }: { label: string; value: number | null; onChange: (n: number | null) => void; optional?: boolean }) {
  const [t, setT] = useState(value === null ? '' : (value / 100).toFixed(2).replace('.', ','))
  const bad = t.trim() === '' ? !optional : toMinor(t) === null
  return <Field label={label} inputMode="decimal" value={t} error={bad ? 'Upišite iznos, npr. 149,90' : undefined} onChange={(e) => { setT(e.target.value); if (e.target.value.trim() === '') { if (optional) onChange(null) } else { const n = toMinor(e.target.value); if (n !== null) onChange(n) } }} />
}

/** Smanji fotografiju u browseru prije slanja da baza ostane mala. */
async function shrink(file: File): Promise<Blob> {
  const bmp = await createImageBitmap(file), k = Math.min(1, 1200 / Math.max(bmp.width, bmp.height))
  const c = document.createElement('canvas')
  c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k)
  c.getContext('2d')!.drawImage(bmp, 0, 0, c.width, c.height)
  return new Promise((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error('Slika se ne može obraditi.'))), 'image/webp', 0.85))
}

export function Products() {
  const { data, error, reload } = useList<Product[]>('/products')
  const shop = useShop()
  const [edit, setEdit] = useState<Draft | null>(null), [find, setFind] = useState(''), [saved, setSaved] = useState('')
  if (edit) return <Editor start={edit} close={(msg) => { setEdit(null); setSaved(msg ?? ''); if (msg) { void reload(); void shop.reload().catch(() => {}) } window.scrollTo(0, 0) }} />
  const list = data?.filter((p) => `${p.brand} ${p.name}`.toLowerCase().includes(find.toLowerCase()))
  return (
    <>
      <div className="adm-head"><h1>Proizvodi</h1><input type="search" aria-label="Pretraga proizvoda" placeholder="Traži" value={find} onChange={(e) => setFind(e.target.value)} /><button className="btn small" onClick={() => { setSaved(''); setEdit(blank()) }}><Plus size={16} /> Novi proizvod</button></div>
      {saved && <p className="ok" role="status">{saved}</p>}{error && <p className="error" role="alert">{error}</p>}
      {list && <div className="table-wrap"><table className="ptable"><thead><tr><th>Proizvod</th><th>Vrsta</th><th>Cijena</th><th>Stanje</th><th><span className="sr">Radnje</span></th></tr></thead>
        <tbody>{list.map((p) => { const n = p.variants.reduce((a, v) => a + v.stock, 0); return <tr key={p.id} className={p.active ? '' : 'dim'}><td><div className="pcell"><div className="tile mini"><ProductArt p={p} v={p.variants[0]} /></div><div><b>{p.name}</b><small>{p.brand}{p.active ? '' : ', skriveno'}</small></div></div></td><td>{CATEGORY[p.category]}</td><td>{km(p.price)}</td><td className={n ? '' : 'error'}>{n}</td><td><button className="btn ghost small" aria-label={`Uredi ${p.name}`} onClick={() => setEdit(structuredClone(p))}>Uredi</button></td></tr> })}</tbody></table></div>}
      {!data && !error && <p>Učitavanje…</p>}
    </>
  )
}

function Editor({ start, close }: { start: Draft; close: (saved?: string) => void }) {
  const { call } = useAdmin()
  const [d, setD] = useState(start), [error, setError] = useState(''), [busy, setBusy] = useState(false)
  const set = (x: Partial<Draft>) => setD((o) => ({ ...o, ...x }))
  const setV = (i: number, x: Partial<Draft['variants'][number]>) => setD((o) => ({ ...o, variants: o.variants.map((v, n) => (n === i ? { ...v, ...x } : v)) }))
  const frame = d.category === 'okviri' || d.category === 'suncane'
  const num = (k: 'lensWidth' | 'bridge' | 'temple') => ({ type: 'number', min: 1, max: 200, value: d[k] ?? '', onChange: (e: React.ChangeEvent<HTMLInputElement>) => set({ [k]: e.target.value ? +e.target.value : null }) })
  const category = (c: Category) => {
    const f = c === 'okviri' || c === 'suncane'
    set({
      category: c, shape: f ? d.shape ?? 'trapez' : null,
      attrs: c === 'sociva' ? { bc: '8.6', dia: '14.2', pack: 30, period: 'Jednodnevna', powerMin: -10, powerMax: 6, ...d.attrs } : c === 'oprema' ? { art: 'futrola', ...d.attrs } : d.attrs,
      variants: d.variants.map((v) => ({ ...v, tint: c === 'suncane' ? v.tint ?? '#3A3F45' : null })),
    })
  }
  const upload = async (i: number, f?: File) => {
    if (!f) return
    setError('')
    try { setV(i, { mediaId: (await call<{ id: string }>('/media', 'POST', await shrink(f))).id }) } catch (e) { setError((e as Error).message) }
  }
  const save = async () => {
    setBusy(true); setError('')
    const { id, ...rest } = d
    const body = { ...rest, shape: frame ? d.shape : null, material: d.material || null, ...(frame ? {} : { lensWidth: null, bridge: null, temple: null }), variants: d.variants.map((v) => ({ ...v, color2: v.pattern === 'kornjaca' || v.pattern === 'prelaz' ? v.color2 ?? '#3A1D0E' : null })) }
    try { await call(id ? `/products/${id}` : '/products', id ? 'PUT' : 'POST', body); close(`Sačuvano: ${d.brand} ${d.name}.`) } catch (e) { setError((e as Error).message); setBusy(false) }
  }
  const del = async () => {
    if (!confirm(`Trajno obrisati ${d.brand} ${d.name}? Stare narudžbe ostaju sačuvane. Ako želite samo sakriti proizvod, isključite "Vidljivo na sajtu".`)) return
    try { await call(`/products/${d.id}`, 'DELETE'); close(`Obrisano: ${d.brand} ${d.name}.`) } catch (e) { setError((e as Error).message) }
  }
  return (
    <form className="form" onSubmit={(e) => { e.preventDefault(); void save() }}>
      <div className="adm-head"><h1>{d.id ? `${d.brand} ${d.name}` : 'Novi proizvod'}</h1></div>
      <section className="panel form">
        <div className="split"><Field label="Naziv" value={d.name} required maxLength={80} onChange={(e) => set({ name: e.target.value })} /><Field label="Brend" value={d.brand} required maxLength={60} onChange={(e) => set({ brand: e.target.value })} /></div>
        <div className="split"><Field label="Vrsta">{(id) => <select id={id} value={d.category} onChange={(e) => category(e.target.value as Category)}>{Object.entries(CATEGORY).map(([k, t]) => <option key={k} value={k}>{t}</option>)}</select>}</Field>
          <Field label="Za koga">{(id) => <select id={id} value={d.gender} onChange={(e) => set({ gender: e.target.value as Draft['gender'] })}>{Object.entries(GENDER).map(([k, t]) => <option key={k} value={k}>{t}</option>)}</select>}</Field></div>
        <div className="split"><Money label="Cijena, KM" value={d.price} onChange={(n) => set({ price: n ?? 0 })} /><Money label="Stara cijena, KM (za sniženje)" optional value={d.oldPrice} onChange={(n) => set({ oldPrice: n })} /></div>
        {frame && <><div className="split"><Field label="Oblik">{(id) => <select id={id} value={d.shape ?? ''} onChange={(e) => set({ shape: e.target.value })}>{Object.entries(SHAPE).map(([k, t]) => <option key={k} value={k}>{t}</option>)}</select>}</Field>
          <Field label="Materijal" value={d.material ?? ''} maxLength={60} list="materijali" hint='"Metal" i "Titanij" se crtaju kao tanak okvir.' onChange={(e) => set({ material: e.target.value })} /><datalist id="materijali"><option value="Acetat" /><option value="Metal" /><option value="Titanij" /><option value="Acetat i metal" /></datalist></div>
          <div className="split"><Field label="Širina stakla, mm" {...num('lensWidth')} /><Field label="Most, mm" {...num('bridge')} /><Field label="Drška, mm" {...num('temple')} /></div></>}
        {d.category === 'sociva' && <><div className="split">{([['period', 'Zamjena'], ['bc', 'BC'], ['dia', 'Prečnik']] as const).map(([k, t]) => <Field key={k} label={t} value={d.attrs[k] ?? ''} onChange={(e) => set({ attrs: { ...d.attrs, [k]: e.target.value } })} />)}</div>
          <div className="split">{([['pack', 'Komada u kutiji', 1], ['powerMin', 'Dioptrija od', 0.25], ['powerMax', 'Dioptrija do', 0.25]] as const).map(([k, t, step]) => <Field key={k} label={t} type="number" step={step} required value={d.attrs[k] ?? ''} onChange={(e) => set({ attrs: { ...d.attrs, [k]: e.target.value === '' ? '' : +e.target.value } })} />)}</div></>}
        {d.category === 'oprema' && <Field label="Crtež dok nema fotografije">{(id) => <select id={id} value={String(d.attrs.art ?? 'futrola')} onChange={(e) => set({ attrs: { ...d.attrs, art: e.target.value } })}><option value="bocica">Bočica</option><option value="sprej">Sprej</option><option value="futrola">Futrola</option><option value="lancic">Lančić</option></select>}</Field>}
        <Field label="Opis">{(id) => <textarea id={id} rows={4} maxLength={3000} value={d.description} onChange={(e) => set({ description: e.target.value })} />}</Field>
        <div className="checks inline"><label><input type="checkbox" checked={d.active} onChange={(e) => set({ active: e.target.checked })} />Vidljivo na sajtu</label><label><input type="checkbox" checked={d.featured} onChange={(e) => set({ featured: e.target.checked })} />Izdvojeno na početnoj</label></div>
      </section>
      <h2>Boje i stanje</h2>
      {d.variants.map((v, i) => (
        <section className="panel vrow" key={v.id ?? `n${i}`}>
          <div className="tile"><ProductArt p={{ ...d, id: 0, slug: '', variants: [] }} v={{ ...v, id: 0 }} /></div>
          <div className="form">
            <div className="split"><Field label="Naziv boje" value={v.name} required maxLength={60} onChange={(e) => setV(i, { name: e.target.value })} /><Field label="Na stanju, kom." type="number" min={0} required value={v.stock} onChange={(e) => setV(i, { stock: Math.max(0, Math.floor(+e.target.value)) })} /></div>
            <div className="colors">
              {frame && <label>Uzorak<select value={v.pattern} onChange={(e) => setV(i, { pattern: e.target.value as Pattern, color2: v.color2 ?? '#3A1D0E' })}>{Object.entries(PATTERN).map(([k, t]) => <option key={k} value={k}>{t}</option>)}</select></label>}
              <label>Boja<input type="color" value={v.color} onChange={(e) => setV(i, { color: e.target.value })} /></label>
              {(v.pattern === 'kornjaca' || v.pattern === 'prelaz') && <label>Druga boja<input type="color" value={v.color2 ?? '#3A1D0E'} onChange={(e) => setV(i, { color2: e.target.value })} /></label>}
              {d.category === 'suncane' && <label>Boja stakla<input type="color" value={v.tint ?? '#3A3F45'} onChange={(e) => setV(i, { tint: e.target.value })} /></label>}
            </div>
            <div className="row wrap"><label className="btn ghost small"><ImageUp size={16} /> {v.mediaId ? 'Zamijeni fotografiju' : 'Dodaj fotografiju'}<input type="file" accept="image/*" className="sr" onChange={(e) => { void upload(i, e.target.files?.[0]); e.target.value = '' }} /></label>
              {v.mediaId && <button type="button" className="link" onClick={() => setV(i, { mediaId: null })}>Vrati crtež</button>}{v.mediaId && <a className="fine" href={mediaUrl(v.mediaId)} target="_blank" rel="noreferrer">otvori</a>}
              {d.variants.length > 1 && <button type="button" className="link" onClick={() => set({ variants: d.variants.filter((_, n) => n !== i) })}><Trash2 size={15} /> Ukloni boju</button>}</div>
          </div>
        </section>
      ))}
      <button type="button" className="btn ghost" onClick={() => set({ variants: [...d.variants, { ...newVariant(), tint: d.category === 'suncane' ? '#3A3F45' : null }] })}><Plus size={16} /> Dodaj boju</button>
      {error && <p className="error" role="alert">{error}</p>}
      <div className="save-bar"><button className="btn" disabled={busy}>{busy ? 'Čuvamo…' : 'Sačuvaj'}</button><button type="button" className="btn ghost" onClick={() => close()}>Odustani</button>{d.id && <button type="button" className="link danger" onClick={() => void del()}><Trash2 size={15} /> Obriši proizvod</button>}</div>
    </form>
  )
}
