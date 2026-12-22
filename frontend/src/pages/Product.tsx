import { Check, ScanFace } from 'lucide-react'
import { useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router'
import type { Eye, ItemConfig, Option, Product, Rx } from '../api'
import { isFrame, ProductArt } from '../art/ProductArt'
import { CATEGORY, diopter, extra, GENDER, km, SHAPE } from '../format'
import { useCart, useShop, useTitle } from '../store'
import { Price, ProductCard, Qty, Swatch } from '../ui'
import NotFound from './NotFound'

export default function ProductPage() {
  const { slug } = useParams()
  const { products } = useShop()
  const p = products.find((x) => x.slug === slug)
  return p ? <Detail key={p.id} p={p} /> : <NotFound />
}

const steps = (min: number, max: number) => Array.from({ length: Math.round((max - min) * 4) + 1 }, (_, i) => min + i / 4)
const zeroEye: Eye = { sph: 0, cyl: 0, axis: null }

function Detail({ p }: { p: Product }) {
  useTitle(`${p.brand} ${p.name}`)
  const { settings: s, products } = useShop()
  const cart = useCart()
  const [q, setQ] = useSearchParams()
  const v = p.variants.find((x) => x.id === Number(q.get('boja'))) ?? p.variants.find((x) => x.stock > 0) ?? p.variants[0]
  const frame = isFrame(p), contact = p.category === 'sociva'

  const [withLens, setWithLens] = useState(false)
  const [type, setType] = useState(s.lensTypes[0].id)
  const [index, setIndex] = useState(s.lensIndexes[0].id)
  const [coatings, setCoatings] = useState<string[]>([])
  const [mode, setMode] = useState<Rx['mode']>('nalaz')
  const [od, setOd] = useState(zeroEye), [os, setOs] = useState(zeroEye)
  const [pd, setPd] = useState(''), [addv, setAddv] = useState('')
  const [power, setPower] = useState(''), [power2, setPower2] = useState('')
  const [qty, setQty] = useState(1)
  const [error, setError] = useState(''), [added, setAdded] = useState(false)

  const price = (list: Option[], id: string) => list.find((o) => o.id === id)?.price ?? 0
  const unit = p.price + (frame && withLens ? price(s.lensTypes, type) + price(s.lensIndexes, index) + coatings.reduce((n, c) => n + price(s.lensCoatings, c), 0) : 0)
  const boxes = contact && power2 !== '' ? qty * 2 : qty
  const inCart = cart.lines.filter((l) => l.variantId === v.id).reduce((n, l) => n + l.qty, 0)
  const left = v.stock - inCart

  const submit = () => {
    setError(''); setAdded(false)
    if (boxes > left) return setError(left > 0 ? `Na stanju je još ${left} kom.` : 'Sve što je na stanju već je u vašoj korpi.')
    if (contact) {
      if (power === '') return setError('Odaberite dioptriju.')
      if (power2 === '' || power2 === power) cart.add(v.id, { kind: 'sociva', power: +power }, boxes)
      else { cart.add(v.id, { kind: 'sociva', power: +power }, qty); cart.add(v.id, { kind: 'sociva', power: +power2 }, qty) }
      return setAdded(true)
    }
    let config: ItemConfig | null = null
    if (frame && withLens) {
      let rx: Rx
      if (mode === 'unos') {
        for (const [n, e] of [['desno', od], ['lijevo', os]] as const)
          if (e.cyl !== 0 && (e.axis === null || !Number.isInteger(e.axis) || e.axis < 0 || e.axis > 180)) return setError(`Uz cilindar za ${n} oko upišite osu od 0 do 180.`)
        const pdn = pd ? Number(pd.replace(',', '.')) : null
        if (pdn !== null && !(pdn >= 45 && pdn <= 80)) return setError('Razmak zjenica (PD) je između 45 i 80 mm. Ako ga ne znate, ostavite prazno.')
        if (!od.sph && !od.cyl && !os.sph && !os.cyl && !addv) return setError('Upišite dioptriju ili izaberite da donesete nalaz.')
        const clean = (e: Eye): Eye => ({ ...e, axis: e.cyl ? e.axis : null })
        rx = { mode, od: clean(od), os: clean(os), pd: pdn, add: addv ? +addv : null }
      } else rx = { mode }
      config = { kind: 'stakla', type, index, coatings: [...coatings].sort(), rx }
    }
    cart.add(v.id, config, qty)
    setAdded(true)
  }

  const similar = products.filter((x) => x.id !== p.id && x.category === p.category).sort((a, b) => Number(b.shape === p.shape) - Number(a.shape === p.shape)).slice(0, 4)
  return (
    <div className="wrap page">
      <nav className="crumbs" aria-label="Putanja"><Link to="/prodavnica">Prodavnica</Link> / <Link to={`/prodavnica?vrsta=${p.category}`}>{CATEGORY[p.category]}</Link></nav>
      <div className="pdp">
        <div className="pdp-media">
          <div className="tile big"><ProductArt p={p} v={v} /></div>
          {frame && !v.mediaId && <Link to={`/probaj?okvir=${p.slug}&boja=${v.id}`} className="btn ghost"><ScanFace size={18} /> Isprobaj na licu</Link>}
          {frame && p.lensWidth && p.bridge && p.temple && <Sizes p={p} />}
        </div>
        <div className="pdp-info">
          <p className="brand">{p.brand}</p>
          <h1>{p.name}</h1>
          <Price p={p} />
          <p className="desc">{p.description}</p>

          {p.variants.length > 1 && (
            <fieldset className="opt"><legend>Boja: <span>{v.name}</span></legend>
              <div className="swatches lg">{p.variants.map((x) => <button key={x.id} aria-pressed={x.id === v.id} aria-label={x.name + (x.stock ? '' : ', nema na stanju')} title={x.name} className={x.stock ? '' : 'out'} onClick={() => { setQ({ boja: String(x.id) }, { replace: true, preventScrollReset: true }); setAdded(false); setError('') }}><Swatch v={x} /></button>)}</div>
            </fieldset>
          )}

          {frame && (
            <fieldset className="opt"><legend>Stakla</legend>
              <div className="choice two">
                <Radio name="stakla" checked={!withLens} onChange={() => setWithLens(false)} title={p.category === 'suncane' ? 'Bez dioptrije' : 'Samo okvir'} desc={p.category === 'suncane' ? 'Sunčana stakla kao na slici' : 'Stakla ugrađujete kasnije'} />
                <Radio name="stakla" checked={withLens} onChange={() => setWithLens(true)} title="S dioptrijom" desc={`od ${km(p.price + Math.min(...s.lensTypes.map((o) => o.price)))} ukupno`} />
              </div>
            </fieldset>
          )}

          {frame && withLens && (
            <div className="config">
              <Options title="Vrsta stakala" name="vrsta" list={s.lensTypes} value={type} onChange={setType} />
              <Options title="Debljina" name="debljina" list={s.lensIndexes} value={index} onChange={setIndex} />
              {s.lensCoatings.length > 0 && <fieldset className="opt"><legend>Dodaci</legend><div className="choice">
                {s.lensCoatings.map((o) => <Radio key={o.id} type="checkbox" name={o.id} checked={coatings.includes(o.id)} onChange={() => setCoatings(coatings.includes(o.id) ? coatings.filter((x) => x !== o.id) : [...coatings, o.id])} title={o.name} desc={o.desc} price={extra(o.price)} />)}
              </div></fieldset>}
              <fieldset className="opt"><legend>Dioptrija</legend><div className="choice">
                <Radio name="rx" checked={mode === 'nalaz'} onChange={() => setMode('nalaz')} title="Donosim nalaz u radnju" desc="Izrada počinje kad vidimo nalaz." />
                <Radio name="rx" checked={mode === 'unos'} onChange={() => setMode('unos')} title="Upisujem dioptriju s nalaza" desc="Prije izrade vas zovemo da potvrdimo podatke." />
                <Radio name="rx" checked={mode === 'pregled'} onChange={() => setMode('pregled')} title="Treba mi kontrola vida" desc="Nakon narudžbe zakažite termin u radnji." />
              </div>
                {mode === 'unos' && (
                  <div className="rx">
                    <table><thead><tr><th scope="col"><span className="sr">Oko</span></th><th scope="col">SPH</th><th scope="col">CYL</th><th scope="col">Osa</th></tr></thead>
                      <tbody><EyeRow label="Desno (OD)" e={od} set={setOd} /><EyeRow label="Lijevo (OS)" e={os} set={setOs} /></tbody></table>
                    <div className="row"><label>PD, mm<input inputMode="decimal" value={pd} onChange={(e) => setPd(e.target.value)} placeholder="npr. 63" /></label>
                      <label>ADD<select value={addv} onChange={(e) => setAddv(e.target.value)}><option value="">nema</option>{steps(0.5, 4).map((n) => <option key={n} value={n}>{diopter(n)}</option>)}</select></label></div>
                    <p className="fine">PD je razmak zjenica. Ako ga nema na nalazu, izmjerićemo ga u radnji.</p>
                  </div>
                )}
              </fieldset>
            </div>
          )}

          {contact && (
            <div className="rx plain">
              <div className="row">
                <PowerSelect label="Dioptrija" p={p} value={power} set={setPower} empty="odaberite" />
                <PowerSelect label="Drugo oko, ako je različito" p={p} value={power2} set={setPower2} empty="ista dioptrija" />
              </div>
              <p className="fine">Za svaku dioptriju ide posebna kutija. BC {String(p.attrs.bc).replace('.', ',')} mm, prečnik {String(p.attrs.dia).replace('.', ',')} mm.</p>
            </div>
          )}

          <div className="buy">
            <div className="buy-total"><span>Ukupno{boxes > 1 ? ` (${boxes} kom.)` : ''}</span><strong>{km(unit * boxes)}</strong></div>
            <Qty value={qty} onChange={setQty} label="Količina" max={Math.max(1, v.stock)} />
            <button className="btn grow" disabled={v.stock === 0} onClick={submit}>{v.stock === 0 ? 'Nema na stanju' : 'Dodaj u korpu'}</button>
          </div>
          <div aria-live="polite">
            {error && <p className="error">{error}</p>}
            {added && <p className="ok"><Check size={18} /> Dodano u korpu. <Link to="/korpa">Otvori korpu</Link></p>}
          </div>
          {v.stock > 0 && v.stock <= 3 && <p className="fine">Na stanju još {v.stock} kom. u ovoj boji.</p>}

          <dl className="specs">
            {p.shape && <><dt>Oblik</dt><dd>{SHAPE[p.shape] ?? p.shape}</dd></>}
            {p.material && <><dt>Materijal</dt><dd>{p.material}</dd></>}
            {frame && <><dt>Za koga</dt><dd>{GENDER[p.gender]}</dd></>}
            {contact && <><dt>Zamjena</dt><dd>{p.attrs.period}</dd></>}
            <dt>Dostava</dt><dd>{km(s.deliveryFee)}, besplatno od {km(s.freeDeliveryFrom)}</dd>
            <dt>Plaćanje</dt><dd>Pouzećem ili u radnji</dd>
          </dl>
        </div>
      </div>
      {similar.length > 0 && <section className="block"><h2>Slično ovome</h2><div className="grid">{similar.map((x) => <ProductCard key={x.id} p={x} />)}</div></section>}
    </div>
  )
}

function Radio({ type = 'radio', name, checked, onChange, title, desc, price }: { type?: 'radio' | 'checkbox'; name: string; checked: boolean; onChange: () => void; title: string; desc?: string; price?: string }) {
  return <label className="pick"><input type={type} name={name} checked={checked} onChange={onChange} /><span><b>{title}</b>{desc && <small>{desc}</small>}</span>{price && <em>{price}</em>}</label>
}
function Options({ title, name, list, value, onChange }: { title: string; name: string; list: Option[]; value: string; onChange: (id: string) => void }) {
  return <fieldset className="opt"><legend>{title}</legend><div className="choice">{list.map((o) => <Radio key={o.id} name={name} checked={o.id === value} onChange={() => onChange(o.id)} title={o.name} desc={o.desc} price={extra(o.price)} />)}</div></fieldset>
}

const SPH = steps(-20, 20).reverse(), CYL = steps(-8, 8).reverse()
function EyeRow({ label, e, set }: { label: string; e: Eye; set: (e: Eye) => void }) {
  return (
    <tr><th scope="row">{label}</th>
      <td><select aria-label={`${label} SPH`} value={e.sph} onChange={(x) => set({ ...e, sph: +x.target.value })}>{SPH.map((n) => <option key={n} value={n}>{diopter(n)}</option>)}</select></td>
      <td><select aria-label={`${label} CYL`} value={e.cyl} onChange={(x) => set({ ...e, cyl: +x.target.value })}>{CYL.map((n) => <option key={n} value={n}>{diopter(n)}</option>)}</select></td>
      <td><input aria-label={`${label} osa`} type="number" min={0} max={180} disabled={!e.cyl} value={e.axis ?? ''} onChange={(x) => set({ ...e, axis: x.target.value === '' ? null : +x.target.value })} /></td></tr>
  )
}
function PowerSelect({ label, p, value, set, empty }: { label: string; p: Product; value: string; set: (v: string) => void; empty: string }) {
  const list = steps(Number(p.attrs.powerMin), Number(p.attrs.powerMax)).filter((n) => n !== 0).reverse()
  return <label>{label}<select value={value} onChange={(e) => set(e.target.value)}><option value="">{empty}</option>{list.map((n) => <option key={n} value={n}>{diopter(n)}</option>)}</select></label>
}

function Sizes({ p }: { p: Product }) {
  return (
    <div className="sizes">
      <h2>Mjere {p.lensWidth}-{p.bridge}-{p.temple}</h2>
      <dl><div><dt>Širina stakla</dt><dd>{p.lensWidth} mm</dd></div><div><dt>Most</dt><dd>{p.bridge} mm</dd></div><div><dt>Drška</dt><dd>{p.temple} mm</dd></div></dl>
      <p className="fine">Iste tri brojke su upisane s unutrašnje strane drške naočala koje već nosite, pa ih možete uporediti.</p>
    </div>
  )
}
