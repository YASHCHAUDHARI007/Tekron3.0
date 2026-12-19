import { input } from './input'
import { clamp, damp } from './loop'

export type Facing = 'down' | 'up' | 'left' | 'right'
export type Rect = { x: number; y: number; w: number; h: number }

/** Walkable area: the map rectangle minus solid rects (buildings, fountains, stalls). */
export type Area = { w: number; h: number; solids: Rect[]; margin?: number }

export type Body = {
  x: number // feet position, world units
  y: number
  vx: number
  vy: number
  facing: Facing
  moving: number // 0..1 eased speed factor, drives walk/ride animation
}

// the body's collision footprint around its feet
const FOOT_W = 34
const FOOT_H = 16

export const createBody = (x: number, y: number, facing: Facing = 'down'): Body => ({ x, y, vx: 0, vy: 0, facing, moving: 0 })

const hits = (x: number, y: number, r: Rect) =>
  x + FOOT_W / 2 > r.x && x - FOOT_W / 2 < r.x + r.w && y > r.y && y - FOOT_H < r.y + r.h

const blocked = (x: number, y: number, area: Area) => area.solids.some((r) => hits(x, y, r))

/**
 * Steer a body from keyboard/joystick, falling back to the click-to-walk target.
 * Axis-separated collision so the player slides along walls instead of sticking.
 */
export function stepBody(b: Body, dt: number, area: Area, speed: number) {
  const a = input.axis()
  let dx = a.x
  let dy = a.y
  if (dx || dy) input.target = null
  else if (input.target) {
    const tx = input.target.x - b.x
    const ty = input.target.y - b.y
    const d = Math.hypot(tx, ty)
    if (d < 6) input.target = null
    else {
      dx = tx / d
      dy = ty / d
    }
  }
  b.vx = damp(b.vx, dx * speed, 14, dt)
  b.vy = damp(b.vy, dy * speed, 14, dt)

  const m = area.margin ?? 24
  const nx = clamp(b.x + b.vx * dt, m, area.w - m)
  if (!blocked(nx, b.y, area)) b.x = nx
  else b.vx = 0
  const ny = clamp(b.y + b.vy * dt, m + FOOT_H, area.h - m)
  if (!blocked(b.x, ny, area)) b.y = ny
  else b.vy = 0
  // a click target inside a solid can never be reached: drop it once we're stuck
  if (input.target && !b.vx && !b.vy && (dx || dy)) input.target = null

  const sp = Math.hypot(b.vx, b.vy)
  if (sp > 12) b.facing = Math.abs(b.vx) > Math.abs(b.vy) ? (b.vx > 0 ? 'right' : 'left') : b.vy > 0 ? 'down' : 'up'
  b.moving = damp(b.moving, Math.min(1, sp / speed), 10, dt)
}

/** True when the body's feet are within `r` world units of (x, y). */
export const near = (b: Body, x: number, y: number, r: number) => Math.hypot(b.x - x, b.y - y) < r
