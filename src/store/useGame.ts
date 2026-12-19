import { create } from 'zustand'
import { sfx } from '../lib/sound'
import type { EraId } from '../lib/eras'

// hub -> era (era select) -> warp (ignition + tunnel) -> clock -> portal (white, then black) -> door (arrival)
export type Phase = 'hub' | 'era' | 'warp' | 'clock' | 'portal' | 'door'
export type Drawer = 'COMPETITIONS' | 'GALLERY' | 'ABOUT' | 'SPONSORS' | 'CONTACT' | 'HOSPITALITY'
export type Line = 'greet' | 'era' | null

type State = {
  phase: Phase
  era: EraId | null
  line: Line // which Chitrangda line is on screen, null when she is dismissed
  drawer: Drawer | null
  shipError: boolean
  sound: boolean
  set: (p: Partial<State>) => void
  toggleSound: () => void
}

export const useGame = create<State>()((set, get) => ({
  phase: 'hub',
  era: null,
  line: 'greet',
  drawer: null,
  shipError: false,
  sound: false,
  set,
  toggleSound: () => {
    const sound = !get().sound
    sfx.enable(sound)
    set({ sound })
  },
}))
