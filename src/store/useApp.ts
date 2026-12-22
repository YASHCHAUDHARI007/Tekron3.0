import { create } from 'zustand'
import { travelAudio } from '../audio/travelAudio'
import { sfx } from '../lib/sound'
import type { EraId } from '../lib/eras'
import { LIVERY_KEY, savedLivery, type LiveryId } from '../config/shipLiveries'

// hub -> era (era select) -> warp (the cutscene, which ends on the era's own page and puts the lab back to hub)
// return: on the way home from an era, from the era's take-off until the ship is back on its pad
export type Phase = 'hub' | 'era' | 'warp' | 'return'
export type ChatMode = 'chat' | 'login' | 'register'

type State = {
  phase: Phase
  era: EraId | null
  chat: boolean
  chatMode: ChatMode // what Chitrangda is doing when the stage opens
  profile: boolean // crew profile overlay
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
  chat: false,
  chatMode: 'chat',
  profile: false,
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
    travelAudio.setEnabled(sound)
    set({ sound })
  },
}))
