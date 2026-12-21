import { create } from 'zustand'
import { sfx } from '../lib/sound'
import type { EraId } from '../lib/eras'

// hub -> era (era select) -> warp (the five-beat cutscene) -> door (arrival)
export type Phase = 'hub' | 'era' | 'warp' | 'door'
export type Drawer = 'COMPETITIONS' | 'GALLERY' | 'ABOUT' | 'SPONSORS' | 'CONTACT' | 'HOSPITALITY'

type State = {
  phase: Phase
  era: EraId | null
  drawer: Drawer | null
  chat: boolean
  loadError: boolean
  sound: boolean
  set: (p: Partial<State>) => void
  toggleSound: () => void
}

export const useGame = create<State>()((set, get) => ({
  phase: 'hub',
  era: null,
  drawer: null,
  chat: false,
  loadError: false,
  sound: false,
  set,
  toggleSound: () => {
    const sound = !get().sound
    sfx.enable(sound)
    set({ sound })
  },
}))
