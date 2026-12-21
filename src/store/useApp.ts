import { create } from 'zustand'
import { sfx } from '../lib/sound'
import type { EraId } from '../lib/eras'
import { LIVERY_KEY, savedLivery, type LiveryId } from '../config/shipLiveries'

// hub -> era (era select) -> warp (the five-beat cutscene) -> arrival
export type Phase = 'hub' | 'era' | 'warp' | 'arrival'
export type Drawer = 'COMPETITIONS' | 'GALLERY' | 'ABOUT' | 'SPONSORS' | 'CONTACT' | 'HOSPITALITY'

type State = {
  phase: Phase
  era: EraId | null
  drawer: Drawer | null
  chat: boolean
  loadError: boolean
  ready: boolean // 3D scene loaded and drawing; lifts the preloader
  sound: boolean
  livery: LiveryId
  setLivery: (l: LiveryId) => void
  set: (p: Partial<State>) => void
  toggleSound: () => void
}

export const useApp = create<State>()((set, get) => ({
  phase: 'hub',
  era: null,
  drawer: null,
  chat: false,
  loadError: false,
  ready: false,
  sound: false,
  livery: savedLivery(),
  setLivery: (livery) => {
    try { localStorage.setItem(LIVERY_KEY, livery) } catch { /* private mode: the pick lasts this visit */ }
    set({ livery })
  },
  set,
  toggleSound: () => {
    const sound = !get().sound
    sfx.enable(sound)
    set({ sound })
  },
}))
