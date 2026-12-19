import { createDemoApi } from './demoApi'

export type Era = 'arabian' | 'retro' | 'future'

export type User = {
  id: number
  email: string
  name: string
  age: number
  college: string
  avatar: string // '' until picked
  accent: string
  outfit: number // 0..2, palette variant of the avatar
}

export type FestEvent = {
  id: string
  era: Era
  title: string
  category: string
  tagline: string
  description: string
  schedule: string
  venue: string
  prize: string
  rules: string[]
  teamMin: number
  teamMax: number
}

export type Registration = {
  ticket: string
  eventId: string
  teamName: string
  teammates: string[]
  createdAt: number
}

export class ApiError extends Error {
  status: number
  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}

async function req<T>(method: string, path: string, body?: unknown): Promise<T> {
  let res: Response
  try {
    res = await fetch('/api' + path, {
      method,
      credentials: 'same-origin',
      headers: body ? { 'Content-Type': 'application/json' } : undefined,
      body: body ? JSON.stringify(body) : undefined,
    })
  } catch {
    throw new ApiError(0, "Can't reach the Tekron server. Check your connection and try again.")
  }
  if (res.status === 204) return undefined as T
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw new ApiError(res.status, data.error ?? `request failed (${res.status})`)
  return data as T
}

const httpApi = {
  signUp: (b: { name: string; age: number; college: string; email: string; password: string }) =>
    req<User>('POST', '/signup', b),
  signIn: (b: { email: string; password: string }) => req<User>('POST', '/signin', b),
  signOut: () => req<void>('POST', '/signout'),
  me: () => req<User>('GET', '/me'),
  setAvatar: (avatar: string, accent: string, outfit: number) => req<User>('PUT', '/me/avatar', { avatar, accent, outfit }),
  events: () => req<FestEvent[]>('GET', '/events'),
  registrations: () => req<Registration[]>('GET', '/registrations'),
  register: (b: { eventId: string; teamName?: string; teammates?: string[] }) =>
    req<Registration>('POST', '/registrations', b),
}

export const api = import.meta.env.VITE_DEMO_MODE === 'true' ? createDemoApi(ApiError) : httpApi
