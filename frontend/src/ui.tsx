import { Menu, Minus, Plus, ShoppingBag, X } from 'lucide-react'
import { useEffect, useId, useState, type InputHTMLAttributes, type ReactNode } from 'react'
import { Link, NavLink, Outlet, useLocation } from 'react-router'
import { lookOf, ProductArt } from './art/ProductArt'
import { FrameShape } from './art/Frame'
import type { Product, Settings } from './api'
import { DAYS, GENDER, km, openStatus } from './format'
import { useCart, useShop } from './store'

export function Logo() {
  const { settings } = useShop()
  return (
    <Link to="/" className="logo">
      <svg viewBox="-34 -15 68 30" aria-hidden="true"><g fill="none" stroke="currentColor" strokeWidth="4.6"><circle cx="-17" r="11.5" /><circle cx="17" r="11.5" /><path d="M-6 -3Q0 -8 6 -3" /></g></svg>
      {settings.shopName}
    </Link>
  )
}

const NAV = [['/prodavnica', 'Prodavnica'], ['/probaj', 'Isprobaj okvir'], ['/usluge', 'Usluge'], ['/o-nama', 'O nama i kontakt']]

export function Layout() {
  const { settings: s } = useShop()
  const { count } = useCart()
  const loc = useLocation()
  const [open, setOpen] = useState(false)
  useEffect(() => { setOpen(false); if (!loc.hash) window.scrollTo(0, 0) }, [loc.pathname, loc.hash])
  const st = openStatus(s)
  return (
    <>
      <a href="#sadrzaj" className="skip">Preskoči na sadržaj</a>
      <header className="site-head">
        <div className="wrap head-in">
          <Logo />
          <nav className={open ? 'open' : ''} id="meni" aria-label="Glavni meni">{NAV.map(([to, t]) => <NavLink key={to} to={to}>{t}</NavLink>)}</nav>
          <div className="head-act">
            <Link to="/zakazivanje" className="btn small">Zakaži<span className="wide"> pregled</span></Link>
            <Link to="/korpa" className="icon-btn" aria-label={`Korpa, ${count} kom.`}><ShoppingBag size={21} />{count > 0 && <span className="count">{count}</span>}</Link>
            <button className="icon-btn burger" aria-expanded={open} aria-controls="meni" aria-label="Meni" onClick={() => setOpen(!open)}>{open ? <X size={22} /> : <Menu size={22} />}</button>
          </div>
        </div>
      </header>
      <main id="sadrzaj"><Outlet /></main>
      <footer className="site-foot">
        <div className="wrap foot-in">
          <div><Logo /><p>{s.address}, {s.city}<br /><a href={`tel:${s.phone.replace(/[^+\d]/g, '')}`}>{s.phone}</a><br /><a href={`mailto:${s.email}`}>{s.email}</a></p><p className={`status ${st.open ? 'on' : ''}`}>{st.text}</p></div>
          <div><h2>Prodavnica</h2><Link to="/prodavnica?vrsta=okviri">Dioptrijski okviri</Link><Link to="/prodavnica?vrsta=suncane">Sunčane naočale</Link><Link to="/prodavnica?vrsta=sociva">Kontaktna sočiva</Link><Link to="/prodavnica?vrsta=oprema">Njega i oprema</Link></div>
          <div><h2>Pomoć</h2><Link to="/narudzba">Prati narudžbu</Link><Link to="/dostava">Dostava i povrat</Link><Link to="/privatnost">Privatnost</Link><Link to="/zakazivanje">Zakazivanje</Link>
            {s.instagram && <a href={`https://instagram.com/${s.instagram.replace(/^@/, '')}`} rel="noreferrer" target="_blank">Instagram</a>}
            {s.facebook && <a href={`https://facebook.com/${s.facebook.replace(/^@/, '')}`} rel="noreferrer" target="_blank">Facebook</a>}</div>
          <div><h2>Radno vrijeme</h2><HoursTable s={s} /></div>
        </div>
      </footer>
    </>
  )
}

export function HoursTable({ s }: { s: Settings }) {
  // Uzastopni dani s istim vremenom idu u jedan red.
  const rows: { from: number; to: number; text: string }[] = []
  s.hours.forEach((h, i) => {
    const text = h ? `${h.open}–${h.close}` : 'zatvoreno', last = rows.at(-1)
    if (last?.text === text) last.to = i
    else rows.push({ from: i, to: i, text })
  })
  return <dl className="hours">{rows.map((r) => <div key={r.from}><dt>{DAYS[r.from]}{r.to > r.from ? ` – ${DAYS[r.to].toLowerCase()}` : ''}</dt><dd>{r.text}</dd></div>)}</dl>
}

export function Price({ p }: { p: { price: number; oldPrice?: number | null } }) {
  return <span className="price">{p.oldPrice ? <><span className="sr">Snižena cijena </span><b className="sale">{km(p.price)}</b> <s>{km(p.oldPrice)}</s></> : <b>{km(p.price)}</b>}</span>
}

export function Swatch({ v }: { v: { color: string; color2: string | null; pattern: string; tint: string | null } }) {
  const bg = v.pattern === 'kornjaca' ? `radial-gradient(circle at 30% 35%, ${v.color2} 0 22%, transparent 24%), radial-gradient(circle at 72% 65%, ${v.color2} 0 26%, transparent 28%), ${v.color}`
    : v.pattern === 'prelaz' ? `linear-gradient(${v.color}, ${v.color2})`
      : v.pattern === 'prozirna' ? `linear-gradient(135deg, #fff8 0 40%, transparent 60%), ${v.color}` : v.color
  return <span className="swatch" style={{ background: v.tint ? `linear-gradient(90deg, transparent 50%, ${v.tint} 50%), ${bg}` : bg }} />
}

export function ProductCard({ p }: { p: Product }) {
  const [i, setI] = useState(Math.max(0, p.variants.findIndex((v) => v.stock > 0)))
  const v = p.variants[i] ?? p.variants[0]
  const out = p.variants.every((x) => x.stock === 0)
  return (
    <article className="card">
      <Link to={`/proizvod/${p.slug}?boja=${v.id}`} className="card-link">
        <div className="tile"><ProductArt p={p} v={v} />{out ? <span className="tag">Nema na stanju</span> : p.oldPrice && <span className="tag sale">Sniženo</span>}</div>
        <div className="card-t"><h3>{p.name}</h3><Price p={p} /></div>
        <p className="card-s">{p.brand}{p.material ? `, ${p.material.toLowerCase()}` : ''}{p.gender === 'djecije' ? `, ${GENDER.djecije.toLowerCase()}` : ''}</p>
      </Link>
      {p.variants.length > 1 && (
        <div className="swatches" role="group" aria-label={`Boje za ${p.name}`}>
          {p.variants.map((x, n) => <button key={x.id} aria-label={x.name} title={x.name} aria-pressed={n === i} onClick={() => setI(n)} onPointerEnter={(e) => e.pointerType === 'mouse' && setI(n)}><Swatch v={x} /></button>)}
        </div>
      )}
    </article>
  )
}

export function FrameOf({ p, i = 0 }: { p: Product; i?: number }) {
  return <svg viewBox="-80 -36 160 72" className="frame-art" aria-hidden="true"><FrameShape look={lookOf(p, p.variants[i])} /></svg>
}

export function Field({ label, hint, error, children, ...rest }: { label: string; hint?: string; error?: string; children?: (id: string) => ReactNode } & Omit<InputHTMLAttributes<HTMLInputElement>, 'children'>) {
  const id = useId()
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      {children ? children(id) : <input id={id} {...rest} aria-describedby={hint || error ? `${id}h` : undefined} aria-invalid={error ? true : undefined} />}
      {(error || hint) && <p id={`${id}h`} className={error ? 'error' : 'fine'}>{error || hint}</p>}
    </div>
  )
}

export function Qty({ value, max = 20, onChange, label }: { value: number; max?: number; onChange: (n: number) => void; label: string }) {
  return (
    <div className="qty" role="group" aria-label={label}>
      <button type="button" aria-label="Manje" disabled={value <= 1} onClick={() => onChange(value - 1)}><Minus size={16} /></button>
      <output>{value}</output>
      <button type="button" aria-label="Više" disabled={value >= Math.min(20, max)} onClick={() => onChange(value + 1)}><Plus size={16} /></button>
    </div>
  )
}
