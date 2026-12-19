import eventsData from '../../server/events.json'
import type { Era, FestEvent, Registration, User } from './api'

// Preview build only: a local profile with no password. Nothing here is a real account or registration.
type StoredUser = User
type StoredRegistration = Registration & { userId: number }
type DemoStore = {
  nextUserId: number
  sessionUserId: number | null
  users: StoredUser[]
  registrations: StoredRegistration[]
}

const STORAGE_KEY = 'tekron-demo-state'
const AVATARS = new Set(['nova', 'rook', 'sable', 'pip'])
const HEX_COLOR = /^#[0-9a-fA-F]{6}$/
const ERA_CODE: Record<Era, string> = { arabian: 'AN', retro: 'RT', future: 'FT' }
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const BASE32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'

const emptyStore = (): DemoStore => ({
  nextUserId: 1,
  sessionUserId: null,
  users: [],
  registrations: [],
})

function load(): DemoStore {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return emptyStore()
    const parsed = JSON.parse(raw) as Partial<DemoStore>
    return {
      nextUserId: typeof parsed.nextUserId === 'number' ? parsed.nextUserId : 1,
      sessionUserId: typeof parsed.sessionUserId === 'number' ? parsed.sessionUserId : null,
      // strip credentials saved by older preview builds
      users: Array.isArray(parsed.users) ? parsed.users.map(({ passwordHash: _p, ...u }: StoredUser & { passwordHash?: string }) => u) : [],
      registrations: Array.isArray(parsed.registrations) ? parsed.registrations : [],
    }
  } catch {
    return emptyStore()
  }
}

function save(store: DemoStore) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(store))
}

function clean(s: string, max: number): [string, boolean] {
  const trimmed = s.trim()
  return [trimmed, trimmed.length > 0 && [...trimmed].length <= max]
}

function publicUser(u: StoredUser): User {
  return {
    id: u.id,
    email: u.email,
    name: u.name,
    age: u.age,
    college: u.college,
    avatar: u.avatar,
    accent: u.accent,
    outfit: u.outfit,
  }
}

function ticketSuffix(): string {
  const bytes = new Uint8Array(6)
  crypto.getRandomValues(bytes)
  return Array.from(bytes, (b) => BASE32[b % BASE32.length]).join('')
}

export function createDemoApi(ApiErrorClass: new (status: number, message: string) => Error) {
  const events = eventsData as FestEvent[]
  const eventsById = new Map(events.map((e) => [e.id, e]))

  function requireUser(store: DemoStore): StoredUser {
    if (store.sessionUserId === null) throw new ApiErrorClass(401, 'not signed in')
    const user = store.users.find((u) => u.id === store.sessionUserId)
    if (!user) throw new ApiErrorClass(401, 'session expired')
    return user
  }

  return {
    signUp: async (b: { name: string; age: number; college: string; email: string; password: string }): Promise<User> => {
      const [name, okName] = clean(b.name, 80)
      const [college, okCollege] = clean(b.college, 120)
      const email = b.email.trim().toLowerCase()
      if (!okName) throw new ApiErrorClass(400, 'enter your full name')
      if (!okCollege) throw new ApiErrorClass(400, 'enter your college name')
      if (!Number.isFinite(b.age) || b.age < 10 || b.age > 100) throw new ApiErrorClass(400, 'enter a valid age')
      if (!EMAIL_RE.test(email) || email.length > 254) throw new ApiErrorClass(400, 'enter a valid email')
      if (b.password.length < 8 || b.password.length > 72) throw new ApiErrorClass(400, 'password must be 8–72 characters')

      const store = load()
      // No passwords in preview, so an old profile with this email is replaced, not reclaimed.
      const old = store.users.find((u) => u.email === email)
      if (old) {
        store.users = store.users.filter((u) => u !== old)
        store.registrations = store.registrations.filter((r) => r.userId !== old.id)
      }
      const user: StoredUser = {
        id: store.nextUserId++,
        email,
        name,
        age: Math.trunc(b.age),
        college,
        avatar: '',
        accent: '',
        outfit: 0,
      }
      store.users.push(user)
      store.sessionUserId = user.id
      save(store)
      return publicUser(user)
    },

    signIn: async (_b: { email: string; password: string }): Promise<User> => {
      // Preview has no passwords, so it can't verify anyone: refuse rather than fake a sign-in.
      throw new ApiErrorClass(501, 'Sign-in needs the live Tekron server. In this preview, create a preview profile instead.')
    },

    signOut: async (): Promise<void> => {
      const store = load()
      store.sessionUserId = null
      save(store)
    },

    me: async (): Promise<User> => {
      return publicUser(requireUser(load()))
    },

    setAvatar: async (avatar: string, accent: string, outfit: number): Promise<User> => {
      if (!AVATARS.has(avatar)) throw new ApiErrorClass(400, 'unknown avatar')
      if (!HEX_COLOR.test(accent)) throw new ApiErrorClass(400, 'accent must be a #rrggbb colour')
      if (!Number.isInteger(outfit) || outfit < 0 || outfit > 2) throw new ApiErrorClass(400, 'unknown outfit')
      const store = load()
      const user = requireUser(store)
      user.avatar = avatar
      user.accent = accent
      user.outfit = outfit
      save(store)
      return publicUser(user)
    },

    events: async (): Promise<FestEvent[]> => events,

    registrations: async (): Promise<Registration[]> => {
      const store = load()
      const user = requireUser(store)
      return store.registrations
        .filter((r) => r.userId === user.id)
        .sort((a, b) => a.createdAt - b.createdAt)
        .map(({ userId: _userId, ...r }) => r)
    },

    register: async (b: { eventId: string; teamName?: string; teammates?: string[] }): Promise<Registration> => {
      const store = load()
      const user = requireUser(store)
      const ev = eventsById.get(b.eventId)
      if (!ev) throw new ApiErrorClass(400, 'unknown event')
      const mates = (b.teammates ?? [])
        .map((m) => clean(m, 80))
        .filter(([, ok]) => ok)
        .map(([m]) => m)
      const size = 1 + mates.length
      const [team] = clean(b.teamName ?? '', 60)
      if (size < ev.teamMin || size > ev.teamMax) {
        throw new ApiErrorClass(400, "team size doesn't fit this event")
      }
      if (ev.teamMax > 1 && size > 1 && !team) {
        throw new ApiErrorClass(400, 'give your team a name')
      }
      if (store.registrations.some((r) => r.userId === user.id && r.eventId === ev.id)) {
        throw new ApiErrorClass(409, "you're already registered for this event")
      }
      const reg: Registration = {
        ticket: `PREVIEW-${ERA_CODE[ev.era]}-${ticketSuffix()}`,
        eventId: ev.id,
        teamName: team,
        teammates: mates,
        createdAt: Math.floor(Date.now() / 1000),
      }
      store.registrations.push({ ...reg, userId: user.id })
      save(store)
      return reg
    },
  }
}
