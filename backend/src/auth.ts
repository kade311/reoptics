import { createHash, createHmac, timingSafeEqual } from 'node:crypto'

const DAY = 86_400_000
const eq = (a: string, b: string) =>
  timingSafeEqual(createHash('sha256').update(a).digest(), createHash('sha256').update(b).digest())

export interface AuthConfig { email: string; password: string; secret: string }

// Lozinka ulazi u ključ, pa njena promjena odmah poništava sve stare prijave.
const sign = (cfg: AuthConfig, payload: string) =>
  createHmac('sha256', `${cfg.secret}:${cfg.password}`).update(payload).digest('base64url')

export function login(cfg: AuthConfig, email: string, password: string): string | null {
  const okMail = eq(email.trim().toLowerCase(), cfg.email.trim().toLowerCase())
  const okPass = eq(password, cfg.password)
  if (!okMail || !okPass) return null
  const exp = String(Date.now() + 7 * DAY)
  return `${exp}.${sign(cfg, exp)}`
}

export function verify(cfg: AuthConfig, token: string): boolean {
  const [exp, sig] = token.split('.')
  if (!exp || !sig) return false
  return eq(sig, sign(cfg, exp)) && Number(exp) > Date.now()
}
