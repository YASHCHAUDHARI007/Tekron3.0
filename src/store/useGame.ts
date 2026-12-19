import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { api, type Era, type FestEvent, type Registration, type User } from '../lib/api'

// boot → auth → avatar → hub → cockpit → world (event sheet is an overlay on world)
export type View = 'boot' | 'auth' | 'avatar' | 'hub' | 'cockpit' | 'world'
export type NavMode = 'auto' | 'manual'
export type Quality = 'high' | 'balanced'
export type HubSpawn = 'start' | 'door'

type State = {
  view: View
  user: User | null
  era: Era | null
  navMode: NavMode
  quality: Quality
  sound: boolean
  hubSpawn: HubSpawn // where the player appears on the plaza: spawn area, or the time machine door after boarding
  events: FestEvent[]
  registrations: Registration[]
  activeEventId: string | null
  met: Partial<Record<Era, boolean>> // era guides the player has met (mount granted); per session
  // avatar picker draft; not persisted
  draftAvatar: string
  draftAccent: string
  draftOutfit: number

  boot: () => Promise<void>
  signedIn: (u: User) => Promise<void>
  signOut: () => Promise<void>
  setUser: (u: User) => void
  go: (v: View) => void
  travel: (era: Era) => void
  openEvent: (id: string | null) => void
  meet: (era: Era) => void
  addRegistration: (r: Registration) => void
  setNavMode: (m: NavMode) => void
  setQuality: (q: Quality) => void
  setHubSpawn: (s: HubSpawn) => void
  toggleSound: () => void
  setDraftAvatar: (id: string) => void
  setDraftAccent: (hex: string) => void
  setDraftOutfit: (i: number) => void
}

const homeFor = (u: User): View => (u.avatar ? 'hub' : 'avatar')

export const useGame = create<State>()(
  persist(
    (set, get) => ({
      view: 'boot',
      user: null,
      era: null,
      navMode: 'auto',
      quality: 'high',
      sound: false,
      hubSpawn: 'start',
      events: [],
      registrations: [],
      activeEventId: null,
      met: {},
      draftAvatar: 'nova',
      draftAccent: '#f2c14e',
      draftOutfit: 0,

      boot: async () => {
        try {
          await get().signedIn(await api.me())
        } catch {
          set({ view: 'auth' })
        }
      },
      signedIn: async (user) => {
        const [events, registrations] = await Promise.all([api.events(), api.registrations()])
        set({
          user,
          events,
          registrations,
          view: homeFor(user),
          ...(user.avatar ? { draftAvatar: user.avatar, draftAccent: user.accent, draftOutfit: user.outfit } : {}),
        })
      },
      signOut: async () => {
        await api.signOut().catch(() => {})
        set({ user: null, registrations: [], era: null, activeEventId: null, met: {}, view: 'auth', draftAvatar: 'nova', draftAccent: '#f2c14e', draftOutfit: 0 })
      },
      setUser: (user) => set({ user }),
      go: (view) => set({ view, activeEventId: null }),
      travel: (era) => set({ era, view: 'world', activeEventId: null }),
      openEvent: (activeEventId) => set({ activeEventId }),
      meet: (era) => set((s) => ({ met: { ...s.met, [era]: true } })),
      addRegistration: (r) => set((s) => ({ registrations: [...s.registrations, r] })),
      setNavMode: (navMode) => set({ navMode }),
      setQuality: (quality) => set({ quality }),
      setHubSpawn: (hubSpawn) => set({ hubSpawn }),
      toggleSound: () => set((s) => ({ sound: !s.sound })),
      setDraftAvatar: (draftAvatar) => set({ draftAvatar }),
      setDraftAccent: (draftAccent) => set({ draftAccent }),
      setDraftOutfit: (draftOutfit) => set({ draftOutfit }),
    }),
    {
      name: 'tekron-settings',
      partialize: (s) => ({ navMode: s.navMode, quality: s.quality, sound: s.sound }),
    },
  ),
)
