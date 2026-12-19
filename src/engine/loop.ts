import { useEffect, useLayoutEffect, useRef } from 'react'

// One shared rAF loop for the whole app. Subscribers mutate DOM/canvas directly; never set React state per frame.
export type Tick = (dt: number, t: number) => void

const subs = new Set<Tick>()
let raf = 0
let last = 0
let elapsed = 0

function frame(now: number) {
  // clamp so a hidden tab or a long task doesn't teleport everything on resume
  const dt = Math.min((now - last) / 1000, 1 / 20)
  last = now
  elapsed += dt
  for (const fn of subs) fn(dt, elapsed)
  raf = subs.size ? requestAnimationFrame(frame) : 0
}

export function subscribe(fn: Tick) {
  subs.add(fn)
  if (!raf) {
    last = performance.now()
    raf = requestAnimationFrame(frame)
  }
  return () => {
    subs.delete(fn)
  }
}

/** Run `fn` every frame while the component is mounted; always calls the latest closure. */
export function useTick(fn: Tick) {
  const ref = useRef(fn)
  useLayoutEffect(() => {
    ref.current = fn
  })
  useEffect(() => subscribe((dt, t) => ref.current(dt, t)), [])
}

/** Frame-rate independent exponential approach (same shape as THREE.MathUtils.damp). */
export const damp = (from: number, to: number, lambda: number, dt: number) =>
  from + (to - from) * (1 - Math.exp(-lambda * dt))

export const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))
