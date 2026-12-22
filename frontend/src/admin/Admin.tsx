import { CalendarDays, ExternalLink, Glasses, LayoutDashboard, LogOut, Mail, Package, Settings2, Stethoscope } from 'lucide-react'
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type FormEvent } from 'react'
import { Link, NavLink, Route, Routes, useLocation } from 'react-router'
import { api, ApiError } from '../api'
import { useShop } from '../store'
import { Field } from '../ui'
import './admin.css'
import { Appointments, Messages, Orders, Overview, type OverviewData } from './Daily'
import { Products } from './Products'
import { ServicesAdmin, SettingsAdmin } from './Setup'

type Call = <T = unknown>(path: string, method?: string, body?: unknown) => Promise<T>
const AuthContext = createContext<{ call: Call; refresh: () => void; overview: OverviewData | null } | null>(null)
export const useAdmin = () => useContext(AuthContext)!
const KEY = 'admin-token'
const get = () => { try { return localStorage.getItem(KEY) ?? '' } catch { return '' } }

/** Učitava listu i izlaže ponovno učitavanje. */
export function useList<T>(path: string) {
  const { call } = useAdmin()
  const [data, setData] = useState<T | null>(null), [error, setError] = useState('')
  const reload = useCallback(async () => {
    try { setData(await call<T>(path)); setError('') } catch (e) { setError((e as Error).message) }
  }, [call, path])
  useEffect(() => { setData(null); void reload() }, [reload])
  return { data, error, reload, setError }
}

export default function Admin() {
  const { settings } = useShop()
  const [token, setToken] = useState(get)
  const [overview, setOverview] = useState<OverviewData | null>(null)
  const loc = useLocation()
  useEffect(() => { document.title = `Administracija | ${settings.shopName}` }, [settings.shopName])

  const save = useCallback((t: string) => { try { if (t) localStorage.setItem(KEY, t); else localStorage.removeItem(KEY) } catch { /* bez pamćenja */ } setToken(t) }, [])
  const call = useCallback<Call>(async (path, method, body) => {
    try { return await api(`/api/admin${path}`, { method, body, token }) } catch (e) { if (e instanceof ApiError && e.status === 401) save(''); throw e }
  }, [token, save])
  const refresh = useCallback(() => { if (token) call<OverviewData>('/overview').then(setOverview).catch(() => {}) }, [token, call])
  // Nove narudžbe se pojave same: provjera svake minute i pri svakoj promjeni stranice.
  useEffect(() => { refresh(); const t = setInterval(() => { if (!document.hidden) refresh() }, 60_000); return () => clearInterval(t) }, [refresh, loc.pathname])
  const ctx = useMemo(() => ({ call, refresh, overview }), [call, refresh, overview])

  if (!token) return <Login onToken={save} />
  const nav = [
    ['/admin', 'Pregled', LayoutDashboard, 0], ['/admin/narudzbe', 'Narudžbe', Package, overview?.newOrders], ['/admin/termini', 'Termini', CalendarDays, 0],
    ['/admin/proizvodi', 'Proizvodi', Glasses, 0], ['/admin/usluge', 'Usluge', Stethoscope, 0], ['/admin/poruke', 'Poruke', Mail, overview?.newMessages], ['/admin/postavke', 'Postavke', Settings2, 0],
  ] as const
  return (
    <AuthContext value={ctx}>
      <div className="adm">
        <aside><b className="adm-name">{settings.shopName}</b>
          <nav aria-label="Administracija">{nav.map(([to, t, Icon, n]) => <NavLink key={to} to={to} end={to === '/admin'}><Icon size={18} />{t}{n ? <span className="count">{n}</span> : null}</NavLink>)}</nav>
          <div className="adm-foot"><Link to="/"><ExternalLink size={16} /> Otvori sajt</Link><button onClick={() => save('')}><LogOut size={16} /> Odjava</button></div></aside>
        <main>
          <Routes>
            <Route index element={<Overview />} /><Route path="narudzbe" element={<Orders />} /><Route path="termini" element={<Appointments />} />
            <Route path="proizvodi" element={<Products />} /><Route path="usluge" element={<ServicesAdmin />} /><Route path="poruke" element={<Messages />} /><Route path="postavke" element={<SettingsAdmin />} />
            <Route path="*" element={<p>Ova stranica ne postoji.</p>} />
          </Routes>
        </main>
      </div>
    </AuthContext>
  )
}

function Login({ onToken }: { onToken: (t: string) => void }) {
  const { settings } = useShop()
  const [error, setError] = useState(''), [busy, setBusy] = useState(false)
  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const f = Object.fromEntries(new FormData(e.currentTarget))
    setBusy(true); setError('')
    try { onToken((await api<{ token: string }>('/api/admin/login', { body: f })).token) } catch (x) { setError((x as Error).message); setBusy(false) }
  }
  return (
    <main className="adm-login"><form className="panel form" onSubmit={submit}><h1>{settings.shopName}</h1><p>Prijava za osoblje</p>
      <Field label="E-mail" name="email" type="email" autoComplete="username" required /><Field label="Lozinka" name="password" type="password" autoComplete="current-password" required />
      {error && <p className="error" role="alert">{error}</p>}<button className="btn" disabled={busy}>{busy ? 'Prijava…' : 'Prijavi se'}</button><Link to="/" className="fine">Nazad na sajt</Link></form></main>
  )
}
