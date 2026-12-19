import { create } from 'zustand'
import { api, type User } from '../lib/api'
import { sfx } from '../lib/sound'

export type View = 'boot' | 'host' | 'machine' | 'era'
export type EraId = 'retro' | 'arabian' | 'future'

type State = {
  view: View
  user: User | null
  era: EraId | null
  welcomed: boolean // Chitrangda has already greeted this signed-in user in this visit
  sound: boolean
  boot: () => Promise<void>
  signedIn: (u: User) => void
  signOut: () => Promise<void>
  go: (v: View) => void
  travel: (e: EraId) => void
  toggleSound: () => void
}

export const useGame = create<State>()((set, get) => ({
  view: 'boot',
  user: null,
  era: null,
  welcomed: false,
  sound: false,
  boot: async () => {
    try {
      set({ user: await api.me(), view: 'host' })
    } catch {
      set({ user: null, view: 'host' })
    }
  },
  signedIn: (user) => set({ user, welcomed: true }),
  signOut: async () => {
    await api.signOut().catch(() => {})
    set({ user: null, era: null, welcomed: false, view: 'host' })
  },
  go: (view) => set({ view, ...(view === 'host' ? { welcomed: true } : {}) }),
  travel: (era) => set({ era, view: 'era' }),
  toggleSound: () => {
    const sound = !get().sound
    sfx.enable(sound)
    set({ sound })
  },
}))
