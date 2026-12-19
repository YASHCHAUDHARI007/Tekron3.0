import gsap from 'gsap'
import { clamp, damp } from './loop'

// World units: every diorama is authored DESIGN_H tall; the viewport scales to fit that height.
export const DESIGN_H = 1000

// Nominal view width at 16:9 used to size parallax layers; wider screens see a little more.
export const NOMINAL_VIEW_W = Math.round((DESIGN_H * 16) / 9)

/** Width a layer at `depth` must be authored at so it spans the world when the camera pans. */
export const layerWidth = (worldW: number, depth: number) =>
  Math.round(NOMINAL_VIEW_W * 1.4 + (worldW - NOMINAL_VIEW_W) * depth)

export type Camera = {
  x: number // left edge of the view, world units
  y: number // vertical offset, world units (0 = authored framing)
  scale: number // px per world unit
  viewW: number // view width in world units
  shakeX: number
  shakeY: number
  following: boolean
}

export const createCamera = (): Camera => ({ x: 0, y: 0, scale: 1, viewW: 1, shakeX: 0, shakeY: 0, following: true })

export function resizeCamera(cam: Camera, pxW: number, pxH: number) {
  cam.scale = pxH / DESIGN_H
  cam.viewW = pxW / cam.scale
}

/** Ease the camera so `focusX` sits at `lead` of the view width, clamped to the world. */
export function follow(cam: Camera, focusX: number, focusY: number, worldW: number, dt: number, lead = 0.45) {
  if (!cam.following) return
  const tx = clamp(focusX - cam.viewW * lead, 0, Math.max(0, worldW - cam.viewW))
  cam.x = damp(cam.x, tx, 4, dt)
  cam.y = damp(cam.y, focusY, 3, dt)
}

/** Cinematic move (Automatic mode); following resumes when it lands. */
export function swoop(cam: Camera, toX: number, worldW: number, duration = 1.6) {
  cam.following = false
  return gsap.to(cam, {
    x: clamp(toX - cam.viewW * 0.45, 0, Math.max(0, worldW - cam.viewW)),
    duration,
    ease: 'power3.inOut',
    onComplete: () => {
      cam.following = true
    },
  })
}

export function shake(cam: Camera, strength = 12, duration = 0.5) {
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
