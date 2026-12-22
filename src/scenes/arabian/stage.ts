import { create } from 'zustand'
import type { PalaceId } from '../../data/arabianEvents'

// The era's story beats, in order. Movement stays locked until `flight`.
//   arrival  sky portal and starship landing cutscene
//   buried   first person; the lamp waits in the sand (click it or press E)
//   raise    the lamp shakes off the sand and floats up to the traveller
//   rub      drag across the lamp until rub reaches 1
//   genie    smoke, the genie rises out of it onto his stage (the DOM console) and speaks
//   mount    the genie flies to the assistant slot and the traveller steps aboard
//   flight   free carpet flight
export type Stage = 'arrival' | 'buried' | 'raise' | 'rub' | 'genie' | 'mount' | 'flight'

type State = {
  ready: boolean // first clean frame drawn; the page lifts its cover
  stage: Stage
  rub: number // 0..1, written at most ~20 times a second
  speaking: boolean // the genie is in front of the traveller and his dialogue is open
  granted: boolean // he has handed over the carpet: it unrolls
  docked: boolean // the genie now sits in the assistant slot
  open: boolean // the genie's chat stage
  leaving: boolean // on the way home: the take-off plays, the HUD is gone
  welcome: boolean // greet a returning traveller once
  gate: PalaceId | null // palace whose gate is within range
  aboard: boolean // the carpet is beside the parked starship: offer the flight home
  registered: PalaceId[]
  set: (p: Partial<State>) => void
}

const START = { ready: false, stage: 'arrival' as Stage, rub: 0, speaking: false, granted: false, docked: false, open: false, leaving: false, welcome: false, gate: null, aboard: false }

export const useArabian = create<State>()((set) => ({ ...START, registered: [], set }))
export const resetArabian = () => useArabian.setState(START) // registrations last for the visit

// Per-frame flight state: the scene writes it, the HUD reads it in its own rAF. Never React state.
export const flight = { x: 0, y: 1.7, z: 0, yaw: 0, pitch: 0, speed: 0, boost: 0 }

// Requests from the UI that the scene carries out.
export const actions: { pickUp: () => void; dialogueDone: () => void; teleport: (id: PalaceId) => void; skip: () => void; replay: () => void; depart: () => void; key: (code: string, down: boolean) => void } = {
  pickUp: () => {}, dialogueDone: () => {}, teleport: () => {}, skip: () => {}, replay: () => {}, depart: () => {}, key: () => {},
}
