import { ChevronLeft, ChevronRight } from 'lucide-react'
import { useEffect, useState, type FormEvent } from 'react'
import { Link, useSearchParams } from 'react-router'
import { api } from '../api'
import { addDays, DAYS_SHORT, longDate, priceOr, shopNow, weekday } from '../format'
import { useShop, useTitle } from '../store'
import { Field } from '../ui'

export interface Day { date: string; closed: boolean; slots: string[] }
interface Booked { service: string; date: string; time: string; duration: number }

/** Izbor dana i sata; koristi ga i administracija. */
export function SlotPicker({ service, value, onChange, version = 0 }: { service: number; value: { date: string; time: string } | null; onChange: (v: { date: string; time: string } | null) => void; version?: number }) {
  const today = shopNow().date
  const [from, setFrom] = useState(today)
  const [data, setData] = useState<{ days: Day[]; horizon: number } | null>(null)
  const [day, setDay] = useState('')
  const [error, setError] = useState('')
  useEffect(() => {
    const c = new AbortController()
    setError('')
    api<{ days: Day[]; horizon: number }>(`/api/availability?service=${service}&from=${from}&days=7`, { signal: c.signal })
      .then((d) => { setData(d); setDay((old) => (d.days.some((x) => x.date === old && x.slots.length) ? old : d.days.find((x) => x.slots.length)?.date ?? '')) })
      .catch((e) => { if (e.name !== 'AbortError') setError(e.message) })
    return () => c.abort()
  }, [service, from, version])
  const cur = data?.days.find((d) => d.date === day)
  const move = (n: number) => { onChange(null); setData(null); setFrom(addDays(from, n)) }
  return (
    <div className="slots">
      <div className="week">
        <button type="button" className="icon-btn" aria-label="Ranije" disabled={from <= today} onClick={() => move(-7)}><ChevronLeft size={20} /></button>
        <div className="days">
          {Array.from({ length: 7 }, (_, i) => addDays(from, i)).map((d) => {
            const x = data?.days.find((y) => y.date === d)
            return <button type="button" key={d} aria-label={longDate(d)} disabled={!x?.slots.length} aria-pressed={d === day} onClick={() => { setDay(d); onChange(null) }}><span>{DAYS_SHORT[weekday(d)]}</span><b>{+d.slice(8)}.<i> {+d.slice(5, 7)}.</i></b><small>{!x || x.slots.length ? '\u00a0' : x.closed ? 'zatv.' : 'nema'}</small></button>
          })}
        </div>
        <button type="button" className="icon-btn" aria-label="Kasnije" disabled={from >= addDays(today, (data?.horizon ?? 60) - 7)} onClick={() => move(7)}><ChevronRight size={20} /></button>
      </div>
      {error && <p className="error" role="alert">{error}</p>}
      {data && !cur && <p className="empty small">Ove sedmice nema slobodnih termina. Pogledajte narednu.</p>}
      {cur && <div className="times" role="group" aria-label={`Slobodni termini, ${longDate(cur.date)}`}>{cur.slots.map((t) => <button type="button" key={t} aria-pressed={value?.date === cur.date && value.time === t} onClick={() => onChange({ date: cur.date, time: t })}>{t}</button>)}</div>}
    </div>
  )
}

export default function Booking() {
  useTitle('Zakazivanje')
  const { services, settings: s } = useShop()
  const [q, setQ] = useSearchParams()
  const list = services.filter((x) => x.bookable)
  const service = list.find((x) => x.id === Number(q.get('usluga'))) ?? list[0]
  const [slot, setSlot] = useState<{ date: string; time: string } | null>(null)
  const [version, setVersion] = useState(0)
  const [busy, setBusy] = useState(false), [error, setError] = useState(''), [done, setDone] = useState<Booked | null>(null)

  if (!service) return <div className="wrap page narrow"><h1>Zakazivanje</h1><p className="lead">Online zakazivanje trenutno nije dostupno. Nazovite nas na {s.phone}.</p></div>
  if (done) return (
    <div className="wrap page narrow" role="status"><h1>Termin je zakazan</h1>
      <p className="lead">{done.service}, {longDate(done.date)} u {done.time}.</p>
      <p>Čekamo vas na adresi {s.address}, {s.city}. Ako ne možete doći, javite na {s.phone} da oslobodimo termin.</p>
      <Link to="/prodavnica" className="btn">Pogledaj ponudu</Link></div>
  )
  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    if (!slot) return setError('Odaberite dan i vrijeme.')
    const f = Object.fromEntries(new FormData(e.currentTarget))
    setBusy(true); setError('')
    try { setDone(await api<Booked>('/api/appointments', { body: { ...f, ...slot, serviceId: service.id } })); window.scrollTo(0, 0) }
    catch (x) { setError((x as Error).message); if ((x as { status?: number }).status === 409) { setSlot(null); setVersion((n) => n + 1) } }
    finally { setBusy(false) }
  }
  return (
    <div className="wrap page">
      <h1>Zakažite termin</h1>
      <form className="booking" onSubmit={submit}>
        <div>
          <fieldset className="opt"><legend>Usluga</legend><div className="choice">
            {list.map((x) => <label key={x.id} className="pick"><input type="radio" name="usluga" checked={x.id === service.id} onChange={() => { setSlot(null); setQ({ usluga: String(x.id) }, { replace: true, preventScrollReset: true }) }} /><span><b>{x.name}</b><small>{x.summary} {x.duration} min.</small></span><em>{priceOr(x.price)}</em></label>)}
          </div></fieldset>
          <fieldset className="opt"><legend>Dan i vrijeme</legend><SlotPicker service={service.id} value={slot} onChange={(v) => { setSlot(v); setError('') }} version={version} /></fieldset>
        </div>
        <div className="panel form">
          <h2>Vaši podaci</h2>
          <p className={slot ? 'chosen' : 'chosen none'} aria-live="polite">{slot ? `${service.name}, ${longDate(slot.date)} u ${slot.time}` : 'Još niste odabrali vrijeme.'}</p>
          <Field label="Ime i prezime" name="name" autoComplete="name" required minLength={2} maxLength={80} />
          <Field label="Telefon" name="phone" type="tel" autoComplete="tel" required hint="Zovemo samo ako se nešto promijeni." />
          <Field label="E-mail (nije obavezno)" name="email" type="email" autoComplete="email" />
          <Field label="Napomena (nije obavezno)">{(id) => <textarea id={id} name="note" rows={3} maxLength={1000} placeholder="Npr. nosim kontaktna sočiva" />}</Field>
          {error && <p className="error" role="alert">{error}</p>}
          <button className="btn" disabled={busy}>{busy ? 'Zakazujemo…' : 'Potvrdi termin'}</button>
          <p className="fine">Podatke koristimo samo za ovaj termin. <Link to="/privatnost">Više o privatnosti</Link></p>
        </div>
      </form>
    </div>
  )
}
