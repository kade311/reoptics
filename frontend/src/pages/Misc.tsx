import { useState, type FormEvent } from 'react'
import { Link, useSearchParams } from 'react-router'
import { api } from '../api'
import { ShapeIcon } from '../art/Frame'
import { isFrame, lookOf } from '../art/ProductArt'
import { dateTime, km, ORDER_STATUS, priceOr, SHAPE } from '../format'
import { useShop, useTitle } from '../store'
import { TryOn } from '../TryOn'
import { Field, HoursTable, Price, Swatch } from '../ui'

export function TryPage() {
  useTitle('Isprobaj okvir')
  const { products } = useShop()
  const [q, setQ] = useSearchParams()
  const [cat, setCat] = useState<'okviri' | 'suncane'>(() => (products.find((x) => x.slug === q.get('okvir'))?.category === 'suncane' ? 'suncane' : 'okviri'))
  // Okviri s pravom fotografijom se ne mogu precizno nacrtati na lice osim ako imaju oblik.
  const list = products.filter((p) => isFrame(p) && p.shape && p.category === cat)
  const p = list.find((x) => x.slug === q.get('okvir')) ?? list[0]
  const v = p?.variants.find((x) => x.id === Number(q.get('boja'))) ?? p?.variants[0]
  const go = (okvir: string, boja?: number) => setQ(boja ? { okvir, boja: String(boja) } : { okvir }, { replace: true, preventScrollReset: true })
  return (
    <div className="wrap page">
      <h1>Isprobaj okvir</h1>
      <p className="lead">Izaberite lice, uslikajte se ili dodajte fotografiju. Kad označite oči, okvir se postavi u približno stvarnoj veličini.</p>
      {p && v ? (
        <div className="try">
          <TryOn look={lookOf(p, v)} />
          <div className="try-side">
            <div className="tabs" role="group" aria-label="Vrsta"><button aria-pressed={cat === 'okviri'} onClick={() => setCat('okviri')}>Dioptrijski</button><button aria-pressed={cat === 'suncane'} onClick={() => setCat('suncane')}>Sunčane</button></div>
            <div className="try-now"><div><p className="brand">{p.brand}</p><h2>{p.name}</h2><Price p={p} /></div>
              <div className="swatches lg" role="group" aria-label="Boja">{p.variants.map((x) => <button key={x.id} title={x.name} aria-label={x.name} aria-pressed={x.id === v.id} onClick={() => go(p.slug, x.id)}><Swatch v={x} /></button>)}</div>
              <Link to={`/proizvod/${p.slug}?boja=${v.id}`} className="btn">Izaberi ovaj okvir</Link></div>
            <div className="try-list" role="group" aria-label="Okviri">{list.map((x) => <button key={x.id} aria-pressed={x.id === p.id} onClick={() => go(x.slug)}><ShapeIcon shape={x.shape!} /><b>{x.name}</b><small>{SHAPE[x.shape!] ?? x.shape}</small></button>)}</div>
          </div>
        </div>
      ) : <p>Trenutno nema okvira za probu.</p>}
    </div>
  )
}

export function Services() {
  useTitle('Usluge')
  const { services, settings } = useShop()
  return (
    <div className="wrap page">
      <h1>Usluge</h1>
      <p className="lead">Sve radimo u radnji na adresi {settings.address}. Za ono što traži termin, slobodno vrijeme vidite i birate online.</p>
      <div className="svc-page">
        {services.map((s) => (
          <article key={s.id}><div><h2>{s.name}</h2><p>{s.description || s.summary}</p></div>
            <div className="svc-side"><strong>{priceOr(s.price)}</strong><span>{s.duration} min</span>{s.bookable ? <Link to={`/zakazivanje?usluga=${s.id}`} className="btn" aria-label={`Zakaži: ${s.name}`}>Zakaži termin</Link> : <span className="fine">Dođite bez zakazivanja</span>}</div></article>
        ))}
      </div>
    </div>
  )
}

export function About() {
  useTitle('O nama i kontakt')
  const { settings: s } = useShop()
  const [state, setState] = useState<'idle' | 'busy' | 'done'>('idle')
  const [error, setError] = useState('')
  const send = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const f = Object.fromEntries(new FormData(e.currentTarget))
    setState('busy'); setError('')
    try { await api('/api/messages', { body: f }); setState('done') } catch (x) { setError((x as Error).message); setState('idle') }
  }
  return (
    <div className="wrap page about">
      <div><h1>{s.shopName}</h1>{s.about.split(/\n+/).map((t, i) => <p key={i} className="lead">{t}</p>)}
        <h2>Gdje smo</h2><p><a href={`https://www.openstreetmap.org/search?query=${encodeURIComponent(`${s.address}, ${s.city}`)}`} target="_blank" rel="noreferrer">{s.address}, {s.city}</a><br /><a href={`tel:${s.phone.replace(/[^+\d]/g, '')}`}>{s.phone}</a><br /><a href={`mailto:${s.email}`}>{s.email}</a></p>
        <h2>Radno vrijeme</h2><HoursTable s={s} /></div>
      <section className="panel"><h2>Pišite nam</h2>
        {state === 'done' ? <p className="ok" role="status">Poruka je poslana. Javićemo vam se na kontakt koji ste ostavili.</p> : (
          <form onSubmit={send} className="form">
            <Field label="Ime i prezime" name="name" autoComplete="name" required minLength={2} maxLength={80} />
            <Field label="Telefon ili e-mail" name="contact" required minLength={5} maxLength={120} />
            <Field label="Poruka">{(id) => <textarea id={id} name="body" rows={5} required minLength={5} maxLength={3000} />}</Field>
            {error && <p className="error" role="alert">{error}</p>}
            <button className="btn" disabled={state === 'busy'}>{state === 'busy' ? 'Šaljemo…' : 'Pošalji poruku'}</button>
          </form>
        )}
      </section>
    </div>
  )
}

interface Tracked { number: string; status: string; delivery: string; total: number; createdAt: string; items: { name: string; variantName: string; qty: number }[] }
export function Track() {
  useTitle('Prati narudžbu')
  const [q] = useSearchParams()
  const [o, setO] = useState<Tracked | null>(null), [error, setError] = useState(''), [busy, setBusy] = useState(false)
  const find = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const f = Object.fromEntries(new FormData(e.currentTarget))
    setBusy(true); setError(''); setO(null)
    try { setO(await api('/api/orders/track', { body: f })) } catch (x) { setError((x as Error).message) } finally { setBusy(false) }
  }
  return (
    <div className="wrap page narrow">
      <h1>Prati narudžbu</h1>
      <form onSubmit={find} className="form">
        <Field label="Broj narudžbe" name="number" defaultValue={q.get('broj') ?? ''} placeholder="N-1001" required />
        <Field label="Telefon s narudžbe" name="phone" type="tel" autoComplete="tel" required />
        {error && <p className="error" role="alert">{error}</p>}
        <button className="btn" disabled={busy}>{busy ? 'Tražimo…' : 'Provjeri status'}</button>
      </form>
      {o && <section className="panel" role="status"><h2>{ORDER_STATUS[o.status]}</h2><p>Narudžba {o.number}, primljena {dateTime(o.createdAt)}.</p>
        <ul className="plain-list">{o.items.map((i, n) => <li key={n}>{i.qty} × {i.name}, {i.variantName}</li>)}</ul><p><b>{km(o.total)}</b>, {o.delivery === 'dostava' ? 'dostava na adresu' : 'preuzimanje u radnji'}</p></section>}
    </div>
  )
}

export function Delivery() {
  useTitle('Dostava i povrat')
  const { settings: s } = useShop()
  return (
    <div className="wrap page narrow prose">
      <h1>Dostava i povrat</h1>
      <h2>Dostava</h2><p>Dostava košta {km(s.deliveryFee)}, a za narudžbe od {km(s.freeDeliveryFrom)} je besplatna. Plaćate pouzećem, kad paket stigne. Narudžbu možete preuzeti i u radnji ({s.address}, {s.city}), bez troška dostave.</p>
      <h2>Naočale s dioptrijom</h2><p>Izrada počinje kad potvrdimo dioptriju s vama. Tačan rok vam javljamo telefonom jer zavisi od vrste stakala.</p>
      <h2>Povrat</h2><p>Okvire, sunčane naočale i opremu možete vratiti nekorištene, u originalnom pakovanju. Stakla izrađena po vašoj dioptriji i otvorena kontaktna sočiva ne mogu se vratiti, osim ako postoji greška u izradi.</p>
      <p>Za povrat nas nazovite na {s.phone} ili pišite na {s.email}.</p>
    </div>
  )
}
export function Privacy() {
  useTitle('Privatnost')
  const { settings: s } = useShop()
  return (
    <div className="wrap page narrow prose">
      <h1>Privatnost</h1>
      <h2>Šta čuvamo</h2><p>Kad naručite ili zakažete termin, čuvamo ime, telefon, e-mail i adresu ako ih upišete, te dioptriju ako je dio narudžbe. Podatke koristimo za izradu, dostavu i kontakt oko vaše narudžbe ili termina.</p>
      <h2>Fotografije za probu okvira</h2><p>Slika s kamere ili iz galerije obrađuje se samo u vašem browseru. Ne šalje se na server i nestaje kad zatvorite stranicu.</p>
      <h2>Kolačići</h2><p>Stranica ne koristi kolačiće za praćenje. Sadržaj korpe se pamti samo u vašem browseru.</p>
      <h2>Vaša prava</h2><p>Možete tražiti uvid, ispravku ili brisanje svojih podataka na {s.email} ili {s.phone}.</p>
    </div>
  )
}
