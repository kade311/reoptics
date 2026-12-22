import { Plus, Trash2 } from 'lucide-react'
import { useState } from 'react'
import type { Option, Service, Settings } from '../api'
import { DAYS, km } from '../format'
import { applyAccent, useShop } from '../store'
import { Field } from '../ui'
import { useAdmin, useList } from './Admin'
import { Money } from './Products'

type SDraft = Omit<Service, 'id' | 'slug'> & { id?: number }
export function ServicesAdmin() {
  const { call } = useAdmin()
  const shop = useShop()
  const { data, error, reload } = useList<Service[]>('/services')
  const [d, setD] = useState<SDraft | null>(null), [err, setErr] = useState('')
  const set = (x: Partial<SDraft>) => setD((o) => ({ ...o!, ...x }))
  const save = async () => {
    const { id, ...raw } = d as SDraft & { slug?: string }
    delete raw.slug
    try { await call(id ? `/services/${id}` : '/services', id ? 'PUT' : 'POST', raw); setD(null); setErr(''); void reload(); void shop.reload().catch(() => {}) } catch (e) { setErr((e as Error).message) }
  }
  if (d) return (
    <form className="form" onSubmit={(e) => { e.preventDefault(); void save() }}><h1>{d.id ? d.name : 'Nova usluga'}</h1><section className="panel form">
      <Field label="Naziv" value={d.name} required maxLength={80} onChange={(e) => set({ name: e.target.value })} /><Field label="Kratak opis" value={d.summary} maxLength={200} onChange={(e) => set({ summary: e.target.value })} />
      <Field label="Detaljan opis">{(id) => <textarea id={id} rows={4} value={d.description} maxLength={3000} onChange={(e) => set({ description: e.target.value })} />}</Field>
      <div className="split"><Money label="Cijena, KM (0 = besplatno)" value={d.price} onChange={(n) => set({ price: n ?? 0 })} /><Field label="Trajanje, min" type="number" min={5} max={240} required value={d.duration} onChange={(e) => set({ duration: +e.target.value })} /><Field label="Redoslijed" type="number" min={0} max={1000} value={d.sort} onChange={(e) => set({ sort: +e.target.value })} /></div>
      <div className="checks inline"><label><input type="checkbox" checked={d.bookable} onChange={(e) => set({ bookable: e.target.checked })} />Može se zakazati online</label><label><input type="checkbox" checked={d.active} onChange={(e) => set({ active: e.target.checked })} />Vidljivo na sajtu</label></div>
      {err && <p className="error" role="alert">{err}</p>}<div className="row"><button className="btn">Sačuvaj</button><button type="button" className="btn ghost" onClick={() => { setD(null); setErr('') }}>Odustani</button></div></section></form>
  )
  return (
    <><div className="adm-head"><h1>Usluge</h1><button className="btn small" onClick={() => setD({ name: '', summary: '', description: '', duration: 30, price: 0, bookable: true, active: true, sort: data?.length ?? 0 })}><Plus size={16} /> Nova usluga</button></div>
      {error && <p className="error">{error}</p>}
      {data && <div className="table-wrap"><table className="ptable"><thead><tr><th>Usluga</th><th>Trajanje</th><th>Cijena</th><th>Online</th><th><span className="sr">Radnje</span></th></tr></thead><tbody>{data.map((s) => <tr key={s.id} className={s.active ? '' : 'dim'}><td><b>{s.name}</b>{!s.active && <small>skriveno</small>}</td><td>{s.duration} min</td><td>{km(s.price)}</td><td>{s.bookable ? 'da' : 'ne'}</td><td><button className="btn ghost small" aria-label={`Uredi ${s.name}`} onClick={() => setD(s)}>Uredi</button></td></tr>)}</tbody></table></div>}</>
  )
}

export function SettingsAdmin() {
  const { call } = useAdmin()
  const shop = useShop()
  const [s, setS] = useState<Settings>(() => structuredClone(shop.settings)), [msg, setMsg] = useState(''), [error, setError] = useState(''), [busy, setBusy] = useState(false), [date, setDate] = useState('')
  const set = (x: Partial<Settings>) => { setS((o) => ({ ...o, ...x })); setMsg('') }
  const text = (k: 'shopName' | 'city' | 'address' | 'phone' | 'email' | 'instagram' | 'facebook') => ({ value: s[k], onChange: (e: React.ChangeEvent<HTMLInputElement>) => set({ [k]: e.target.value }) })
  const save = async () => {
    setBusy(true); setError(''); setMsg('')
    try { await call('/settings', 'PUT', s); applyAccent(s.accent); await shop.reload(); setMsg('Postavke su sačuvane i vide se na sajtu.') } catch (e) { setError((e as Error).message) } finally { setBusy(false) }
  }
  return (
    <form className="form" onSubmit={(e) => { e.preventDefault(); void save() }}>
      <h1>Postavke</h1>
      <section className="panel form"><h2>Radnja</h2>
        <div className="split"><Field label="Naziv" required maxLength={60} {...text('shopName')} /><Field label="Glavna boja">{(id) => <input id={id} type="color" value={s.accent} onChange={(e) => set({ accent: e.target.value })} />}</Field></div>
        <div className="split"><Field label="Adresa" {...text('address')} /><Field label="Grad" required {...text('city')} /></div>
        <div className="split"><Field label="Telefon" {...text('phone')} /><Field label="E-mail" {...text('email')} /></div>
        <div className="split"><Field label="Instagram (korisničko ime)" {...text('instagram')} /><Field label="Facebook (korisničko ime)" {...text('facebook')} /></div>
        <Field label="O nama">{(id) => <textarea id={id} rows={5} maxLength={3000} value={s.about} onChange={(e) => set({ about: e.target.value })} />}</Field></section>
      <section className="panel form"><h2>Radno vrijeme</h2>
        {s.hours.map((h, i) => { const put = (v: Settings['hours'][number]) => set({ hours: s.hours.map((x, n) => (n === i ? v : x)) }); return (
          <div className="hrow" key={i}><label><input type="checkbox" checked={!!h} onChange={(e) => put(e.target.checked ? { open: '09:00', close: '17:00' } : null)} />{DAYS[i]}</label>
            {h ? <><input type="time" aria-label={`${DAYS[i]}, od`} required value={h.open} onChange={(e) => put({ ...h, open: e.target.value })} /><input type="time" aria-label={`${DAYS[i]}, do`} required value={h.close} onChange={(e) => put({ ...h, close: e.target.value })} /></> : <span className="fine">zatvoreno</span>}</div>) })}
        <h3>Neradni datumi</h3><div className="row wrap">{s.closedDates.map((d) => <span key={d} className="chip">{`${+d.slice(8)}. ${+d.slice(5, 7)}. ${d.slice(0, 4)}.`}<button type="button" aria-label="Ukloni datum" onClick={() => set({ closedDates: s.closedDates.filter((x) => x !== d) })}>×</button></span>)}</div>
        <div className="row"><input type="date" aria-label="Novi neradni datum" value={date} onChange={(e) => setDate(e.target.value)} /><button type="button" className="btn ghost small" disabled={!date} onClick={() => { set({ closedDates: [...new Set([...s.closedDates, date])].sort() }); setDate('') }}>Dodaj datum</button></div></section>
      <section className="panel form"><h2>Dostava</h2><div className="split"><Money label="Cijena dostave, KM" value={s.deliveryFee} onChange={(n) => set({ deliveryFee: n ?? 0 })} /><Money label="Besplatno od, KM" value={s.freeDeliveryFrom} onChange={(n) => set({ freeDeliveryFrom: n ?? 0 })} /></div></section>
      <OptionList title="Vrste stakala" list={s.lensTypes} min={1} onChange={(lensTypes) => set({ lensTypes })} />
      <OptionList title="Debljine stakala" list={s.lensIndexes} min={1} onChange={(lensIndexes) => set({ lensIndexes })} />
      <OptionList title="Dodaci na staklima" list={s.lensCoatings} min={0} onChange={(lensCoatings) => set({ lensCoatings })} />
      {error && <p className="error" role="alert">{error}</p>}{msg && <p className="ok" role="status">{msg}</p>}
      <div className="save-bar"><button className="btn" disabled={busy}>{busy ? 'Čuvamo…' : 'Sačuvaj postavke'}</button></div>
    </form>
  )
}

function OptionList({ title, list, min, onChange }: { title: string; list: Option[]; min: number; onChange: (l: Option[]) => void }) {
  const put = (i: number, x: Partial<Option>) => onChange(list.map((o, n) => (n === i ? { ...o, ...x } : o)))
  return (
    <section className="panel form"><h2>{title}</h2>
      {list.map((o, i) => <div key={o.id} className="optrow"><Field label="Naziv" required maxLength={80} value={o.name} onChange={(e) => put(i, { name: e.target.value })} /><Field label="Opis" maxLength={300} value={o.desc} onChange={(e) => put(i, { desc: e.target.value })} /><Money label="Doplata, KM" value={o.price} onChange={(n) => put(i, { price: n ?? 0 })} />
        <button type="button" className="icon-btn" aria-label={`Ukloni ${o.name}`} disabled={list.length <= min} onClick={() => onChange(list.filter((_, n) => n !== i))}><Trash2 size={17} /></button></div>)}
      {list.length < 12 && <button type="button" className="btn ghost small" onClick={() => onChange([...list, { id: `o-${Date.now().toString(36)}`, name: '', desc: '', price: 0 }])}><Plus size={16} /> Dodaj</button>}</section>
  )
}
