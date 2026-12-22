import { Trash2 } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { Link } from 'react-router'
import { api } from '../api'
import { ProductArt } from '../art/ProductArt'
import { configLines, km } from '../format'
import { useCart, useShop, useTitle } from '../store'
import { Field, Qty } from '../ui'

interface Placed { number: string; subtotal: number; deliveryFee: number; total: number }

export default function Cart() {
  const cart = useCart()
  const { settings: s, reload } = useShop()
  const [delivery, setDelivery] = useState<'dostava' | 'preuzimanje'>('dostava')
  const [busy, setBusy] = useState(false), [error, setError] = useState('')
  const [placed, setPlaced] = useState<(Placed & { exam: boolean; pickup: boolean }) | null>(null)
  useTitle(placed ? 'Narudžba primljena' : 'Korpa')

  if (placed) return (
    <div className="wrap page narrow" role="status"><h1>Narudžba je primljena</h1>
      <p className="lead">Broj narudžbe je <b>{placed.number}</b>, ukupno {km(placed.total)}. Zapišite broj, s njim možete pratiti status.</p>
      <p>{placed.pickup ? `Nazvaćemo vas kad bude spremna za preuzimanje na adresi ${s.address}, ${s.city}.` : 'Nazvaćemo vas da potvrdimo narudžbu prije slanja. Plaćate pouzećem.'}</p>
      {placed.exam && <p>Izabrali ste kontrolu vida. Još samo odaberite termin koji vam odgovara.</p>}
      <div className="row wrap">{placed.exam && <Link className="btn" to="/zakazivanje">Zakaži kontrolu vida</Link>}<Link className={placed.exam ? 'btn ghost' : 'btn'} to={`/narudzba?broj=${placed.number}`}>Prati narudžbu</Link></div></div>
  )
  if (!cart.lines.length) return <div className="wrap page narrow"><h1>Korpa je prazna</h1><p className="lead">Izaberite okvir, sunčane naočale ili sočiva i ovdje ćete završiti narudžbu.</p><Link to="/prodavnica" className="btn">Idi u prodavnicu</Link></div>

  const fee = delivery === 'dostava' && cart.subtotal < s.freeDeliveryFrom ? s.deliveryFee : 0
  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const f = Object.fromEntries(new FormData(e.currentTarget))
    setBusy(true); setError('')
    try {
      const r = await api<Placed>('/api/orders', { body: { ...f, delivery, items: cart.lines.map((l) => ({ variantId: l.variantId, qty: l.qty, config: l.config })) } })
      setPlaced({ ...r, pickup: delivery === 'preuzimanje', exam: cart.lines.some((l) => l.config?.kind === 'stakla' && l.config.rx.mode === 'pregled') })
      cart.clear(); window.scrollTo(0, 0)
      void reload().catch(() => {})
    } catch (x) {
      setError((x as Error).message)
      if ((x as { status?: number }).status === 409) void reload().catch(() => {})
    } finally { setBusy(false) }
  }
  return (
    <div className="wrap page">
      <h1>Korpa</h1>
      <div className="cart">
        <ul className="cart-list">
          {cart.lines.map((l) => (
            <li key={l.key}>
              <Link to={`/proizvod/${l.product.slug}?boja=${l.variantId}`} className="tile mini"><ProductArt p={l.product} v={l.variant} /></Link>
              <div className="cart-t"><h2><Link to={`/proizvod/${l.product.slug}?boja=${l.variantId}`}>{l.product.brand} {l.product.name}</Link></h2><p>{l.variant.name}</p>
                {configLines(l.config, s).map((t) => <p key={t} className="fine">{t}</p>)}
                {l.variant.stock < l.qty && <p className="error">{l.variant.stock ? `Na stanju je još ${l.variant.stock} kom.` : 'Više nije na stanju.'}</p>}
                <div className="row"><Qty value={l.qty} max={l.variant.stock} onChange={(n) => cart.setQty(l.key, n)} label={`Količina, ${l.product.name}`} /><button className="link" onClick={() => cart.remove(l.key)}><Trash2 size={15} /> Ukloni</button></div></div>
              <strong>{km(l.unit * l.qty)}</strong>
            </li>
          ))}
        </ul>
        <form className="panel form" onSubmit={submit}>
          <h2>Završi narudžbu</h2>
          <div className="choice two">
            <label className="pick"><input type="radio" name="d" checked={delivery === 'dostava'} onChange={() => setDelivery('dostava')} /><span><b>Dostava</b><small>Plaćanje pouzećem</small></span></label>
            <label className="pick"><input type="radio" name="d" checked={delivery === 'preuzimanje'} onChange={() => setDelivery('preuzimanje')} /><span><b>Preuzimanje</b><small>Plaćanje u radnji</small></span></label>
          </div>
          <Field label="Ime i prezime" name="name" autoComplete="name" required minLength={2} maxLength={80} />
          <Field label="Telefon" name="phone" type="tel" autoComplete="tel" required />
          <Field label="E-mail (nije obavezno)" name="email" type="email" autoComplete="email" />
          {delivery === 'dostava' && <>
            <Field label="Ulica i broj" name="address" autoComplete="street-address" required maxLength={160} />
            <div className="split"><Field label="Poštanski broj" name="zip" autoComplete="postal-code" inputMode="numeric" required maxLength={12} /><Field label="Grad" name="city" autoComplete="address-level2" required maxLength={60} /></div>
          </>}
          <Field label="Napomena (nije obavezno)">{(id) => <textarea id={id} name="note" rows={2} maxLength={1000} />}</Field>
          <dl className="totals"><div><dt>Proizvodi</dt><dd>{km(cart.subtotal)}</dd></div><div><dt>Dostava</dt><dd>{delivery === 'preuzimanje' ? 'u radnji' : fee ? km(fee) : 'besplatno'}</dd></div><div className="sum"><dt>Ukupno</dt><dd>{km(cart.subtotal + fee)}</dd></div></dl>
          {fee > 0 && <p className="fine">Još {km(s.freeDeliveryFrom - cart.subtotal)} do besplatne dostave.</p>}
          {error && <p className="error" role="alert">{error}</p>}
          <button className="btn" disabled={busy}>{busy ? 'Šaljemo…' : 'Naruči'}</button>
          <p className="fine">Naručivanjem prihvatate <Link to="/dostava">uslove dostave i povrata</Link>.</p>
        </form>
      </div>
    </div>
  )
}
