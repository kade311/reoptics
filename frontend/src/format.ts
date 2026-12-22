import type { Eye, Hours, ItemConfig, Settings } from './api'

export const km = (f: number) => {
  const [a, b] = (f / 100).toFixed(2).split('.')
  return `${a.replace(/\B(?=(\d{3})+$)/g, '.')},${b} KM`
}
export const priceOr = (f: number) => (f === 0 ? 'Besplatno' : km(f))
export const extra = (f: number) => (f === 0 ? 'uključeno' : `+${km(f)}`)

export const DAYS = ['Ponedjeljak', 'Utorak', 'Srijeda', 'Četvrtak', 'Petak', 'Subota', 'Nedjelja']
export const DAYS_SHORT = ['Pon', 'Uto', 'Sri', 'Čet', 'Pet', 'Sub', 'Ned']
export const MONTHS = ['januar', 'februar', 'mart', 'april', 'maj', 'juni', 'juli', 'august', 'septembar', 'oktobar', 'novembar', 'decembar']
export const weekday = (iso: string) => (new Date(`${iso}T00:00:00Z`).getUTCDay() + 6) % 7
export const addDays = (iso: string, n: number) => {
  const d = new Date(`${iso}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() + n)
  return d.toISOString().slice(0, 10)
}
export const longDate = (iso: string) => `${DAYS[weekday(iso)].toLowerCase()}, ${+iso.slice(8)}. ${MONTHS[+iso.slice(5, 7) - 1]}`
export const shortDate = (iso: string) => `${+iso.slice(8, 10)}. ${+iso.slice(5, 7)}.`

const TZ = 'Europe/Sarajevo'
/** Datum i vrijeme u radnji, bez obzira na vremensku zonu posjetioca. */
export function shopNow(at = new Date()) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(at).map((x) => [x.type, x.value]))
  return { date: `${p.year}-${p.month}-${p.day}`, time: `${p.hour}:${p.minute}` }
}
export const dateTime = (ts: string) => { const n = shopNow(new Date(ts)); return `${shortDate(n.date)} u ${n.time}` }

export function openStatus(s: Settings) {
  const now = shopNow()
  const on = (d: string): Hours => (s.closedDates.includes(d) ? null : s.hours[weekday(d)])
  const h = on(now.date)
  if (h && now.time >= h.open && now.time < h.close) return { open: true, text: `Otvoreno do ${h.close}` }
  if (h && now.time < h.open) return { open: false, text: `Otvaramo danas u ${h.open}` }
  for (let i = 1; i <= 14; i++) {
    const d = addDays(now.date, i), n = on(d)
    if (n) return { open: false, text: `Zatvoreno, otvaramo ${i === 1 ? 'sutra' : longDate(d)} u ${n.open}` }
  }
  return { open: false, text: 'Trenutno zatvoreno' }
}

export const diopter = (n: number) => (n > 0 ? '+' : n < 0 ? '−' : '') + Math.abs(n).toFixed(2).replace('.', ',')
export const eyeText = (e: Eye) => `SPH ${diopter(e.sph)}${e.cyl ? `, CYL ${diopter(e.cyl)}, osa ${e.axis}°` : ''}`

export function configLines(c: ItemConfig | (ItemConfig & { labels?: string[] }) | null | undefined, s?: Settings): string[] {
  if (!c || !('kind' in c)) return []
  if (c.kind === 'sociva') return [`Dioptrija ${diopter(c.power)}`]
  const name = (list: { id: string; name: string }[] | undefined, id: string) => list?.find((o) => o.id === id)?.name ?? id
  const labels = (c as { labels?: string[] }).labels
    ?? [name(s?.lensTypes, c.type), name(s?.lensIndexes, c.index), ...c.coatings.map((x) => name(s?.lensCoatings, x))]
  const rx = c.rx.mode === 'nalaz' ? ['Nalaz donosi kupac u radnju'] : c.rx.mode === 'pregled' ? ['Dioptrija nakon kontrole vida u radnji']
    : [`Desno: ${eyeText(c.rx.od)}`, `Lijevo: ${eyeText(c.rx.os)}`, [c.rx.pd && `PD ${String(c.rx.pd).replace('.', ',')} mm`, c.rx.add && `ADD ${diopter(c.rx.add)}`].filter(Boolean).join(', ')]
  return [labels.join(', '), ...rx].filter(Boolean)
}

export const CATEGORY: Record<string, string> = { okviri: 'Dioptrijski okviri', suncane: 'Sunčane naočale', sociva: 'Kontaktna sočiva', oprema: 'Njega i oprema' }
export const GENDER: Record<string, string> = { zenske: 'Ženske', muske: 'Muške', unisex: 'Za sve', djecije: 'Dječije' }
export const SHAPE: Record<string, string> = {
  okrugle: 'Okrugle', panto: 'Panto', trapez: 'Trapezne', pravougaone: 'Pravougaone', kvadratne: 'Kvadratne',
  macka: 'Mačkaste', pilot: 'Pilot', geometrijske: 'Geometrijske', browline: 'Browline',
}
export const ORDER_STATUS: Record<string, string> = {
  nova: 'Primljena', potvrdjena: 'Potvrđena', u_izradi: 'U izradi', spremna: 'Spremna za preuzimanje', poslana: 'Poslana', zavrsena: 'Završena', otkazana: 'Otkazana',
}
