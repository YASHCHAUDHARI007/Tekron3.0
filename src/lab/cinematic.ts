import gsap from 'gsap'
import { ERAS, ERA_ORDER, type EraId } from '../lib/eras'
import { travelAudio } from '../audio/travelAudio'
import { useApp } from '../store/useApp'
import type { EraIntro } from '../services/authService'
import { HOVER, parkRig, reducedMotion, resetRig, rig } from './rig'

// portal centre is y = 6 (PORTAL_POS in Portal.tsx; not imported, that would pull the 3D chunk into the main bundle)
const HOVER_TO_PORTAL = 6 - HOVER - 0.9 // the hull's centre sits ~0.9 above its base

// DOM overlays the timeline drives; Arrival registers them.
export const dom: Record<'white' | 'flash', HTMLElement | null> = { white: null, flash: null }
// The router's navigate, registered by App.
export type HomeState = { returnFromEra: EraIntro; skipped?: boolean }
export const route: { go: (path: string, state?: HomeState) => void } = { go: () => {} }

let tl: gsap.core.Timeline | null = null
let holding = false // the white is up, waiting for the next page to draw
let waiting: (() => void) | null = null // ticker callback while the lab gets its first frames out

function resetDom() {
  gsap.killTweensOf([dom.white, dom.flash])
  gsap.killTweensOf(reveal)
  if (waiting) gsap.ticker.remove(waiting)
  waiting = null
  gsap.set([dom.white, dom.flash], { clearProps: 'all' })
  gsap.set([dom.white, dom.flash], { autoAlpha: 0 })
  holding = false
  if (dom.white) delete dom.white.dataset.hold
}

export function zoom(to: 0 | 1) {
  gsap.to(rig, { zoom: to, fov: to ? 44 : 40, duration: reducedMotion() ? 0.01 : 1.4, ease: 'power3.inOut', overwrite: 'auto' })
}

export function reset() {
  tl?.kill()
  tl = null
  gsap.killTweensOf(rig)
  travelAudio.cut()
  resetDom()
  resetRig()
  useApp.getState().set({ phase: 'hub', era: null })
}

export function skip() {
  tl?.progress(1)
  travelAudio.cut() // jumping the playhead fires every cue at once
}

// Hands over to the era's page under solid white. The white stays up through the route change until the page calls
// reveal(), so there is never a frame of anything else.
function handoff(era: EraId) {
  holding = true
  gsap.set(dom.white, { autoAlpha: 1 })
  if (dom.white) dom.white.dataset.hold = '' // a loader fades in on the white if the page is slow
  route.go(ERAS[era].path)
  gsap.delayedCall(25, reveal) // never leave a visitor on white if the page fails to load
  // the lab is off screen from here: put it back to rest so returning is clean
  gsap.killTweensOf(rig)
  resetRig()
  useApp.getState().set({ phase: 'hub', era: null })
}

export const isHolding = () => holding
export function reveal(secs = 0.65, ease = 'power2.out') {
  if (!holding) return
  holding = false
  gsap.killTweensOf(reveal)
  gsap.killTweensOf(dom.white)
  if (dom.white) delete dom.white.dataset.hold
  gsap.to(dom.white, { autoAlpha: 0, duration: secs, ease })
}

// The way home, first half: white over the era page, then the lab's address. App calls land() once it is there.
export function leave(from: EraIntro, secs = 0.3, skipped = false) {
  if (holding) return
  holding = true
  useApp.getState().set({ phase: 'return', chat: false, profile: false })
  gsap.to(dom.white, {
    autoAlpha: 1, duration: secs, ease: 'power3.in', overwrite: true,
    onComplete: () => {
      if (dom.white) dom.white.dataset.hold = ''
      route.go('/', { returnFromEra: from, skipped })
    },
  })
}

// Second half, staged behind the white: the ship comes back out of the black portal, turns and settles on its pad.
export function land(skipped = false) {
  tl?.kill()
  tl = null
  gsap.killTweensOf(rig)
  resetRig()
  const plain = skipped || reducedMotion()
  if (!plain) Object.assign(rig, { portal: 1, shipZ: -40, lift: HOVER_TO_PORTAL, yaw: -Math.PI, throttle: 1.7, dim: 0.35, dock: 1, fov: 34 })
  const since = gsap.ticker.time
  let frames = 0
  waiting = () => {
    if (gsap.ticker.time - since > 20) return reset() // the lab never came up: hand over to the normal loader
    if (!useApp.getState().ready || ++frames < 10) return // about 0.15 s of drawn frames
    gsap.ticker.remove(waiting!)
    waiting = null
    if (plain) { useApp.getState().set({ phase: 'hub' }); reveal() } else touchdown()
  }
  gsap.ticker.add(waiting)
}

function touchdown() {
  const t = (tl = gsap.timeline())
  if (import.meta.env.DEV) Object.assign(window, { __tl: t })
  // the white closes in on the glowing portal: over a dark hangar a plain fade would pass through flat grey
  holding = false
  gsap.killTweensOf([reveal, dom.white])
  if (dom.white) delete dom.white.dataset.hold
  const mask = 'radial-gradient(circle at 50% 46%, #000 calc(var(--iris) - 14vmax), transparent var(--iris))'
  gsap.fromTo(dom.white, { '--iris': '88vmax', maskImage: mask, webkitMaskImage: mask }, {
    '--iris': '0vmax', duration: 0.6, ease: 'power2.inOut', onComplete: () => { gsap.set(dom.white, { clearProps: 'all' }); gsap.set(dom.white, { autoAlpha: 0 }) },
  })

  // out through the horizon and down the hangar in one long glide (0.3 – 3.5)
  t.to(rig, { shipZ: 0, duration: 3.3, ease: 'sine.inOut' }, 0.2)
  t.to(rig, { wave: 1, duration: 1.5, ease: 'power1.out' }, 0.5)
  t.to(rig, { shake: 0.2, duration: 0.5, ease: 'power2.in' }, 0.4)
  t.to(rig, { shake: 0, duration: 1.2, ease: 'power2.out' }, 0.9)
  t.to(rig, { lift: 1.1, duration: 2.1, ease: 'sine.inOut' }, 1.3)

  // the turn: leans in, swings wide, comes out on the idle heading (1.6 – 3.7)
  t.to(rig, { yaw: -0.55, duration: 2.1, ease: 'power2.inOut' }, 1.6)
  t.to(rig, { bank: 0.3, shipX: 1.3, duration: 1.0, ease: 'sine.inOut' }, 1.6)
  t.to(rig, { bank: 0, shipX: 0, duration: 1.2, ease: 'sine.inOut' }, 2.6)
  t.to(rig, { throttle: 0.9, duration: 1.0, ease: 'power2.out' }, 1.3)
  t.to(rig, { pitch: 0.12, duration: 0.7, ease: 'sine.inOut' }, 2.0) // nose up, jets braking
  t.to(rig, { throttle: 1.35, puff: 0.35, duration: 0.5, ease: 'sine.inOut' }, 2.4)
  t.to(rig, { vtol: 0.9, duration: 0.8, ease: 'sine.inOut' }, 2.5) // the belly jets take the weight over the pad
  t.to(rig, { pitch: 0, puff: 0, duration: 0.9, ease: 'sine.inOut' }, 2.9)

  // down: the legs take the weight, give a little, and come back to rest (3.4 – 4.5)
  t.to(rig, { lift: -0.16, duration: 0.65, ease: 'power1.in' }, 3.4)
  t.to(rig, { lift: 0.05, duration: 0.22, ease: 'sine.inOut' }, 4.05)
  t.to(rig, { lift: 0, duration: 0.24, ease: 'sine.inOut' }, 4.27)
  t.to(rig, { throttle: 0.15, duration: 0.9, ease: 'power2.out' }, 3.0)
  t.to(rig, { vtol: 0, duration: 0.4, ease: 'sine.inOut' }, 3.95) // cut as the legs touch
  t.to(rig, { portal: 0, dim: 0, duration: 1.2, ease: 'power2.inOut' }, 3.3)
  t.to(rig, { dock: 0, fov: 40, duration: 1.7, ease: 'power2.inOut' }, 2.8)
  t.call(() => useApp.getState().set({ phase: 'hub' }), [], 4.2)
}

// The lab came up some other way (Back, a module page): nothing to play, just make sure it is at rest.
export function settleLab() {
  parkRig()
  if (useApp.getState().phase === 'return') useApp.getState().set({ phase: 'hub' })
  reveal()
}

export function play(era: EraId) {
  tl?.kill()
  resetDom()
  rig.era = ERA_ORDER.indexOf(era)
  useApp.getState().set({ era, phase: 'warp', chat: false })
  const t = (tl = gsap.timeline())
  if (import.meta.env.DEV) Object.assign(window, { __tl: t })

  if (reducedMotion()) {
    t.to(rig, { portal: 1, duration: 0.6 }, 0)
    t.to(dom.white, { autoAlpha: 1, duration: 0.5 }, 0.5)
    t.call(handoff, [era], 1.1)
    return
  }

  // Beat 1 · ignition and portal awakening (0 – 2.5)
  t.to(rig, { dim: 1, duration: 1.2, ease: 'power2.inOut' }, 0)
  t.to(rig, { shake: 0.22, duration: 1.4, ease: 'power1.in' }, 0)
  t.to(rig, { throttle: 0.45, duration: 1.0, ease: 'power2.in' }, 0.2) // the rear engines only prime while the belly jets lift
  t.to(rig, { vtol: 1, duration: 0.7, ease: 'power1.out' }, 0.25)
  t.to(rig, { lift: 1.8, duration: 2.0, ease: 'power2.out' }, 0.45)
  t.to(rig, { pitch: 0.08, duration: 1.2, ease: 'sine.inOut' }, 0.6)
  t.to(rig, { yaw: 0, duration: 1.8, ease: 'power2.inOut' }, 0.3)
  t.to(rig, { portal: 1, duration: 2.2, ease: 'power2.in' }, 0.2)
  t.to(rig, { chase: 1, fov: 46, duration: 1.5, ease: 'power2.inOut' }, 1.2)

  // Beat 2 · full burn down the centreline and through the aperture (2.5 – 4.0)
  t.to(rig, { pitch: 0, duration: 0.4, ease: 'power2.out' }, 2.5)
  t.to(rig, { vtol: 0, duration: 0.6, ease: 'sine.inOut' }, 2.5)
  t.to(rig, { throttle: 2.1, shake: 0.38, duration: 0.4, ease: 'power2.in' }, 2.5)
  t.to(rig, { lift: HOVER_TO_PORTAL, duration: 1.3, ease: 'sine.inOut' }, 2.5) // rise to the portal's centre line
  t.to(rig, { shipZ: -35, duration: 1.42, ease: 'power3.in' }, 2.55)
  t.to(rig, { fov: 62, duration: 1.42, ease: 'power2.in' }, 2.55)
  t.to(rig, { bank: 0.1, duration: 0.7, ease: 'sine.inOut', yoyo: true, repeat: 1 }, 2.6)
  // the horizon swells over the lens as a luminous wave; the lab swaps for the cosmos underneath it
  t.fromTo(dom.flash, { autoAlpha: 0, scale: 0.2 }, { autoAlpha: 1, scale: 2.6, duration: 0.42, ease: 'power2.in', immediateRender: false }, 3.56)
  t.set(rig, { warp: 1, shipZ: 0, speed: 0.15, exit: 0, camX: 2.0, camY: -0.6 }, 3.98) // under the wave: lab out, cosmos in
  t.to(dom.flash, { autoAlpha: 0, scale: 3.4, duration: 0.6, ease: 'power2.out' }, 4.0)

  // 1 · cosmic entry and glide (4.0 – 5.5): the exit portal already gleams at the vanishing point
  t.to(rig, { fov: 50, duration: 0.9, ease: 'power2.out' }, 4.0)
  t.to(rig, { throttle: 1.8, shake: 0.12, camX: 1.6, camY: -0.45, duration: 1.5, ease: 'sine.inOut' }, 4.0)

  // 2 · continuous hyper-acceleration and stretch (5.5 – 7.9); the portal swells as it rushes in
  t.to(rig, { speed: 1, duration: 2.4, ease: 'expo.in' }, 5.5)
  t.to(rig, { throttle: 2.5, fov: 98, stretch: 3.3, pinch: 0.74, jitter: 1, shake: 0.45, camX: 1.0, camY: -0.35, push: 0.15, duration: 2.4, ease: 'power2.in' }, 5.5)
  t.to(rig, { exit: 0.82, duration: 2.4, ease: 'power3.in' }, 5.5)

  // 3 · peak snap at the threshold and straight in (7.9 – 8.18): no stop, no wait
  t.set(rig, { jitter: 0 }, 7.9)
  t.to(rig, { stretch: 0.94, pinch: 1.04, duration: 0.1, ease: 'power4.out' }, 7.9)
  t.to(rig, { stretch: 1, pinch: 1, duration: 0.18, ease: 'power2.out' }, 8.0)
  t.to(rig, { fov: 62, shake: 0.1, duration: 0.28, ease: 'power3.out' }, 7.9)
  t.fromTo(rig, { ring: 0 }, { ring: 1, duration: 0.5, ease: 'power2.out', immediateRender: false }, 7.9)
  t.to(rig, { exit: 1, push: 1, duration: 0.28, ease: 'power2.in' }, 7.9) // momentum carries ship and camera into the core
  // the white is a DOM layer above every UI layer, never the canvas: tone mapping would turn a WebGL white grey
  t.to(dom.white, { autoAlpha: 1, duration: 0.28, ease: 'power3.in' }, 7.9)
  t.call(handoff, [era], 8.24)
}
