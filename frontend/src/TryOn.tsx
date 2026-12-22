import { Camera, ImageUp, RotateCcw } from 'lucide-react'
import { useEffect, useRef, useState, type PointerEvent } from 'react'
import { Face, FACES } from './art/Face'
import { FrameShape, type FrameLook } from './art/Frame'

const PD = 63 // prosječan razmak zjenica u mm
/** s = mjerilo izračunato iz razmaka zjenica, k = ručna korekcija klizačem */
interface Fit { x: number; y: number; s: number; k: number; r: number }
interface Photo { url: string; w: number; h: number }
const FACE_VIEW = { x: -115, y: -108, w: 230, h: 250 }
const FACE_FIT: Fit = { x: 0, y: 3, s: 1, k: 1, r: 0 }

// Zapamćeno dok je stranica otvorena, da izbor drugog okvira ne traži ponovno namještanje.
let saved: { face: string; photo: Photo | null; fit: Fit; pupils: number } = { face: 'a', photo: null, fit: FACE_FIT, pupils: 2 }

export function TryOn({ look }: { look: FrameLook }) {
  const [face, setFace] = useState(saved.face)
  const [photo, setPhoto] = useState(saved.photo)
  const [fit, setFit] = useState(saved.fit)
  const [marks, setMarks] = useState<{ x: number; y: number }[]>([])
  const [need, setNeed] = useState(2 - saved.pupils)
  const [cam, setCam] = useState<MediaStream | null>(null)
  const [error, setError] = useState('')
  const svg = useRef<SVGSVGElement>(null)
  const video = useRef<HTMLVideoElement>(null)
  const drag = useRef<{ x: number; y: number; fit: Fit } | null>(null)

  useEffect(() => { saved = { face, photo, fit, pupils: 2 - need } }, [face, photo, fit, need])
  useEffect(() => {
    if (cam && video.current) video.current.srcObject = cam
    return () => cam?.getTracks().forEach((t) => t.stop())
  }, [cam])

  const view = photo ? { x: 0, y: 0, w: photo.w, h: photo.h } : FACE_VIEW
  const unit = view.w / 230

  const loadImage = (url: string) => {
    const img = new Image()
    img.onload = () => {
      setPhoto({ url, w: img.naturalWidth, h: img.naturalHeight }); setMarks([]); setNeed(2); setError('')
      setFit({ x: img.naturalWidth / 2, y: img.naturalHeight * 0.42, s: img.naturalWidth / 260, k: 1, r: 0 })
    }
    img.onerror = () => setError('Ova slika se ne može otvoriti. Probajte JPG ili PNG.')
    img.src = url
  }
  const startCam = async () => {
    try {
      setError('')
      setCam(await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: { ideal: 1280 } }, audio: false }))
    } catch { setError('Kamera nije dostupna. Dozvolite pristup u browseru ili dodajte fotografiju.') }
  }
  const snap = () => {
    const v = video.current
    if (!v?.videoWidth) return
    const c = document.createElement('canvas')
    c.width = v.videoWidth; c.height = v.videoHeight
    const g = c.getContext('2d')!
    g.translate(c.width, 0); g.scale(-1, 1); g.drawImage(v, 0, 0)
    loadImage(c.toDataURL('image/jpeg', 0.9)); setCam(null)
  }
  const reset = (id = face) => { setFace(id); setPhoto(null); setMarks([]); setNeed(0); setFit(FACE_FIT); setCam(null); setError('') }

  const point = (e: PointerEvent) => {
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(svg.current!.getScreenCTM()!.inverse())
    return { x: p.x, y: p.y }
  }
  const down = (e: PointerEvent) => {
    const p = point(e)
    if (need > 0) {
      const next = [...marks, p]
      if (next.length < 2) { setMarks(next); setNeed(1); return }
      const [a, b] = next[0].x < next[1].x ? next : [next[1], next[0]]
      const d = Math.hypot(b.x - a.x, b.y - a.y)
      if (d < view.w * 0.03) { setMarks([]); setNeed(2); return }
      const r = Math.atan2(b.y - a.y, b.x - a.x), s = d / PD
      setFit({ x: (a.x + b.x) / 2 - Math.sin(r) * 3 * s, y: (a.y + b.y) / 2 + Math.cos(r) * 3 * s, s, k: 1, r: (r * 180) / Math.PI })
      setMarks([]); setNeed(0)
      return
    }
    e.currentTarget.setPointerCapture(e.pointerId)
    drag.current = { ...p, fit }
  }
  const move = (e: PointerEvent) => {
    if (!drag.current) return
    const p = point(e), d = drag.current
    setFit({ ...d.fit, x: d.fit.x + p.x - d.x, y: d.fit.y + p.y - d.y })
  }

  return (
    <div className="tryon">
      <div className="tryon-stage">
        {cam ? <video ref={video} autoPlay playsInline muted /> : (
          <svg ref={svg} viewBox={`${view.x} ${view.y} ${view.w} ${view.h}`} className={need ? 'marking' : 'dragging'}
            role="img" aria-label="Okvir na licu" onPointerDown={down} onPointerMove={move} onPointerUp={() => { drag.current = null }} onPointerCancel={() => { drag.current = null }}>
            {photo ? <image href={photo.url} width={photo.w} height={photo.h} /> : <Face id={face} />}
            {need === 0 && <g transform={`translate(${fit.x} ${fit.y}) rotate(${fit.r}) scale(${fit.s * fit.k})`}><FrameShape look={look} temples={false} /></g>}
            {marks.map((m, i) => <g key={i}><circle cx={m.x} cy={m.y} r={5 * unit} fill="none" stroke="#fff" strokeWidth={2 * unit} /><circle cx={m.x} cy={m.y} r={1.4 * unit} fill="#fff" /></g>)}
          </svg>
        )}
        {need > 0 && !cam && <p className="tryon-hint" role="status">{need === 2 ? 'Dodirnite sredinu jednog oka' : 'Sada sredinu drugog oka'}</p>}
        {cam && <button className="btn tryon-snap" onClick={snap}><Camera size={18} /> Uslikaj</button>}
      </div>

      <div className="tryon-tools">
        <div className="row wrap">
          {FACES.map((f) => (
            <button key={f.id} className="face-btn" aria-pressed={!photo && !cam && face === f.id} aria-label={f.name} onClick={() => reset(f.id)}>
              <svg viewBox="-100 -108 200 210" aria-hidden="true"><Face id={f.id} /></svg>
            </button>
          ))}
          <button className="btn ghost small" onClick={startCam}><Camera size={16} /> Kamera</button>
          <label className="btn ghost small"><ImageUp size={16} /> Fotografija
            <input type="file" accept="image/*" className="sr" onChange={(e) => { const f = e.target.files?.[0]; if (f) loadImage(URL.createObjectURL(f)); e.target.value = '' }} />
          </label>
          {photo && need === 0 && <button className="btn ghost small" onClick={() => { setMarks([]); setNeed(2) }}><RotateCcw size={16} /> Označi oči ponovo</button>}
        </div>
        {need === 0 && !cam && (
          <div className="tryon-sliders">
            <label>Veličina<input type="range" min="0.8" max="1.25" step="0.01" value={fit.k} onChange={(e) => setFit({ ...fit, k: +e.target.value })} /></label>
            <label>Nagib<input type="range" min="-20" max="20" step="0.5" value={fit.r} onChange={(e) => setFit({ ...fit, r: +e.target.value })} /></label>
          </div>
        )}
        {error && <p className="error" role="alert">{error}</p>}
        <p className="fine">Okvir možete pomjerati povlačenjem. Fotografija ostaje na vašem uređaju i nigdje se ne šalje.</p>
      </div>
    </div>
  )
}
