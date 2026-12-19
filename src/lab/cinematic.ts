import gsap from 'gsap'
import { ERAS, ERA_ORDER, HOME_YEAR, type EraId } from '../lib/eras'
import { sfx } from '../lib/sound'
import { useGame } from '../store/useGame'
import { reducedMotion, resetRig, rig } from './rig'

const SEEN = 'tekron-cutscene-seen'
// DOM nodes the timeline drives; the Stage component registers them.
export const dom: Record<'clock' | 'hourHand' | 'minuteHand' | 'year' | 'portal' | 'black' | 'doors' | 'left' | 'right' | 'seam' | 'spill' | 'arrival' | 'content', HTMLElement | SVGElement | null> = {
  clock: null, hourHand: null, minuteHand: null, year: null, portal: null, black: null, doors: null, left: null, right: null, seam: null, spill: null, arrival: null, content: null,
}

let tl: gsap.core.Timeline | null = null
const phase = (p: 'warp' | 'clock' | 'portal' | 'door') => () => useGame.getState().set({ phase: p })

export const hasSeen = () => localStorage.getItem(SEEN) === '1'

function resetDom() {
  gsap.set([dom.clock, dom.portal, dom.black, dom.doors, dom.arrival, dom.content, dom.seam, dom.spill], { clearProps: 'all' })
  gsap.set([dom.clock, dom.doors, dom.arrival, dom.content, dom.black], { autoAlpha: 0 })
  gsap.set(dom.portal, { scale: 0, autoAlpha: 0 })
  gsap.set([dom.hourHand, dom.minuteHand], { rotation: 0, svgOrigin: '200 200' })
  gsap.set([dom.left, dom.right], { clearProps: 'all' })
  gsap.set(dom.seam, { scaleY: 0, autoAlpha: 0 })
  gsap.set(dom.spill, { scaleX: 0, autoAlpha: 0 })
  if (dom.year) dom.year.textContent = String(HOME_YEAR)
}

export function zoom(to: 0 | 1) {
  gsap.to(rig, { zoom: to, duration: reducedMotion() ? 0.01 : 1.2, ease: 'power2.inOut', overwrite: 'auto' })
}

export function reset() {
  tl?.kill()
  tl = null
  resetDom()
  resetRig()
  useGame.getState().set({ phase: 'hub', era: null, line: null })
}

export function skip() {
  tl?.progress(1)
}

export function play(era: EraId) {
  tl?.kill()
  resetDom()
  const reduce = reducedMotion()
  const target = ERAS[era].year
  const yr = { v: HOME_YEAR }
  rig.era = ERA_ORDER.indexOf(era)
  useGame.getState().set({ era })
  sfx.humOn(0.5)
  sfx.whoosh(2.8)

  const t = (tl = gsap.timeline())
  if (import.meta.env.DEV) Object.assign(window, { __tl: t })

  const clockAt = reduce ? 0.5 : 3.0
  const spin = reduce ? 0.01 : 2.0
  const portalAt = clockAt + (reduce ? 0.9 : 2.25)

  if (!reduce) {
    // 1. ignition: engines flare, tight rumble, ship turns tail-to-camera, streaks burst backward
    t.to(rig, { glow: 4.5, burst: 1, shake: 0.7, duration: 0.7, ease: 'power2.in' }, 0)
    t.to(rig, { yaw: 0, duration: 0.8, ease: 'power3.inOut' }, 0)
    t.to(rig, { chase: 1, duration: 1.2, ease: 'power2.inOut' }, 0.1)
    // 2. tunnel: hangar rushes past, vortex takes over
    t.to(rig, { labZ: 130, duration: 1.1, ease: 'power3.in' }, 0.55)
    t.to(rig, { warp: 1, duration: 0.6, ease: 'power1.in' }, 0.7)
    t.to(rig, { speed: 1.2, duration: 1.4, ease: 'power2.in' }, 0.5)
    t.to(rig, { shake: 0.22, glow: 3, duration: 0.6 }, 0.9)
    t.to(rig, { glitch: 1, duration: 0.5 }, 1.2)
  } else {
    t.to(dom.black, { autoAlpha: 0.9, duration: 0.4 }, 0)
  }

  // 3. reverse clock
  t.call(phase('clock'), [], reduce ? 0.3 : clockAt - 0.05)
  t.fromTo(dom.clock, { autoAlpha: 0, scale: 0.82, immediateRender: false }, { autoAlpha: 1, scale: 1, duration: reduce ? 0.4 : 0.55, ease: 'power3.out' }, clockAt)
  const t0 = clockAt + 0.2
  t.to(dom.minuteHand, { rotation: -360 * 14, svgOrigin: '200 200', duration: spin, ease: 'power3.in' }, t0)
  t.to(dom.hourHand, { rotation: -360 * 1.2, svgOrigin: '200 200', duration: spin, ease: 'power3.in' }, t0)
  t.to(yr, {
    v: target, duration: spin, ease: 'power3.in',
    onUpdate: () => { if (dom.year) dom.year.textContent = String(Math.round(yr.v)).padStart(4, '0') },
  }, t0)
  if (!reduce) t.to(dom.clock, { autoAlpha: 0.55, duration: 0.05, repeat: 7, yoyo: true, ease: 'steps(1)' }, t0 + 0.3)

  // 4. white portal bursts from the clock centre, holds, then cuts to black and holds
  t.call(phase('portal'), [], portalAt)
  t.fromTo(dom.portal, { scale: 0, autoAlpha: 1, immediateRender: false }, { scale: 1, duration: reduce ? 0.3 : 0.6, ease: 'power4.in', immediateRender: false }, portalAt)
  t.set(dom.clock, { autoAlpha: 0 }, portalAt + (reduce ? 0.3 : 0.6))
  t.set(dom.black, { autoAlpha: 1 }, portalAt + (reduce ? 0.6 : 0.85))
  t.set(dom.portal, { autoAlpha: 0 }, portalAt + (reduce ? 0.6 : 0.85))

  // 5. doors open on the arrival screen
  const doorsAt = portalAt + (reduce ? 0.9 : 1.2)
  t.call(() => { phase('door')(); localStorage.setItem(SEEN, '1') }, [], doorsAt)
  t.set(dom.arrival, { autoAlpha: 1 }, doorsAt)
  t.set(dom.black, { autoAlpha: 0 }, doorsAt)
  if (reduce) {
    t.fromTo(dom.content, { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.5 }, doorsAt)
  } else {
    t.set(dom.doors, { autoAlpha: 1 }, doorsAt)
    t.fromTo(dom.seam, { scaleY: 0, autoAlpha: 1 }, { scaleY: 1, duration: 0.45, ease: 'power3.out' }, doorsAt + 0.1)
    t.to(dom.left, { xPercent: -101, rotationY: 28, duration: 1.7, ease: 'power3.inOut' }, doorsAt + 0.7)
    t.to(dom.right, { xPercent: 101, rotationY: -28, duration: 1.7, ease: 'power3.inOut' }, doorsAt + 0.7)
    t.to(dom.seam, { autoAlpha: 0, duration: 0.5, ease: 'power2.out' }, doorsAt + 0.8)
    t.fromTo(dom.spill, { scaleX: 0, autoAlpha: 0 }, { scaleX: 1, autoAlpha: 1, duration: 1.6, ease: 'power2.out' }, doorsAt + 0.7)
    t.set(dom.doors, { autoAlpha: 0 }, doorsAt + 2.45)
    t.fromTo(dom.content, { autoAlpha: 0, y: 14 }, { autoAlpha: 1, y: 0, duration: 0.8, ease: 'power2.out' }, doorsAt + 1.6)
  }
  t.set(dom.content, { autoAlpha: 1 })
}
