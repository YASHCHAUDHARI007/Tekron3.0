import type { ComponentType, CSSProperties, ReactNode } from 'react'
import type { AvatarMotion } from '../art/avatars/Avatar'
import type { Camera } from '../engine/camera'
import type { Layer } from '../engine/Diorama'
import type { Particles, PresetName } from '../engine/particles'
import type { Rect } from '../engine/player'
import type { Era } from '../lib/api'
import type { DialogueTheme } from '../ui/Dialogue'

export type Point = { x: number; y: number }

/** Mutable, written by the shell each frame: facing the guide should look towards. */
export type GuideMotion = { facing?: 'down' | 'left' | 'right'; wave?: number }
/** Guide sprite: same 200x320 box and feet anchor as Avatar (AVATAR_SIZE / AVATAR_ANCHOR). */
export type GuideBodyProps = { motion: GuideMotion; style?: CSSProperties; title?: string }

export type PavilionDef = {
  eventId: string // must match a FestEvent id of this era
  /** entrance point on the ground: where the player stands, the prompt and waypoint anchor here */
  x: number
  y: number
  /** art in local coords with the origin at the entrance; y-sorted at the entrance y */
  render: (s: { highlighted: boolean }) => ReactNode
  /** world-space collision rects for the building */
  solids: Rect[]
}

export type WorldConfig = {
  era: Era
  w: number
  h: number
  solids: Rect[] // map bounds + scenery (pavilion and time-machine solids are added by the shell)

  /** ground art, back to front */
  layers: Layer[]
  /** far horizon band drawn under the ground (depth < 1 for parallax); transparent where the ground covers it */
  backdrop?: Layer
  /** overhead art drawn over objects and VFX (light pools, drifting lanterns, hanging strings) */
  foreground?: Layer[]
  /** y-sorted scenery (each child sets zIndex = its feet y) */
  props: ReactNode
  /** light ambient particles emitted over the visible area */
  ambient?: { preset: PresetName; perSecond: number }[]

  /** time machine base point (cradle front-centre); the player's spawn is its door */
  landing: Point
  landingVfx: (p: Particles, cam: Camera, at: Point) => void

  pavilions: PavilionDef[]

  guide: {
    name: string
    Body: ComponentType<GuideBodyProps>
    Portrait: ComponentType<{ className?: string }>
    /** first-summon lines; should explain the 4 events and grant the mount */
    intro: (firstName: string) => string[]
    dialogueTheme: Partial<DialogueTheme>
    /** summon / dismiss puff at (x, y) */
    puff: (p: Particles, x: number, y: number) => void
    /** optional copy overrides for the menu steps */
    say?: Partial<{ menu: (first: string) => string; events: string; how: (title: string) => string; bye: string }>
  }

  /** bottom-right HUD artifact; call `summon()` when the player activates it */
  Companion: ComponentType<{ summon: () => void; disabled: boolean }>

  mount: {
    name: string // "Magic carpet"
    rideLabel: string // "Ride carpet"
    /** drawn under the avatar, feet-anchored at (0, 0); receives the avatar's motion object */
    Mount: ComponentType<{ motion: AvatarMotion }>
    walkSpeed: number
    mountSpeed: number
    lift: number // world units the avatar floats above the ground while riding
    trailPreset: PresetName
  }
}
