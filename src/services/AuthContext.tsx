import { createContext, useContext, useState, type ReactNode } from 'react'
import * as auth from './authService'

type Auth = {
  user: auth.PublicUser | null
  register: (input: auth.NewUser) => Promise<auth.PublicUser>
  login: (identifier: string, password: string) => Promise<auth.PublicUser | null>
  logout: () => void
  setAvatar: (avatar: auth.TekronUser['avatar']) => Promise<void>
  registerForEvent: (event: Pick<auth.RegisteredEvent, 'id' | 'eventName' | 'category'>) => Promise<void>
  completeIntro: (intro: auth.EraIntro) => void // guests too
}

const Ctx = createContext<Auth | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState(auth.currentUser) // session survives a reload
  const value: Auth = {
    user,
    register: async (input) => { const u = await auth.register(input); setUser(u); return u },
    login: async (id, pw) => { const u = await auth.login(id, pw); if (u) setUser(u); return u },
    logout: () => { auth.logout(); setUser(null) },
    setAvatar: async (avatar) => { if (user) setUser(await auth.updateAvatar(user.id, avatar)) },
    completeIntro: (intro) => { const u = auth.completeIntro(intro); if (u) setUser(u) },
    registerForEvent: async (event) => { if (user) setUser(await auth.registerForEvent(user.id, event)) },
  }
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}

export function useAuth() {
  const a = useContext(Ctx)
  if (!a) throw new Error('useAuth must be used inside AuthProvider')
  return a
}
