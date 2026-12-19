// Pooled Canvas 2D particle system. Struct-of-arrays, zero allocation per frame.
// Particles live in world units; draw() receives the world→screen transform already set on ctx.

const CAP = 1600

type Kind = 'sprite' | 'ring'
type Spawn = {
  vx: number
  vy: number
  life: number
  size: number
  grow: number // size change per second
  drag: number // velocity damping per second
  grav: number // +down, world units/s²
  wobble: number // sideways sway amplitude
  alpha: number
}

export type Preset = {
  colors: string[]
  additive?: boolean
  kind?: Kind
  spawn: (r: () => number) => Spawn
}

const rnd = Math.random
const between = (a: number, b: number) => a + rnd() * (b - a)

export const PRESETS = {
  sandstorm: {
    colors: ['#e8b45f', '#f3cd82', '#c98a3c', '#ffe2a8'],
    spawn: () => {
      const dir = rnd() < 0.5 ? -1 : 1
      return { vx: dir * between(250, 900), vy: between(-260, -20), life: between(1.2, 2.6), size: between(4, 14), grow: 6, drag: 0.9, grav: 60, wobble: 90, alpha: between(0.5, 0.9) }
    },
  },
  dustCloud: {
    colors: ['#d9a35a', '#c48b47', '#e9c28a'],
    spawn: () => {
      const dir = rnd() < 0.5 ? -1 : 1
      return { vx: dir * between(120, 420), vy: between(-90, -10), life: between(1.8, 3.2), size: between(60, 140), grow: 90, drag: 1.2, grav: 0, wobble: 20, alpha: between(0.18, 0.35) }
    },
  },
  steam: {
    colors: ['#f4ece0', '#e2d6c4', '#fff8ee'],
    spawn: () => ({ vx: between(-140, 140), vy: between(-260, -90), life: between(1.6, 3), size: between(40, 90), grow: 70, drag: 0.8, grav: -20, wobble: 30, alpha: between(0.2, 0.4) }),
  },
  sepiaMotes: {
    colors: ['#f0c98a', '#d9a866', '#fff0cf'],
    additive: true,
    spawn: () => ({ vx: between(-15, 15), vy: between(-30, -6), life: between(3, 6), size: between(2, 5), grow: 0, drag: 0, grav: 0, wobble: 14, alpha: between(0.4, 0.8) }),
  },
  sparkle: {
    colors: ['#ffe9a8', '#ffffff', '#8ff6ff', '#ffc94a'],
    additive: true,
    spawn: () => {
      const a = rnd() * Math.PI * 2
      const v = between(60, 260)
      return { vx: Math.cos(a) * v, vy: Math.sin(a) * v - 60, life: between(0.5, 1.1), size: between(6, 16), grow: -8, drag: 2.5, grav: 80, wobble: 0, alpha: 1 }
    },
  },
  genieSmoke: {
    colors: ['#3fe0d0', '#7af7e6', '#ffd36b', '#b48cff'],
    additive: true,
    spawn: () => ({ vx: between(-60, 60), vy: between(-220, -80), life: between(1.2, 2.2), size: between(20, 50), grow: 40, drag: 1, grav: -30, wobble: 60, alpha: between(0.3, 0.6) }),
  },
  fireflies: {
    colors: ['#ffe59a', '#fff4c2', '#9bffd8'],
    additive: true,
    spawn: () => ({ vx: between(-14, 14), vy: between(-16, 6), life: between(4, 7), size: between(3, 6), grow: 0, drag: 0, grav: 0, wobble: 28, alpha: between(0.55, 0.95) }),
  },
  driftSand: {
    colors: ['#e8b45f', '#f3cd82', '#d6a05a'],
    spawn: () => ({ vx: between(60, 150), vy: between(-14, 12), life: between(3, 5), size: between(2, 4.5), grow: 0, drag: 0.1, grav: 0, wobble: 22, alpha: between(0.25, 0.5) }),
  },
  carpetDust: {
    colors: ['#ffd36b', '#7af7e6', '#ffe9a8', '#b48cff'],
    additive: true,
    spawn: () => ({ vx: between(-26, 26), vy: between(8, 36), life: between(0.5, 0.95), size: between(5, 11), grow: -7, drag: 2.2, grav: 0, wobble: 12, alpha: between(0.6, 0.95) }),
  },
  neonTrail: {
    colors: ['#ff3d9a', '#5ce1ff'],
    additive: true,
    spawn: () => ({ vx: between(-20, 20), vy: between(-10, 10), life: between(0.35, 0.6), size: between(10, 18), grow: -14, drag: 3, grav: 0, wobble: 0, alpha: 0.85 }),
  },
  shockwave: {
    colors: ['#5ce1ff', '#ff3d9a'],
    additive: true,
    kind: 'ring',
    spawn: () => ({ vx: 0, vy: 0, life: 1.1, size: 20, grow: 900, drag: 0, grav: 0, wobble: 0, alpha: 0.9 }),
  },
} satisfies Record<string, Preset>

export type PresetName = keyof typeof PRESETS

// soft round sprite per colour (6-digit hex only: alpha is appended), rendered once
const sprites = new Map<string, HTMLCanvasElement>()
function sprite(color: string) {
  let c = sprites.get(color)
  if (!c) {
    c = document.createElement('canvas')
    c.width = c.height = 64
    const g = c.getContext('2d')!
    const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32)
    grad.addColorStop(0, color)
    grad.addColorStop(0.4, color + 'aa')
    grad.addColorStop(1, color + '00')
    g.fillStyle = grad
    g.fillRect(0, 0, 64, 64)
    sprites.set(color, c)
  }
  return c
}

export class Particles {
  private n = 0
  private x = new Float32Array(CAP)
  private y = new Float32Array(CAP)
  private vx = new Float32Array(CAP)
  private vy = new Float32Array(CAP)
  private life = new Float32Array(CAP)
  private max = new Float32Array(CAP)
  private size = new Float32Array(CAP)
  private grow = new Float32Array(CAP)
  private drag = new Float32Array(CAP)
  private grav = new Float32Array(CAP)
  private wob = new Float32Array(CAP)
  private phase = new Float32Array(CAP)
  private alpha = new Float32Array(CAP)
  private preset: Preset[] = new Array(CAP)
  private color: string[] = new Array(CAP)
  private t = 0

  get count() {
    return this.n
  }

  /** Emit `count` particles around (x, y) spread over a `w`×`h` box. */
  emit(name: PresetName, x: number, y: number, count: number, w = 0, h = 0) {
    const p: Preset = PRESETS[name]
    for (let k = 0; k < count && this.n < CAP; k++) {
      const i = this.n++
      const s = p.spawn(rnd)
      this.x[i] = x + (rnd() - 0.5) * w
      this.y[i] = y + (rnd() - 0.5) * h
      this.vx[i] = s.vx
      this.vy[i] = s.vy
      this.life[i] = this.max[i] = s.life
      this.size[i] = s.size
      this.grow[i] = s.grow
      this.drag[i] = s.drag
      this.grav[i] = s.grav
      this.wob[i] = s.wobble
      this.phase[i] = rnd() * 6.28
      this.alpha[i] = s.alpha
      this.preset[i] = p
      this.color[i] = p.colors[(rnd() * p.colors.length) | 0]
    }
  }

  update(dt: number) {
    this.t += dt
    let i = 0
    while (i < this.n) {
      this.life[i] -= dt
      if (this.life[i] <= 0) {
        this.swapRemove(i)
        continue
      }
      const d = Math.exp(-this.drag[i] * dt)
      this.vx[i] *= d
      this.vy[i] = this.vy[i] * d + this.grav[i] * dt
      this.x[i] += (this.vx[i] + Math.sin(this.t * 2 + this.phase[i]) * this.wob[i]) * dt
      this.y[i] += this.vy[i] * dt
      this.size[i] = Math.max(0.5, this.size[i] + this.grow[i] * dt)
      i++
    }
  }

  draw(ctx: CanvasRenderingContext2D) {
    for (let pass = 0; pass < 2; pass++) {
      ctx.globalCompositeOperation = pass ? 'lighter' : 'source-over'
      for (let i = 0; i < this.n; i++) {
        const p = this.preset[i]
        if (!!p.additive !== !!pass) continue
        const k = this.life[i] / this.max[i] // 1 → 0
        ctx.globalAlpha = this.alpha[i] * Math.min(1, k * 2.5) * Math.min(1, (1 - k) * 8)
        const s = this.size[i]
        if (p.kind === 'ring') {
          ctx.strokeStyle = this.color[i]
          ctx.lineWidth = 6 * k + 1
          ctx.beginPath()
          ctx.ellipse(this.x[i], this.y[i], s, s * 0.28, 0, 0, Math.PI * 2)
          ctx.stroke()
        } else {
          ctx.drawImage(sprite(this.color[i]), this.x[i] - s, this.y[i] - s, s * 2, s * 2)
        }
      }
    }
    ctx.globalAlpha = 1
    ctx.globalCompositeOperation = 'source-over'
  }

  clear() {
    this.n = 0
  }

  private swapRemove(i: number) {
    const j = --this.n
    if (i === j) return
    this.x[i] = this.x[j]
    this.y[i] = this.y[j]
    this.vx[i] = this.vx[j]
    this.vy[i] = this.vy[j]
    this.life[i] = this.life[j]
    this.max[i] = this.max[j]
    this.size[i] = this.size[j]
    this.grow[i] = this.grow[j]
    this.drag[i] = this.drag[j]
    this.grav[i] = this.grav[j]
    this.wob[i] = this.wob[j]
    this.phase[i] = this.phase[j]
    this.alpha[i] = this.alpha[j]
    this.preset[i] = this.preset[j]
    this.color[i] = this.color[j]
  }
}
