import { ArrowRight, MapPin, Phone } from 'lucide-react'
import { useEffect, useRef, useState, type PointerEvent } from 'react'
import { Link } from 'react-router'
import type { Product } from '../api'
import { Face } from '../art/Face'
import { FrameShape, lensPath, ShapeIcon } from '../art/Frame'
import { lookOf, ProductArt } from '../art/ProductArt'
import { openStatus, priceOr, SHAPE } from '../format'
import { useShop, useTitle } from '../store'
import { HoursTable, ProductCard } from '../ui'

export default function Home() {
  useTitle()
  const { settings: s, products, services } = useShop()
  const featured = products.filter((p) => p.featured).slice(0, 8)
  const hero = featured.find((p) => p.category === 'okviri' && p.variants.some((v) => v.pattern === 'kornjaca')) ?? products.find((p) => p.category === 'okviri')
  const pick = (cat: string, n = 0) => products.filter((p) => p.category === cat)[n]
  const cats: [string, string, string, Product | undefined][] = [
    ['okviri', 'Dioptrijski okviri', 'Sa staklima ili bez njih', pick('okviri', 3)],
    ['suncane', 'Sunčane naočale', 'UV400, i s dioptrijom', pick('suncane', 2)],
    ['sociva', 'Kontaktna sočiva', 'Dnevna i mjesečna', pick('sociva')],
    ['oprema', 'Njega i oprema', 'Tečnosti, futrole, lančići', pick('oprema', 2)],
  ]
  return (
    <>
      <section className="hero">
        <div className="wrap hero-in">
          <div className="hero-text">
            <h1>Izmjerimo vid. Napravimo naočale.</h1>
            <p className="lead">Zakažite kontrolu vida u radnji ili izaberite okvir i stakla online. Dostavljamo na adresu ili vas čekamo u radnji.</p>
            <div className="row wrap"><Link to="/zakazivanje" className="btn">Zakaži kontrolu vida</Link><Link to="/prodavnica?vrsta=okviri" className="btn ghost">Pogledaj okvire</Link></div>
          </div>
          {hero && <Chart p={hero} />}
        </div>
      </section>

      <section className="wrap cats" aria-label="Kategorije">
        {cats.map(([id, t, d, p]) => p && (
          <Link key={id} to={`/prodavnica?vrsta=${id}`} className="cat"><ProductArt p={p} v={p.variants[0]} /><h2>{t}</h2><p>{d}</p></Link>
        ))}
      </section>

      {featured.length > 0 && (
        <section className="wrap block">
          <div className="sec-head"><h2>Izdvojeno iz ponude</h2><Link to="/prodavnica" className="more">Cijela ponuda <ArrowRight size={17} /></Link></div>
          <div className="grid">{featured.map((p) => <ProductCard key={p.id} p={p} />)}</div>
        </section>
      )}

      <TryBand products={products} />

      <section className="wrap block svc-home">
        <div className="svc-intro"><h2>Usluge u radnji</h2><p>Termin birate sami, online. Trajanje i cijena su poznati unaprijed.</p><Link to="/usluge" className="more">Detaljno o uslugama <ArrowRight size={17} /></Link></div>
        <ul className="svc-list">
          {services.map((x) => (
            <li key={x.id}><div><h3>{x.name}</h3><p>{x.summary}</p></div><span className="svc-meta">{x.duration} min</span><span className="svc-price">{priceOr(x.price)}</span>
              {x.bookable ? <Link to={`/zakazivanje?usluga=${x.id}`} className="btn ghost small" aria-label={`Zakaži: ${x.name}`}>Zakaži</Link> : <span className="fine">bez zakazivanja</span>}</li>
          ))}
        </ul>
      </section>

      <section className="wrap visit">
        <div><h2>Svratite do nas</h2><p className="visit-status">{openStatus(s).text}</p>
          <p><MapPin size={18} /> <a href={`https://www.openstreetmap.org/search?query=${encodeURIComponent(`${s.address}, ${s.city}`)}`} target="_blank" rel="noreferrer">{s.address}, {s.city}</a></p>
          <p><Phone size={18} /> <a href={`tel:${s.phone.replace(/[^+\d]/g, '')}`}>{s.phone}</a></p></div>
        <HoursTable s={s} />
      </section>
    </>
  )
}

const LINES: [string, number, number][] = [['JASNO', 78, 98], ['VIDITE I', 54, 172], ['SVAKI RED', 37, 228], ['A NAROČITO', 26, 271], ['ONAJ NAJSITNIJI', 17, 304]]

/** Optometrijska tablica: mutna je svuda osim kroz stakla koja posjetilac pomjera. */
function Chart({ p }: { p: Product }) {
  const svg = useRef<SVGSVGElement>(null), glasses = useRef<SVGGElement>(null), clip = useRef<SVGPathElement>(null), sharp = useRef<SVGGElement>(null)
  const target = useRef({ x: 260, y: 170 }), pos = useRef({ x: 170, y: 66 }), touched = useRef(false)

  useEffect(() => {
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches
    const put = ({ x, y }: { x: number; y: number }) => {
      const t = `translate(${x} ${y})`
      glasses.current?.setAttribute('transform', `${t} scale(2.55)`)
      clip.current?.setAttribute('transform', `${t} scale(2.55)`)
      // Blago uvećanje oko sredine naočala, kao kroz pravo staklo.
      sharp.current?.setAttribute('transform', `translate(${-x * 0.07} ${-y * 0.07}) scale(1.07)`)
    }
    if (still) pos.current = { ...target.current }
    let raf = 0, visible = true
    const t0 = performance.now()
    const tick = (now: number) => {
      if (!touched.current && !still) {
        const t = (now - t0) / 1000
        target.current = { x: 260 + Math.sin(t * 0.55) * 62, y: 178 - Math.cos(t * 0.38) * 96 }
      }
      const k = still ? 1 : 0.09
      pos.current.x += (target.current.x - pos.current.x) * k
      pos.current.y += (target.current.y - pos.current.y) * k
      put(pos.current)
      if (visible) raf = requestAnimationFrame(tick)
    }
    const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting; cancelAnimationFrame(raf); if (visible) raf = requestAnimationFrame(tick) })
    io.observe(svg.current!)
    return () => { io.disconnect(); cancelAnimationFrame(raf) }
  }, [])

  const move = (e: PointerEvent) => {
    const m = svg.current?.getScreenCTM()
    if (!m) return
    const q = new DOMPoint(e.clientX, e.clientY).matrixTransform(m.inverse())
    touched.current = true
    target.current = { x: Math.max(110, Math.min(410, q.x)), y: Math.max(50, Math.min(310, q.y)) }
  }
  const text = LINES.map(([t, size, y]) => <text key={t} x="260" y={y} fontSize={size} textAnchor="middle" letterSpacing={size * 0.09}>{t}</text>)
  const look = lookOf(p, p.variants.find((v) => v.pattern === 'kornjaca') ?? p.variants[0])
  return (
    <svg ref={svg} viewBox="0 0 520 350" className="chart" onPointerMove={move} onPointerDown={move} role="img" aria-label="Tablica za provjeru vida koja se izoštri kroz naočale: Jasno vidite i svaki red, a naročito onaj najsitniji">
      <defs>
        <filter id="mutno" x="-10%" y="-10%" width="120%" height="120%"><feGaussianBlur stdDeviation="6.5" /></filter>
        <clipPath id="kroz-stakla"><path ref={clip} d={lensPath(look)} /></clipPath>
      </defs>
      <rect width="520" height="350" rx="14" fill="#fff" />
      <g className="chart-t" filter="url(#mutno)" opacity=".8">{text}</g>
      <g clipPath="url(#kroz-stakla)"><rect width="520" height="350" fill="#fff" /><g ref={sharp} className="chart-t">{text}</g></g>
      <g ref={glasses}><FrameShape look={look} /></g>
    </svg>
  )
}
function TryBand({ products }: { products: Product[] }) {
  const byShape = new Map<string, Product>()
  for (const p of products) if (p.category === 'okviri' && p.gender !== 'djecije' && p.shape && !byShape.has(p.shape)) byShape.set(p.shape, p)
  const list = [...byShape.values()]
  const [i, setI] = useState(Math.min(1, list.length - 1))
  const p = list[i]
  if (!p) return null
  return (
    <section className="band">
      <div className="wrap band-in">
        <svg viewBox="-115 -108 230 254" className="band-face" role="img" aria-label={`Okvir ${p.name} na licu`}><Face id="a" /><g transform="translate(0 3)"><FrameShape look={lookOf(p, p.variants[0])} temples={false} /></g></svg>
        <div>
          <h2>Isto lice, drugi okvir</h2>
          <p>Promijenite oblik i vidite koliko okvir mijenja lice. Isto možete probati na svojoj fotografiji ili preko kamere.</p>
          <div className="shapes" role="group" aria-label="Oblik okvira">
            {list.map((x, n) => <button key={x.id} aria-pressed={n === i} onClick={() => setI(n)}><ShapeIcon shape={x.shape!} />{SHAPE[x.shape!]}</button>)}
          </div>
          <div className="row wrap"><Link to={`/probaj?okvir=${p.slug}`} className="btn">Probaj na svojoj slici</Link><Link to={`/proizvod/${p.slug}`} className="more">{p.brand} {p.name} <ArrowRight size={17} /></Link></div>
        </div>
      </div>
    </section>
  )
}
