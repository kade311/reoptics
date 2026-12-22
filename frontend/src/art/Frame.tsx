import { useId, useMemo } from 'react'
import type { Pattern } from '../api'

/**
 * Crta naočale iz stvarnih mjera (širina stakla, most) u milimetrima,
 * pa su modeli međusobno u tačnom odnosu veličina.
 */
export interface FrameLook {
  shape: string; material?: string | null; lensWidth?: number | null; bridge?: number | null
  color: string; color2?: string | null; pattern?: Pattern; tint?: string | null
}
type Pt = [number, number]
const N = 120
const pow = (v: number, e: number) => Math.sign(v) * Math.abs(v) ** e

interface Shape { ratio: number; f: (t: number) => Pt }
const superellipse = (n: number, warp: (x: number, y: number) => Pt = (x, y) => [x, y]) => (t: number): Pt =>
  warp(pow(Math.cos(t), 2 / n), pow(Math.sin(t), 2 / n))
const taper = (k: number) => (x: number, y: number): Pt => [x * (1 - k * (y + 1) * 0.5), y]

/** Desno staklo gledano sprijeda: x > 0 je vanjska strana, y < 0 je gore. */
const SHAPES: Record<string, Shape> = {
  okrugle: { ratio: 0.96, f: superellipse(2) },
  panto: { ratio: 0.9, f: superellipse(2.35, (x, y) => [x * (1 - 0.12 * (y + 0.4)), y < 0 ? y * 0.92 : y]) },
  trapez: { ratio: 0.78, f: superellipse(3.4, (x, y) => [x * (1 - 0.13 * (y + 0.6)), y - 0.07 * x * (1 - y) * 0.5]) },
  pravougaone: { ratio: 0.62, f: superellipse(4.6, taper(0.07)) },
  kvadratne: { ratio: 0.87, f: superellipse(3.8, taper(0.1)) },
  macka: { ratio: 0.74, f: superellipse(2.7, (x, y) => {
    const up = Math.max(0, x) ** 2 * Math.max(0, 0.75 - y) * 0.36
    return [x * (1 - 0.13 * (y + 0.5)) + up * 0.28, y - up + Math.min(1, Math.max(0, -x)) * 0.07 * (1 - y)]
  }) },
  pilot: { ratio: 0.88, f: superellipse(2.35, (x, y) => {
    const low = Math.max(0, y + 0.25)
    return [x < 0 ? x * (1 - 0.34 * low) : x * (1 - 0.06 * low), y < 0 ? y * 0.86 - 0.05 * x : y]
  }) },
  geometrijske: { ratio: 0.9, f: (t) => {
    const k = Math.PI / 3, a = ((t % k) + k) % k
    const r = 0.86 * (Math.cos(k / 2) / Math.cos(a - k / 2)) * 1.12 + 0.05
    return [Math.cos(t) * r, Math.sin(t) * r * 1.08]
  } },
  browline: { ratio: 0.8, f: superellipse(2.6, (x, y) => [x * (1 - 0.13 * (y + 0.3)), y < 0 ? y * 0.95 : y]) },
}

/** Tačke ravnomjerno raspoređene po dužini krive. */
function evenly(dense: Pt[]): Pt[] {
  const at = [0]
  dense.forEach((p, i) => { const q = dense[(i + 1) % dense.length]; at.push(at[i] + Math.hypot(q[0] - p[0], q[1] - p[1])) })
  const total = at[dense.length]
  let j = 0
  return Array.from({ length: N }, (_, i) => {
    while (at[j + 1] < (i / N) * total) j++
    return dense[j]
  })
}

function geometry(shape: string, lw: number, bridge: number, metal: boolean) {
  const s = SHAPES[shape] ?? SHAPES.trapez
  const a = lw / 2, b = a * s.ratio, cx = (lw + bridge) / 2
  const inner = evenly(Array.from({ length: 1440 }, (_, i): Pt => {
    const [x, y] = s.f((i / 1440) * 2 * Math.PI)
    return [cx + x * a, y * b]
  }))
  const brow = shape === 'browline'
  const normals = inner.map((_, i): Pt => {
    const q = inner[(i + 3) % N], o = inner[(i + N - 3) % N]
    const dx = q[0] - o[0], dy = q[1] - o[1], l = Math.hypot(dx, dy) || 1
    return [dy / l, -dx / l]
  })
  const offset = (thick: (nx: number, ny: number, y: number) => number): Pt[] => {
    const raw = inner.map((p, i) => thick(normals[i][0], normals[i][1], p[1] / b))
    return inner.map((p, i) => {
      // Ublaži prelaz debljine da vanjska ivica nema stepenica.
      let d = 0
      for (let k = -8; k <= 8; k++) d += raw[(i + k + N) % N] / 17
      return [p[0] + normals[i][0] * d, p[1] + normals[i][1] * d]
    })
  }
  const outer = offset(metal || brow ? () => 1.25
    : (nx, ny) => 3 + 1.7 * Math.max(0, -ny) + 2.4 * Math.max(0, nx) * Math.max(0, -ny + 0.25))
  const browPts = brow ? offset((nx, ny, y) => 1.25 + 5.4 * Math.min(1, Math.max(0, (-y + 0.12) * 1.5)) * (0.75 + 0.35 * Math.max(0, nx * -ny * 2))) : null

  // Unutrašnja ivica oboda na visini y, da most uvijek dodirne okvir.
  const nasal = (y: number) => outer.reduce((m, p) => (p[0] < cx && Math.abs(p[1] - y) < Math.abs(m[1] - y) ? p : m), [0, 1e9] as Pt)[0]
  const outerX = Math.max(...outer.map((p) => p[0]))
  const hingeY = -b * (shape === 'pilot' ? 0.5 : shape === 'okrugle' ? 0.32 : 0.52)
  const hinge = outer.reduce((m, p) => (p[0] > cx && Math.abs(p[1] - hingeY) < Math.abs(m[1] - hingeY) ? p : m), [0, 1e9] as Pt)

  const thin = metal || brow
  const yt = -b * (shape === 'pilot' ? 0.38 : shape === 'okrugle' ? 0.28 : 0.42)
  const yb = yt + (thin ? 0 : Math.min(8, b * 0.42))
  const w1 = nasal(yt) + 0.9, w2 = nasal(yb) + 0.9
  const bridgePath = thin
    ? `M${-w1} ${yt}Q0 ${yt - 5} ${w1} ${yt}` + (shape === 'pilot' ? `M${-nasal(-b * 0.78) - 1.5} ${-b * 0.78}Q0 ${-b * 0.84} ${nasal(-b * 0.78) + 1.5} ${-b * 0.78}` : '')
    : `M${-w1} ${yt - 1}Q0 ${yt - 3.4} ${w1} ${yt - 1}L${w2} ${yb + 1.5}Q${w2 * 0.55} ${yb - 3.6} 0 ${yb - 3.6}Q${-w2 * 0.55} ${yb - 3.6} ${-w2} ${yb + 1.5}Z`
  return { inner, outer, browPts, bridgePath, thin, b, outerX, hinge, nasalX: nasal(b * 0.12) }
}

const r2 = (n: number) => Math.round(n * 100) / 100
const line = (pts: Pt[], mirror: boolean) => 'M' + pts.map(([x, y]) => `${r2(mirror ? -x : x)} ${r2(y)}`).join('L') + 'Z'
const both = (pts: Pt[]) => line(pts, false) + line(pts, true)

const BLOBS: [number, number, number, number, number, number][] = [
  [4, 5, 7, 3.2, 24, 0.8], [17, 3, 5.4, 2.4, -22, 0.65], [27, 9, 6.6, 3.4, 38, 0.8], [11, 14, 6.2, 3, -12, 0.75],
  [22, 18, 7.4, 2.8, 8, 0.8], [3, 21, 4.6, 2.6, 50, 0.6], [15, 9, 2.6, 1.4, 60, 0.5], [31, 21, 4, 2, -30, 0.6], [31, 1, 3.4, 2, 10, 0.55],
]

/** Samo crtež, za ugradnju u drugi SVG. Koordinate su u milimetrima, sredina mosta je (0, 0). */
export function FrameShape({ look, temples = true }: { look: FrameLook; temples?: boolean }) {
  const id = 'f' + useId().replace(/[^a-zA-Z0-9]/g, '')
  const { shape, color, color2, pattern = 'puna', tint } = look
  const lw = look.lensWidth || 52, bridge = look.bridge || 18
  const metal = /^(metal|titanij)/i.test(look.material ?? '')
  const g = useMemo(() => geometry(shape, lw, bridge, metal), [shape, lw, bridge, metal])
  const lens = both(g.inner)
  const rim = both(g.outer) + lens
  const clear = pattern === 'prozirna'
  const fill = pattern === 'kornjaca' || pattern === 'prelaz' ? `url(#${id}p)` : color
  const metalFill = shape === 'browline' ? '#B99A5B' : fill
  const top = g.browPts ? both(g.browPts) + lens : null
  const [hx, hy] = g.hinge

  return (
    <g>
      <defs>
        {pattern === 'kornjaca' && (
          <pattern id={`${id}p`} width="34" height="24" patternUnits="userSpaceOnUse">
            <filter id={`${id}b`}><feGaussianBlur stdDeviation=".75" /></filter>
            <rect width="34" height="24" fill={color} /><g filter={`url(#${id}b)`}>
            {BLOBS.map(([x, y, rx, ry, rot, o], i) => <ellipse key={i} cx={x} cy={y} rx={rx} ry={ry} opacity={o} fill={color2 ?? '#2b1608'} transform={`rotate(${rot} ${x} ${y})`} />)}</g>
          </pattern>
        )}
        {pattern === 'prelaz' && (
          <linearGradient id={`${id}p`} gradientUnits="userSpaceOnUse" x1="0" x2="0" y1={-g.b * 0.7} y2={g.b}>
            <stop offset="0" stopColor={color} /><stop offset="1" stopColor={color2 ?? color} />
          </linearGradient>
        )}
        <linearGradient id={`${id}l`} gradientUnits="userSpaceOnUse" x1="0" x2="0" y1={-g.b - 5} y2={g.b + 4}>
          <stop offset="0" stopColor="#fff" stopOpacity=".34" /><stop offset=".3" stopColor="#fff" stopOpacity=".04" />
          <stop offset=".7" stopColor="#000" stopOpacity=".04" /><stop offset="1" stopColor="#000" stopOpacity=".24" />
        </linearGradient>
        <linearGradient id={`${id}s`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#52C79A" stopOpacity=".34" /><stop offset=".45" stopColor="#fff" stopOpacity=".05" />
          <stop offset="1" stopColor="#8E7BEA" stopOpacity=".32" />
        </linearGradient>
        {tint && (
          <linearGradient id={`${id}t`} gradientUnits="userSpaceOnUse" x1="0" x2="0" y1={-g.b} y2={g.b}>
            <stop offset="0" stopColor={tint} stopOpacity=".97" /><stop offset="1" stopColor={tint} stopOpacity=".78" />
          </linearGradient>
        )}
        <clipPath id={`${id}c`}><path d={lens} /></clipPath>
      </defs>

      {temples && [1, -1].map((m) => (
        <path key={m} transform={`scale(${m} 1)`} fill={color} opacity={tint ? 0.9 : 0.38}
          d={`M${hx - 1} ${hy - 1.6}L${hx - 15} ${hy + 2.2}Q${hx - 16} ${hy + 3.4} ${hx - 14.6} ${hy + 3.6}L${hx - 1} ${hy + 2.2}Z`} />
      ))}

      {/* Stakla */}
      <path d={lens} fill={tint ? `url(#${id}t)` : '#fff'} fillOpacity={tint ? 1 : 0.22} />
      <path d={lens} fill={`url(#${id}s)`} />
      <g clipPath={`url(#${id}c)`} fill="#fff" opacity={tint ? 0.13 : 0.4}>
        {[-1, 1].map((m) => {
          const c = (m * (lw + bridge)) / 2
          return <path key={m} d={`M${c - 10} ${-g.b - 2}h9L${c - 12} ${g.b + 2}h-9ZM${c + 3} ${-g.b - 2}h3L${c - 5} ${g.b + 2}h-3Z`} />
        })}
      </g>

      {/* Nosači */}
      {g.thin && [1, -1].map((m) => (
        <g key={m} transform={`scale(${m} 1)`}>
          <path d={`M${g.nasalX + 0.4} ${-g.b * 0.02}q-3 .3 -2.6 3`} fill="none" stroke={shape === 'browline' ? '#B99A5B' : color} strokeWidth=".6" />
          <ellipse cx={g.nasalX - 1.8} cy={g.b * 0.2} rx="1.5" ry="3.1" transform={`rotate(14 ${g.nasalX - 1.8} ${g.b * 0.2})`} fill="#fff" fillOpacity=".75" stroke="#9aa5a3" strokeWidth=".3" />
        </g>
      ))}

      {/* Okvir */}
      <g opacity={clear ? 0.62 : 1}>
        <path d={g.bridgePath} {...(g.thin ? { fill: 'none', stroke: metalFill, strokeWidth: 1.6 } : { fill })} />
        <path d={rim} fillRule="evenodd" fill={g.thin ? metalFill : fill} />
        {top && <path d={top} fillRule="evenodd" fill={fill} />}
        {[1, -1].map((m) => <path key={m} transform={`scale(${m} 1)`} fill={g.thin && !top ? metalFill : fill}
          d={g.thin ? `M${hx - 0.8} ${hy - 1}h4.6l.7 1v3.2h-1.6v-2.4h-3.7Z` : `M${hx - 1.6} ${hy - 2.6}h3.4q1.2 .2 1.2 1.6v3.4q0 1.1 -1.4 1.1h-3.2Z`} />)}
      </g>
      <path d={rim} fillRule="evenodd" fill={`url(#${id}l)`} />
      {top && <path d={top} fillRule="evenodd" fill={`url(#${id}l)`} />}
      {!g.thin && <path d={g.bridgePath} fill={`url(#${id}l)`} />}
      <path d={lens} fill="none" stroke="#000" strokeOpacity={clear ? 0.16 : 0.32} strokeWidth=".45" />
      <path d={both(g.browPts ?? g.outer)} fill="none" stroke="#fff" strokeOpacity=".28" strokeWidth=".35" />
      {!g.thin && [1, -1].map((m) => <ellipse key={m} cx={m * (hx - 3)} cy={hy - 0.8} rx="1.1" ry=".6" fill="#fff" opacity=".6" />)}
    </g>
  )
}

export function FrameArt({ look, label, shadow = true }: { look: FrameLook; label?: string; shadow?: boolean }) {
  const id = 's' + useId().replace(/[^a-zA-Z0-9]/g, '')
  return (
    <svg viewBox="-80 -36 160 72" role={label ? 'img' : undefined} aria-label={label} aria-hidden={label ? undefined : true} className="frame-art">
      {shadow && <>
        <radialGradient id={id}><stop offset="0" stopColor="#0d2a22" stopOpacity=".2" /><stop offset="1" stopColor="#0d2a22" stopOpacity="0" /></radialGradient>
        <ellipse cx="0" cy="31" rx="66" ry="4" fill={`url(#${id})`} />
      </>}
      <FrameShape look={look} />
    </svg>
  )
}

/** Sitna silueta oblika za filtere. */
export function ShapeIcon({ shape }: { shape: string }) {
  const g = useMemo(() => geometry(shape, 50, 18, true), [shape])
  return (
    <svg viewBox="-68 -28 136 56" aria-hidden="true" className="shape-icon">
      <g fill="none" stroke="currentColor" strokeWidth="5" strokeLinejoin="round"><path d={both(g.inner)} /><path d="M-9 -8Q0 -13 9 -8" /></g>
    </svg>
  )
}

export function lensPath(look: FrameLook) {
  return both(geometry(look.shape, look.lensWidth || 52, look.bridge || 18, /^(metal|titanij)/i.test(look.material ?? '')).inner)
}
