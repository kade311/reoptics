import { ChevronLeft, ChevronRight, Plus } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { Link } from 'react-router'
import type { ItemConfig } from '../api'
import { addDays, configLines, dateTime, DAYS, km, longDate, ORDER_STATUS, shopNow, shortDate, weekday } from '../format'
import { SlotPicker } from '../pages/Booking'
import { useShop } from '../store'
import { Field } from '../ui'
import { useAdmin, useList } from './Admin'

interface Appt { id: number; serviceId: number; serviceName: string; name: string; phone: string; email: string | null; note: string | null; status: string; date: string; time: string; endTime: string }
export interface OverviewData {
  newOrders: number; newMessages: number; monthTotal: number; monthOrders: number
  today: Appt[]; sales: { day: string; total: number; orders: number }[]; low: { id: number; name: string; variantName: string; stock: number }[]
}

export function Overview() {
  const { overview: o } = useAdmin()
  if (!o) return <><h1>Pregled</h1><p>Učitavanje…</p></>
  return (
    <>
      <h1>Pregled</h1>
      <div className="stats">
        <Link to="/admin/narudzbe"><span>Nove narudžbe</span><b>{o.newOrders}</b></Link>
        <Link to="/admin/termini"><span>Termini danas</span><b>{o.today.length}</b></Link>
        <Link to="/admin/poruke"><span>Neodgovorene poruke</span><b>{o.newMessages}</b></Link>
        <div><span>Narudžbe ovog mjeseca</span><b>{km(o.monthTotal)}</b><small>{o.monthOrders} ukupno</small></div>
      </div>
      <div className="adm-two">
        <section className="panel"><h2>Danas u radnji</h2>
          {o.today.length ? <ul className="agenda">{o.today.map((a) => <li key={a.id}><b>{a.time}</b><div>{a.name}<small>{a.serviceName}, {a.phone}</small></div></li>)}</ul> : <p className="fine">Nema zakazanih termina za danas.</p>}</section>
        <section className="panel"><h2>Male zalihe</h2>
          {o.low.length ? <ul className="agenda">{o.low.map((l, i) => <li key={i}><b className={l.stock ? '' : 'error'}>{l.stock}</b><div>{l.name}<small>{l.variantName}</small></div></li>)}</ul> : <p className="fine">Svega ima dovoljno.</p>}</section>
      </div>
      <SalesChart data={o.sales} />
    </>
  )
}

function SalesChart({ data }: { data: OverviewData['sales'] }) {
  const [hover, setHover] = useState<number | null>(null)
  const peak = Math.max(...data.map((d) => d.total))
  const max = niceMax(peak), h = hover === null ? null : data[hover]
  return (
    <section className="panel"><h2>Vrijednost narudžbi, zadnjih 14 dana</h2>
      {peak === 0 ? <p className="fine">Još nema narudžbi u ovom periodu.</p> : (
        <div className="bars" onPointerLeave={() => setHover(null)}>
          {[1, 0.5].map((f) => <div key={f} className="grid-line" style={{ bottom: `calc(24px + (100% - 24px) * ${f})` }}><span>{Math.round((max * f) / 100)} KM</span></div>)}
          {data.map((d, i) => (
            <button key={d.day} className="bar-col" onPointerEnter={() => setHover(i)} onFocus={() => setHover(i)} onBlur={() => setHover(null)} aria-label={`${longDate(d.day)}: ${km(d.total)}, narudžbi: ${d.orders}`}>
              <span className="bar-area"><i style={{ height: `${(d.total / max) * 100}%` }} /></span><small>{shortDate(d.day)}</small>
            </button>
          ))}
          {h && <div className="bar-tip" style={{ left: `clamp(80px, calc(52px + (100% - 52px) * ${(hover! + 0.5) / data.length}), calc(100% - 80px))` }}><b>{km(h.total)}</b>{longDate(h.day)}<br />narudžbi: {h.orders}</div>}
        </div>
      )}
    </section>
  )
}
function niceMax(v: number) {
  const p = 10 ** Math.floor(Math.log10(Math.max(v, 1000)))
  return [1, 2, 4, 5, 10].map((m) => m * p).find((m) => m >= v)!
}

interface Order {
  id: number; number: string; status: string; name: string; phone: string; email: string | null; delivery: string
  address: string | null; city: string | null; zip: string | null; note: string | null; subtotal: number; deliveryFee: number; total: number; createdAt: string
  items: { name: string; variantName: string; qty: number; unitPrice: number; config: ItemConfig }[]
}
export function Orders() {
  const { call, refresh } = useAdmin()
  const { data, error, reload, setError } = useList<Order[]>('/orders')
  const [filter, setFilter] = useState(''), [openId, setOpenId] = useState<number | null>(null)
  const list = data?.filter((o) => !filter || o.status === filter)
  const change = async (o: Order, status: string) => {
    if (status === 'otkazana' && !confirm(`Otkazati narudžbu ${o.number}? Proizvodi se vraćaju na stanje.`)) return
    try { await call(`/orders/${o.id}`, 'PATCH', { status }); await reload(); refresh() } catch (e) { setError((e as Error).message) }
  }
  return (
    <>
      <div className="adm-head"><h1>Narudžbe</h1><select aria-label="Status" value={filter} onChange={(e) => setFilter(e.target.value)}><option value="">Svi statusi</option>{Object.entries(ORDER_STATUS).map(([k, t]) => <option key={k} value={k}>{t}</option>)}</select></div>
      {error && <p className="error" role="alert">{error}</p>}
      {!list ? !error && <p>Učitavanje…</p> : !list.length ? <p className="empty">{filter ? 'Nema narudžbi s ovim statusom.' : 'Još nema narudžbi. Kad kupac naruči, narudžba se pojavi ovdje.'}</p> : (
        <ul className="olist">{list.map((o) => (
          <li key={o.id} className="panel">
            <div className="orow"><button className="link strong" aria-expanded={openId === o.id} onClick={() => setOpenId(openId === o.id ? null : o.id)}>{o.number}</button><span>{o.name}</span><span className="fine">{dateTime(o.createdAt)}</span><b>{km(o.total)}</b>
              <select aria-label={`Status za ${o.number}`} className={`st ${o.status}`} value={o.status} onChange={(e) => void change(o, e.target.value)}>{Object.entries(ORDER_STATUS).map(([k, t]) => <option key={k} value={k}>{t}</option>)}</select></div>
            {openId === o.id && <div className="odetail">
              <div>{o.items.map((i, n) => <div key={n} className="oitem"><b>{i.qty} × {i.name}</b>, {i.variantName}<span>{km(i.unitPrice * i.qty)}</span>{configLines(i.config).map((t) => <p key={t}>{t}</p>)}</div>)}
                <p className="fine">Dostava: {km(o.deliveryFee)}</p></div>
              <div><p><a href={`tel:${o.phone.replace(/[^+\d]/g, '')}`}>{o.phone}</a>{o.email && <><br /><a href={`mailto:${o.email}`}>{o.email}</a></>}</p>
                <p>{o.delivery === 'dostava' ? <>{o.address}<br />{o.zip} {o.city}</> : 'Preuzimanje u radnji'}</p>{o.note && <p>Napomena: {o.note}</p>}</div>
            </div>}
          </li>
        ))}</ul>
      )}
    </>
  )
}

const APPT_STATUS: Record<string, string> = { zakazan: 'Zakazan', zavrsen: 'Završen', nije_dosao: 'Nije došao', otkazan: 'Otkazan' }
export function Appointments() {
  const { call, refresh } = useAdmin()
  const { services } = useShop()
  const today = shopNow().date
  const [from, setFrom] = useState(addDays(today, -weekday(today)))
  const { data, error, reload, setError } = useList<Appt[]>(`/appointments?from=${from}`)
  const [adding, setAdding] = useState(false)
  const bookable = services.filter((s) => s.bookable)
  const [service, setService] = useState(bookable[0]?.id ?? 0), [slot, setSlot] = useState<{ date: string; time: string } | null>(null), [formError, setFormError] = useState('')
  const change = async (a: Appt, status: string) => { try { await call(`/appointments/${a.id}`, 'PATCH', { status }); await reload(); refresh() } catch (e) { setError((e as Error).message) } }
  const add = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    if (!slot) return setFormError('Odaberite vrijeme.')
    try { await call('/appointments', 'POST', { ...Object.fromEntries(new FormData(e.currentTarget)), ...slot, serviceId: service }); setAdding(false); setSlot(null); setFormError(''); setFrom(addDays(slot.date, -weekday(slot.date))); await reload(); refresh() } catch (x) { setFormError((x as Error).message) }
  }
  return (
    <>
      <div className="adm-head"><h1>Termini</h1><div className="row"><button className="icon-btn" aria-label="Prethodna sedmica" onClick={() => setFrom(addDays(from, -7))}><ChevronLeft size={20} /></button><b>{shortDate(from)} – {shortDate(addDays(from, 6))}</b><button className="icon-btn" aria-label="Naredna sedmica" onClick={() => setFrom(addDays(from, 7))}><ChevronRight size={20} /></button></div>
        {bookable.length > 0 && <button className="btn small" onClick={() => setAdding(!adding)}><Plus size={16} /> Upiši termin</button>}</div>
      {adding && <form className="panel form" onSubmit={add}><h2>Novi termin</h2>
        <Field label="Usluga">{(id) => <select id={id} value={service} onChange={(e) => { setService(+e.target.value); setSlot(null) }}>{bookable.map((s) => <option key={s.id} value={s.id}>{s.name}, {s.duration} min</option>)}</select>}</Field>
        <SlotPicker service={service} value={slot} onChange={setSlot} />
        <div className="split"><Field label="Ime i prezime" name="name" required minLength={2} /><Field label="Telefon" name="phone" type="tel" required /></div><Field label="Napomena" name="note" />
        {formError && <p className="error" role="alert">{formError}</p>}<div className="row"><button className="btn">Sačuvaj termin</button><button type="button" className="btn ghost" onClick={() => setAdding(false)}>Odustani</button></div></form>}
      {error && <p className="error" role="alert">{error}</p>}
      {!data ? !error && <p>Učitavanje…</p> : (
        <div className="week-list">{Array.from({ length: 7 }, (_, i) => addDays(from, i)).map((d) => {
          const day = data.filter((a) => a.date === d)
          return <section key={d} className={d === today ? 'panel today' : 'panel'}><h2>{DAYS[weekday(d)]}, {shortDate(d)}{d === today ? ' (danas)' : ''}</h2>
            {day.length ? <ul className="agenda">{day.map((a) => <li key={a.id} className={a.status}><b>{a.time}–{a.endTime}</b><div>{a.name}, <a href={`tel:${a.phone.replace(/[^+\d]/g, '')}`}>{a.phone}</a><small>{a.serviceName}{a.note ? `. ${a.note}` : ''}</small></div>
              <select aria-label={`Status, ${a.name}`} value={a.status} onChange={(e) => void change(a, e.target.value)}>{Object.entries(APPT_STATUS).map(([k, t]) => <option key={k} value={k}>{t}</option>)}</select></li>)}</ul> : <p className="fine">Nema termina.</p>}</section>
        })}</div>
      )}
    </>
  )
}

export function Messages() {
  const { call, refresh } = useAdmin()
  const { data, error, reload, setError } = useList<{ id: number; name: string; contact: string; body: string; handled: boolean; createdAt: string }[]>('/messages')
  const mark = async (id: number, handled: boolean) => { try { await call(`/messages/${id}`, 'PATCH', { handled }); await reload(); refresh() } catch (e) { setError((e as Error).message) } }
  return (
    <><h1>Poruke</h1>{error && <p className="error" role="alert">{error}</p>}
      {data && (data.length ? <ul className="olist">{data.map((m) => <li key={m.id} className={m.handled ? 'panel dim' : 'panel'}><div className="orow"><b>{m.name}</b><span>{m.contact}</span><span className="fine">{dateTime(m.createdAt)}</span><button className="btn ghost small" onClick={() => void mark(m.id, !m.handled)}>{m.handled ? 'Vrati u neodgovorene' : 'Označi kao odgovoreno'}</button></div><p className="msg">{m.body}</p></li>)}</ul> : <p className="empty">Nema poruka. Ovdje stižu upiti sa stranice "O nama i kontakt".</p>)}</>
  )
}
