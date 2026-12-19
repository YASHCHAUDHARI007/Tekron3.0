import { input } from './input'
import { clamp, damp } from './loop'

export type Bounds = { minX: number; maxX: number; top: number; bottom: number }

export type Body = {
  x: number
  y: number
  vx: number
  vy: number
  facing: 1 | -1
  moving: number // 0..1 eased speed factor, drives walk/ride animation
}

export const createBody = (x: number, y: number): Body => ({ x, y, vx: 0, vy: 0, facing: 1, moving: 0 })

/**
 * Steer a body from keyboard/joystick, falling back to the click-to-walk target.
 * Vertical speed is lower than horizontal: the ground band is a shallow depth lane.
 */
export function stepBody(b: Body, dt: number, bounds: Bounds, speed: number) {
  const a = input.axis()
  let dx = a.x
  let dy = a.y
  if (dx || dy) input.target = null
  else if (input.target) {
    const tx = input.target.x - b.x
    const ty = input.target.y - b.y
    const d = Math.hypot(tx, ty * 1.6)
    if (d < 8) input.target = null
    else {
      dx = tx / d
      dy = (ty * 1.6) / d
    }
  }
  b.vx = damp(b.vx, dx * speed, 10, dt)
  b.vy = damp(b.vy, dy * speed * 0.6, 10, dt)
  b.x = clamp(b.x + b.vx * dt, bounds.minX, bounds.maxX)
  b.y = clamp(b.y + b.vy * dt, bounds.top, bounds.bottom)
  if (Math.abs(b.vx) > 8) b.facing = b.vx > 0 ? 1 : -1
  b.moving = damp(b.moving, Math.min(1, Math.hypot(b.vx, b.vy) / speed), 8, dt)
}

/** Depth scale for a y inside the ground band: further back (smaller y) reads smaller. */
export const depthScale = (y: number, bounds: Bounds, near = 1, far = 0.82) =>
  far + ((y - bounds.top) / Math.max(1, bounds.bottom - bounds.top)) * (near - far)
