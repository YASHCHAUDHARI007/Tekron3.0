import gsap from 'gsap'
import { clamp, damp } from './loop'

// Top-down RPG overworld camera. World units: the view is DESIGN_H tall on landscape screens;
// narrow (portrait) screens keep at least MIN_VIEW_W visible so the player isn't cramped.
export const DESIGN_H = 900
export const MIN_VIEW_W = 640

export type Camera = {
  x: number // view top-left, world units
  y: number
  scale: number // px per world unit
  viewW: number
  viewH: number
  shakeX: number
  shakeY: number
  following: boolean
}

export const createCamera = (): Camera => ({ x: 0, y: 0, scale: 1, viewW: 1, viewH: 1, shakeX: 0, shakeY: 0, following: true })

export function resizeCamera(cam: Camera, pxW: number, pxH: number) {
  cam.scale = Math.min(pxH / DESIGN_H, pxW / MIN_VIEW_W)
  cam.viewW = pxW / cam.scale
  cam.viewH = pxH / cam.scale
}

const target = (cam: Camera, fx: number, fy: number, worldW: number, worldH: number) => ({
  // maps smaller than the view are centred instead of clamped
  x: worldW <= cam.viewW ? (worldW - cam.viewW) / 2 : clamp(fx - cam.viewW / 2, 0, worldW - cam.viewW),
  y: worldH <= cam.viewH ? (worldH - cam.viewH) / 2 : clamp(fy - cam.viewH * 0.55, 0, worldH - cam.viewH),
})

/** Ease the camera to keep (fx, fy) centred, clamped to the map. */
export function follow(cam: Camera, fx: number, fy: number, worldW: number, worldH: number, dt: number) {
  if (!cam.following) return
  const t = target(cam, fx, fy, worldW, worldH)
  cam.x = damp(cam.x, t.x, 5, dt)
  cam.y = damp(cam.y, t.y, 5, dt)
}

/** Jump the camera straight to (fx, fy), e.g. on scene entry. */
export function snap(cam: Camera, fx: number, fy: number, worldW: number, worldH: number) {
  Object.assign(cam, target(cam, fx, fy, worldW, worldH))
}

/** Cinematic move (Automatic mode); following resumes when it lands. */
export function swoop(cam: Camera, fx: number, fy: number, worldW: number, worldH: number, duration = 1.6) {
  cam.following = false
  return gsap.to(cam, {
    ...target(cam, fx, fy, worldW, worldH),
    duration,
    ease: 'power3.inOut',
    onComplete: () => {
      cam.following = true
    },
  })
}

export function shake(cam: Camera, strength = 12, duration = 0.5) {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return
  const o = { k: 1 }
  return gsap.to(o, {
    k: 0,
    duration,
    ease: 'power2.out',
    onUpdate: () => {
      cam.shakeX = (Math.random() * 2 - 1) * strength * o.k
      cam.shakeY = (Math.random() * 2 - 1) * strength * o.k
    },
    onComplete: () => {
      cam.shakeX = cam.shakeY = 0
    },
  })
}
