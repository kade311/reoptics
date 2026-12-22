import { useId } from 'react'
import { mediaUrl, type Product, type Variant } from '../api'
import { FrameArt, type FrameLook } from './Frame'

export const lookOf = (p: Product, v: Variant): FrameLook => ({
  shape: p.shape ?? 'trapez', material: p.material, lensWidth: p.lensWidth, bridge: p.bridge,
  color: v.color, color2: v.color2, pattern: v.pattern, tint: v.tint,
})
export const isFrame = (p: Product) => p.category === 'okviri' || p.category === 'suncane'

export function ProductArt({ p, v }: { p: Product; v: Variant }) {
  const label = `${p.brand} ${p.name}, ${v.name}`
  if (v.mediaId) return <img src={mediaUrl(v.mediaId)} alt={label} loading="lazy" className="product-photo" />
  if (isFrame(p)) return <FrameArt look={lookOf(p, v)} label={label} />
  if (p.category === 'sociva') return <LensBox color={v.color} name={p.name} pack={p.attrs.pack} label={label} />
  return <Accessory kind={String(p.attrs.art ?? '')} color={v.color} label={label} />
}

function LensBox({ color, name, pack, label }: { color: string; name: string; pack?: string | number; label: string }) {
  const id = 'b' + useId().replace(/[^a-zA-Z0-9]/g, '')
  return (
    <svg viewBox="-80 -36 160 72" role="img" aria-label={label} className="frame-art">
      <defs>
        <radialGradient id={id} cx=".38" cy=".32"><stop offset="0" stopColor="#fff" stopOpacity=".95" /><stop offset=".55" stopColor="#fff" stopOpacity=".28" /><stop offset=".9" stopColor="#fff" stopOpacity=".5" /><stop offset="1" stopColor="#fff" stopOpacity=".95" /></radialGradient>
      </defs>
      <ellipse cx="0" cy="30" rx="46" ry="3" fill="#0d2a22" opacity=".1" />
      <path d="M-42 -22h70v50h-70Z" fill={color} /><path d="M28 -22l11 -6v50l-11 6Z" fill={color} /><path d="M28 -22l11 -6v50l-11 6Z" fill="#000" opacity=".22" />
      <path d="M-42 -22l11 -6h70l-11 6Z" fill={color} /><path d="M-42 -22l11 -6h70l-11 6Z" fill="#fff" opacity=".35" />
      <circle cx="6" cy="6" r="17" fill={`url(#${id})`} /><circle cx="6" cy="6" r="8.5" fill="none" stroke="#fff" strokeOpacity=".6" strokeWidth=".6" />
      <text x="-37" y="-12" fontSize="6.4" fontWeight="600" fill="#0f2a24" className="disp">{name}</text>
      <text x="-37" y="23" fontSize="4.6" fill="#0f2a24">{pack ? `${pack} kom.` : ''}</text>
    </svg>
  )
}

function Accessory({ kind, color, label }: { kind: string; color: string; label: string }) {
  return (
    <svg viewBox="-80 -36 160 72" role="img" aria-label={label} className="frame-art">
      <ellipse cx="0" cy="31" rx="44" ry="3" fill="#0d2a22" opacity=".1" />
      {kind === 'bocica' && <>
        <path d="M-15 -14q0 -5 5 -5h20q5 0 5 5v40q0 4 -4 4h-22q-4 0 -4 -4Z" fill={color} />
        <path d="M-15 -14q0 -5 5 -5h7v49h-8q-4 0 -4 -4Z" fill="#fff" opacity=".28" />
        <rect x="-7" y="-32" width="14" height="13" rx="2" fill="#fff" /><path d="M-7 -28h14M-7 -25h14" stroke="#c6d3cf" strokeWidth=".7" />
        <rect x="-15" y="-6" width="30" height="21" fill="#fff" /><path d="M0 -3q6 7 0 11q-6 -4 0 -11Z" fill={color} />
        <path d="M24 24a7 5 0 0 1 14 0v6h-14ZM40 24a7 5 0 0 1 14 0v6h-14Z" fill="#fff" stroke={color} strokeWidth=".9" />
      </>}
      {kind === 'sprej' && <>
        <path d="M18 4l30 -7 6 26 -30 8Z" fill={color} opacity=".55" /><path d="M24 6l26 21M20 14l22 14" stroke="#fff" opacity=".4" />
        <rect x="-20" y="-12" width="22" height="42" rx="4" fill={color} /><rect x="-20" y="-12" width="6" height="42" rx="3" fill="#fff" opacity=".25" />
        <rect x="-16" y="-18" width="14" height="6" fill="#dfe8e5" /><path d="M-18 -28h17v10h-14v-4h-6Z" fill="#fff" stroke="#c6d3cf" strokeWidth=".5" /><rect x="-20" y="0" width="22" height="15" fill="#fff" opacity=".92" />
      </>}
      {kind === 'futrola' && <>
        <path d="M-52 2q0 -22 24 -22h56q24 0 24 22Z" fill={color} /><path d="M-52 4h104v6q0 20 -24 20h-56q-24 0 -24 -20Z" fill={color} />
        <path d="M-52 4h104v6q0 20 -24 20h-56q-24 0 -24 -20Z" fill="#000" opacity=".14" /><path d="M-44 -4q3 -13 18 -13h46" fill="none" stroke="#fff" strokeWidth="1.4" opacity=".35" strokeLinecap="round" />
        <rect x="-6" y="-1" width="12" height="7" rx="1.5" fill="#d9c188" />
      </>}
      {!['bocica', 'sprej', 'futrola'].includes(kind) && <>
        <path d="M-56 -22C-50 34 50 34 56 -22" fill="none" stroke={color} strokeWidth="3" strokeDasharray="5 1.6" strokeLinecap="round" />
        <path d="M-56 -22C-50 34 50 34 56 -22" fill="none" stroke="#fff" strokeOpacity=".4" strokeWidth=".9" strokeDasharray="5 1.6" />
        <circle cx="-57" cy="-26" r="4" fill="none" stroke="#2b3a36" strokeWidth="1.6" /><circle cx="57" cy="-26" r="4" fill="none" stroke="#2b3a36" strokeWidth="1.6" />
      </>}
    </svg>
  )
}
