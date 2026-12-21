import gsap from 'gsap'
import { ERA_ORDER, type EraId } from '../lib/eras'
import { sfx } from '../lib/sound'
import { useApp } from '../store/useApp'
import { HOVER, reducedMotion, resetRig, rig } from './rig'

// portal centre is y = 6 (PORTAL_POS in Portal.tsx; not imported, that would pull the 3D chunk into the main bundle)
const HOVER_TO_PORTAL = 6 - HOVER - 0.9 // the hull's centre sits ~0.9 above its base

// DOM overlays the timeline drives; Arrival registers them.
export const dom: Record<'white' | 'flash' | 'arrival' | 'content', HTMLElement | null> = {
  white: null, flash: null, arrival: null, content: null,
}

let tl: gsap.core.Timeline | null = null

function resetDom() {
  gsap.set([dom.white, dom.flash, dom.arrival, dom.content], { clearProps: 'all' })
  gsap.set([dom.white, dom.flash, dom.arrival, dom.content], { autoAlpha: 0 })
}

export function zoom(to: 0 | 1) {
  gsap.to(rig, { zoom: to, fov: to ? 44 : 40, duration: reducedMotion() ? 0.01 : 1.4, ease: 'power3.inOut', overwrite: 'auto' })
}

export function reset() {
  tl?.kill()
  tl = null
  gsap.killTweensOf(rig)
  sfx.humOff()
  sfx.stopAll()
  resetDom()
  resetRig()
  useApp.getState().set({ phase: 'hub', era: null })
}

export function skip() {
  tl?.progress(1)
  sfx.stopAll() // jumping the playhead fires every cue at once
}

function arrive(t: gsap.core.Timeline, at: number) {
  t.call(() => useApp.getState().set({ phase: 'arrival' }), [], at)
  t.set(dom.arrival, { autoAlpha: 1 }, at)
  t.to(dom.white, { autoAlpha: 0, duration: 0.48, ease: 'power2.out' }, at)
  t.fromTo(dom.content, { autoAlpha: 0, y: 12 }, { autoAlpha: 1, y: 0, duration: 0.8, ease: 'power2.out', immediateRender: false }, at + 0.15)
}

export function play(era: EraId) {
  tl?.kill()
  resetDom()
  rig.era = ERA_ORDER.indexOf(era)
  useApp.getState().set({ era, phase: 'warp', chat: false })
  sfx.humOn(0.5)
  const t = (tl = gsap.timeline())
  if (import.meta.env.DEV) Object.assign(window, { __tl: t })

  if (reducedMotion()) {
    t.to(rig, { portal: 1, duration: 0.6 }, 0)
    t.to(dom.white, { autoAlpha: 1, duration: 0.5 }, 0.5)
    arrive(t, 1.1)
    return
  }
  sfx.whoosh(2.6)

  // Beat 1 · ignition and portal awakening (0 – 2.5)
  t.to(rig, { dim: 1, duration: 1.2, ease: 'power2.inOut' }, 0)
  t.to(rig, { shake: 0.22, duration: 1.4, ease: 'power1.in' }, 0)
  t.to(rig, { throttle: 1.05, duration: 1.0, ease: 'power2.in' }, 0.2)
  t.to(rig, { lift: 1.8, duration: 2.0, ease: 'power2.out' }, 0.45)
  t.to(rig, { pitch: 0.08, duration: 1.2, ease: 'sine.inOut' }, 0.6)
  t.to(rig, { yaw: 0, duration: 1.8, ease: 'power2.inOut' }, 0.3)
  t.to(rig, { portal: 1, duration: 2.2, ease: 'power2.in' }, 0.2)
  t.to(rig, { chase: 1, fov: 46, duration: 1.5, ease: 'power2.inOut' }, 1.2)

  // Beat 2 · full burn down the centreline and through the aperture (2.5 – 4.0)
  t.to(rig, { pitch: 0, duration: 0.4, ease: 'power2.out' }, 2.5)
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
  t.call(() => sfx.glide(1.6), [], 4.0)
  t.to(rig, { fov: 50, duration: 0.9, ease: 'power2.out' }, 4.0)
  t.to(rig, { throttle: 1.8, shake: 0.12, camX: 1.6, camY: -0.45, duration: 1.5, ease: 'sine.inOut' }, 4.0)

  // 2 · continuous hyper-acceleration and stretch (5.5 – 7.9); the portal swells as it rushes in
  t.call(() => sfx.surge(2.4), [], 5.5)
  t.to(rig, { speed: 1, duration: 2.4, ease: 'expo.in' }, 5.5)
  t.to(rig, { throttle: 2.5, fov: 98, stretch: 3.3, pinch: 0.74, jitter: 1, shake: 0.45, camX: 1.0, camY: -0.35, push: 0.15, duration: 2.4, ease: 'power2.in' }, 5.5)
  t.to(rig, { exit: 0.82, duration: 2.4, ease: 'power3.in' }, 5.5)
  t.call(() => sfx.chord(0.9), [], 7.3)

  // 3 · peak snap at the threshold and straight in (7.9 – 8.18): no stop, no wait
  t.call(() => sfx.impact(), [], 7.9)
  t.set(rig, { jitter: 0 }, 7.9)
  t.to(rig, { stretch: 0.94, pinch: 1.04, duration: 0.1, ease: 'power4.out' }, 7.9)
  t.to(rig, { stretch: 1, pinch: 1, duration: 0.18, ease: 'power2.out' }, 8.0)
  t.to(rig, { fov: 62, shake: 0.1, duration: 0.28, ease: 'power3.out' }, 7.9)
  t.fromTo(rig, { ring: 0 }, { ring: 1, duration: 0.5, ease: 'power2.out', immediateRender: false }, 7.9)
  t.to(rig, { exit: 1, push: 1, duration: 0.28, ease: 'power2.in' }, 7.9) // momentum carries ship and camera into the core
  // the white is a DOM layer above every UI layer, never the canvas: tone mapping would turn a WebGL white grey
  t.to(dom.white, { autoAlpha: 1, duration: 0.28, ease: 'power3.in' }, 7.9)
  arrive(t, 8.36) // 0.18 s of solid white while the arrival screen swaps in underneath
}
