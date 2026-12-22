// Crew accounts for Tekron 3.0. Every call is async with the shape a server call would have, so moving this to an
// HTTP backend later changes only this file.
// shortcut: accounts live in this browser's localStorage (PBKDF2-SHA-256, no server check); move to the Go backend in
// server/ with argon2id/bcrypt and an HttpOnly session cookie before sign-in protects anything real.

export interface RegisteredEvent {
  id: string
  eventName: string
  era?: '0850' | '1920' | '2199' // era events only; competitions have none
  eraLabel?: 'Arabian Nights' | 'Retro 1900s' | 'Future Era'
  category: string // e.g. Hackathon, Robotics, Gaming, Design
  status: 'REGISTERED' | 'PARTICIPATED' | 'FINALIST' | 'WINNER'
  result: string // e.g. "Pending", "1st Place", "Top 10 Finalist", "Participated"
  registeredAt: string
  teamName?: string
}

export type EraIntro = 'arabian-nights' | 'retro' | 'dystopian'

export interface TekronUser {
  id: string // "TK3-XXXX"
  fullName: string
  username: string
  email: string
  college: string
  avatar: 'boy' | 'girl'
  passwordHash: string // `pbkdf2-sha256$<iterations>$<salt hex>$<hash hex>`
  joinedAt: string
  events: RegisteredEvent[]
  completedEraIntros?: EraIntro[] // one-time era openings already played; absent on older accounts
}

export type PublicUser = Omit<TekronUser, 'passwordHash'>
export type NewUser = Pick<TekronUser, 'fullName' | 'email' | 'college' | 'username' | 'avatar'> & { password: string }

const USERS = 'tekron-users'
const SESSION = 'tekron-session'
const INTROS = 'tekron_era_intros_v1' // the same list for guests, and for this browser whoever is signed in

export const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/
export const USERNAME_RE = /^[a-z0-9_]{3,20}$/
export const MIN_PASSWORD = 6

const load = (): TekronUser[] => {
  try { return JSON.parse(localStorage.getItem(USERS) ?? '[]') as TekronUser[] } catch { return [] }
}
const save = (users: TekronUser[]) => localStorage.setItem(USERS, JSON.stringify(users))
const strip = ({ passwordHash, ...u }: TekronUser): PublicUser => { void passwordHash; return u }

export function localIntros(): EraIntro[] {
  try { const v: unknown = JSON.parse(localStorage.getItem(INTROS) ?? '[]'); return Array.isArray(v) ? v as EraIntro[] : [] } catch { return [] }
}
// Adds what this browser has seen to the account; true when that changed it.
function mergeIntros(user: TekronUser) {
  const had = user.completedEraIntros ?? [], all = [...new Set([...had, ...localIntros()])]
  user.completedEraIntros = all
  return all.length > had.length
}
// Remembers a finished era opening here and, when signed in, on the account.
export function completeIntro(intro: EraIntro): PublicUser | null {
  try { localStorage.setItem(INTROS, JSON.stringify([...new Set([...localIntros(), intro])])) } catch { /* private mode: it plays again next visit */ }
  const id = localStorage.getItem(SESSION), users = load(), user = users.find((u) => u.id === id)
  if (!user) return null
  if (mergeIntros(user)) save(users)
  return strip(user)
}

// Slow, salted key derivation, so a copied store can't be brute-forced cheaply.
const ITERATIONS = 600_000
const hex = (b: Uint8Array) => [...b].map((x) => x.toString(16).padStart(2, '0')).join('')
const unhex = (h: string) => new Uint8Array(h.match(/../g)!.map((x) => parseInt(x, 16)))
async function derive(password: string, salt: Uint8Array, iterations: number) {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveBits'])
  return hex(new Uint8Array(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: salt as BufferSource, iterations }, key, 256)))
}
async function hashPassword(password: string) {
  const salt = crypto.getRandomValues(new Uint8Array(16))
  return `pbkdf2-sha256$${ITERATIONS}$${hex(salt)}$${await derive(password, salt, ITERATIONS)}`
}
async function verifyPassword(password: string, stored: string) {
  const [scheme, iter, salt, hash] = stored.split('$')
  if (scheme !== 'pbkdf2-sha256' || !hash) return false
  return (await derive(password, unhex(salt), Number(iter))) === hash
}

export const normUsername = (s: string) => s.trim().toLowerCase()
export const emailTaken = async (email: string) => load().some((u) => u.email === email.trim().toLowerCase())
export const usernameTaken = async (username: string) => load().some((u) => u.username === normUsername(username))

function newId(users: TekronUser[]) {
  for (;;) {
    const id = `TK3-${Math.floor(Math.random() * 36 ** 4).toString(36).toUpperCase().padStart(4, '0')}`
    if (!users.some((u) => u.id === id)) return id
  }
}

export async function register(input: NewUser): Promise<PublicUser> {
  const users = load()
  const email = input.email.trim().toLowerCase()
  const username = normUsername(input.username)
  if (!input.fullName.trim()) throw new Error('Enter your full name.')
  if (!EMAIL_RE.test(email)) throw new Error('Enter a valid email address.')
  if (!USERNAME_RE.test(username)) throw new Error('Usernames use 3 to 20 lowercase letters, numbers or underscores.')
  if (input.password.length < MIN_PASSWORD) throw new Error(`Passwords need at least ${MIN_PASSWORD} characters.`)
  if (users.some((u) => u.email === email)) throw new Error('That email already has an account.')
  if (users.some((u) => u.username === username)) throw new Error('That username is taken.')
  const id = newId(users)
  const user: TekronUser = {
    id, email, username, fullName: input.fullName.trim(), college: input.college.trim(), avatar: input.avatar,
    passwordHash: await hashPassword(input.password), joinedAt: new Date().toISOString(), events: [], completedEraIntros: localIntros(),
  }
  save([...users, user])
  localStorage.setItem(SESSION, id)
  return strip(user)
}

// Username or email. Returns null when either part is wrong, without saying which.
export async function login(identifier: string, password: string): Promise<PublicUser | null> {
  const key = identifier.trim().toLowerCase()
  const found = load().find((u) => u.username === key || u.email === key)
  if (!found || !(await verifyPassword(password, found.passwordHash))) return null
  const users = load(), user = users.find((u) => u.id === found.id) ?? found // read again: hashing takes a while
  if (mergeIntros(user)) save(users)
  localStorage.setItem(SESSION, user.id)
  return strip(user)
}

export function logout() { localStorage.removeItem(SESSION) }

export function currentUser(): PublicUser | null {
  const id = localStorage.getItem(SESSION)
  const user = id ? load().find((u) => u.id === id) : undefined
  return user ? strip(user) : null
}

export async function updateAvatar(id: string, avatar: TekronUser['avatar']): Promise<PublicUser | null> {
  const users = load()
  const user = users.find((u) => u.id === id)
  if (!user) return null
  user.avatar = avatar
  save(users)
  return strip(user)
}

// Adds an event to the user's dossier once; registering again is a no-op.
export async function registerForEvent(id: string, event: Pick<RegisteredEvent, 'id' | 'eventName' | 'category'>): Promise<PublicUser | null> {
  const users = load()
  const user = users.find((u) => u.id === id)
  if (!user) return null
  if (!user.events.some((e) => e.id === event.id)) {
    user.events.push({ ...event, status: 'REGISTERED', result: 'Pending', registeredAt: new Date().toISOString() })
    save(users)
  }
  return strip(user)
}

export const firstName = (u: Pick<TekronUser, 'fullName'>) => u.fullName.trim().split(/\s+/)[0]
export const AVATARS: Record<TekronUser['avatar'], { src: string; label: string }> = {
  boy: { src: '/images/avatar-boy.png', label: 'Male Chrononaut' },
  girl: { src: '/images/avatar-girl.png', label: 'Female Chrononaut' },
}
