// Animated tab icon. Chrome freezes CSS animation inside an SVG favicon, so the emblem is painted to a canvas and
// the one icon link's href is swapped: every display frame in the active tab (lower rates read as steps at tab size), 4 fps in the background, once a minute with
// reduced motion. Pure module, no React: the app pushes state in through setFaviconState.
import type { LiveryId } from '../config/shipLiveries'

const S = 64
const C = S / 2
const TAU = Math.PI * 2
// Tekron triangle, ~61% of the icon tall, its centroid on the clock pivot
const HUB = { x: C, y: 33 }
const TRI: [number, number][] = [[C, 7], [C + 22.5, 46], [C - 22.5, 46]]
const TRI_LEN = 45 * 3
const AURA: Record<LiveryId, string> = { black: '#cbd5e1', red: '#ff3b3b', blue: '#3b82f6', yellow: '#fbbf24', green: '#10b981' }

type State = { hull: LiveryId; loading: boolean; warp: boolean; speaking: boolean }
const state: State = { hull: 'black', loading: false, warp: false, speaking: false }
let flashAt = -1e9 // exit-portal flash start, ms
let repaint: () => void = () => {}

export function setFaviconState(next: Partial<State>) {
  if (state.warp && next.warp === false) flashAt = performance.now()
  Object.assign(state, next)
  repaint()
}

const rgba = (hex: string, a: number) => `rgba(${parseInt(hex.slice(1, 3), 16)},${parseInt(hex.slice(3, 5), 16)},${parseInt(hex.slice(5, 7), 16)},${a})`
// a = clockwise angle from 12 o'clock
const at = (r: number, a: number): [number, number] => [C + Math.sin(a) * r, C - Math.cos(a) * r]

// Tapered arc ending at head angle `head`, `span` radians long, drawn as short segments fading to the tail.
function comet(ctx: CanvasRenderingContext2D, r: number, head: number, span: number, dir: 1 | -1, width: number, alpha: number, tint: string, glow: string, spark: boolean) {
  const N = 22
  const [ar, ag, ab] = [1, 3, 5].map((i) => parseInt(tint.slice(i, i + 2), 16))
  ctx.lineCap = 'butt' // round caps overlap between segments and bead the tail
  for (let i = 0; i < N; i++) {
    const f0 = i / N, f1 = (i + 1) / N // 0 = tail, 1 = head
    const a0 = head - dir * span * (1 - f0), a1 = head - dir * span * (1 - f1)
    const w = f1 ** 2.2 // hull-tinted tail -> white head
    ctx.strokeStyle = `rgba(${Math.round(ar + (255 - ar) * w)},${Math.round(ag + (255 - ag) * w)},${Math.round(ab + (255 - ab) * w)},${alpha * f1 ** 1.3})`
    ctx.lineWidth = width * (0.35 + 0.65 * f1)
    ctx.shadowColor = glow
    ctx.shadowBlur = 6 * f1
    ctx.beginPath()
    ctx.arc(C, C, r, a0 - Math.PI / 2, a1 - Math.PI / 2, dir < 0)
    ctx.stroke()
  }
  if (spark) {
    const [x, y] = at(r, head)
    ctx.shadowColor = glow; ctx.shadowBlur = 8
    ctx.fillStyle = rgba('#ffffff', alpha)
    ctx.beginPath(); ctx.arc(x, y, width * 0.75, 0, TAU); ctx.fill()
  }
  ctx.shadowBlur = 0
}

function triangle(ctx: CanvasRenderingContext2D) {
  ctx.beginPath(); ctx.moveTo(...TRI[0]); ctx.lineTo(...TRI[1]); ctx.lineTo(...TRI[2]); ctx.closePath()
}

function hands(ctx: CanvasRenderingContext2D) {
  const d = new Date()
  const m = d.getMinutes() + d.getSeconds() / 60, h = (d.getHours() % 12) + m / 60
  const hand = (a: number, len: number, w: number) => {
    ctx.lineWidth = w
    ctx.beginPath(); ctx.moveTo(HUB.x, HUB.y); ctx.lineTo(HUB.x + Math.sin(a) * len, HUB.y - Math.cos(a) * len); ctx.stroke()
  }
  ctx.strokeStyle = '#fff'; ctx.lineCap = 'round'
  hand((m / 60) * TAU, 9, 2.4)
  hand((h / 12) * TAU, 6.2, 3.2)
}

type Clock = { t: number; outer: number; inner: number; warp: number }

function draw(ctx: CanvasRenderingContext2D, k: Clock, still: boolean) {
  const { t } = k
  const aura = AURA[state.hull]
  ctx.clearRect(0, 0, S, S)
  ctx.globalAlpha = 1
  ctx.fillStyle = '#000'
  ctx.beginPath(); ctx.arc(C, C, 31.5, 0, TAU); ctx.fill()

  // backlight behind the triangle: breathes, pulses while Chitrangda speaks, surges in warp
  let halo = 0.3 + 0.08 * Math.sin(t * 1.9)
  if (state.speaking) halo += 0.22 * Math.max(0, Math.sin(t * TAU * 2.4))
  halo += 0.45 * k.warp
  if (still) halo = 0.3
  const g = ctx.createRadialGradient(HUB.x, HUB.y, 0, HUB.x, HUB.y, 24)
  g.addColorStop(0, rgba(aura, Math.min(1, halo)))
  g.addColorStop(1, rgba(aura, 0))
  ctx.fillStyle = g
  ctx.beginPath(); ctx.arc(C, C, 30, 0, TAU); ctx.fill()

  // rim: comet clockwise on the outer track, fainter silver arc against it inside
  if (still) {
    ctx.strokeStyle = rgba('#ffffff', 0.55); ctx.lineWidth = 2
    ctx.beginPath(); ctx.arc(C, C, 29.5, 0, TAU); ctx.stroke()
  } else {
    comet(ctx, 24, k.inner, (70 * Math.PI) / 180, -1, 2, 0.55 + 0.4 * k.warp, '#cbd5e1', rgba(aura, 0.6), false)
    comet(ctx, 29.5, k.outer, (135 * Math.PI) / 180, 1, 4.4, 1, aura, aura, true)
    if (k.warp > 0.01) comet(ctx, 29.5, k.outer + Math.PI, (135 * Math.PI) / 180, 1, 4.4, k.warp, '#ffffff', '#ffffff', true)
  }

  // four cardinal notches, lit as a comet head passes
  ctx.lineCap = 'butt'; ctx.lineWidth = 3
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2
    let lit = 0
    if (!still) {
      const heads = k.warp > 0.01 ? [k.outer, k.outer + Math.PI] : [k.outer]
      for (const h of heads) {
        const past = (((h - a) % TAU) + TAU) % TAU // how far the head has run beyond this notch
        lit = Math.max(lit, Math.exp(-past * 3))
      }
    }
    ctx.strokeStyle = rgba('#ffffff', still ? 0.9 : 0.28 + 0.72 * lit)
    const [x0, y0] = at(28, a), [x1, y1] = at(31, a)
    ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke()
  }

  // triangle: traced like the preloader while loading, otherwise solid white with a chrome glint sweeping across
  let triAlpha = 1, trace = 1, bright = 0
  if (state.loading && !still) {
    const p = (t % 1.5) / 1.5
    trace = Math.min(1, p / 0.45)
    bright = p > 0.45 && p < 0.6 ? Math.sin(((p - 0.45) / 0.15) * Math.PI) : 0
    triAlpha = p < 0.6 ? 1 : 1 - (p - 0.6) / 0.4
  }
  ctx.globalAlpha = triAlpha
  ctx.lineJoin = 'round'; ctx.lineCap = 'round'; ctx.lineWidth = 4.8
  ctx.strokeStyle = '#fff'
  ctx.shadowColor = '#fff'; ctx.shadowBlur = 10 * bright
  if (trace < 1) ctx.setLineDash([TRI_LEN * trace, TRI_LEN])
  triangle(ctx); ctx.stroke()
  ctx.setLineDash([]); ctx.shadowBlur = 0

  const sweep = (t % 3.2) / 3.2 / 0.5 // glint crosses in the first half of each 3.2 s
  if (!still && !state.loading && sweep < 1) {
    const p = -0.25 + sweep * 1.5
    const gl = ctx.createLinearGradient(6, 6, 58, 58)
    for (const [o, a] of [[p - 0.14, 0], [p, 1], [p + 0.14, 0]] as const) gl.addColorStop(Math.min(1, Math.max(0, o)), rgba('#ffffff', a))
    ctx.strokeStyle = gl; ctx.lineWidth = 6.4
    ctx.shadowColor = '#fff'; ctx.shadowBlur = 7
    ctx.globalCompositeOperation = 'lighter'
    triangle(ctx); ctx.stroke()
    ctx.globalCompositeOperation = 'source-over'; ctx.shadowBlur = 0
  }

  if (!state.loading || trace === 1) hands(ctx)
  // pivot
  ctx.fillStyle = '#fff'
  ctx.shadowColor = state.speaking || k.warp > 0.01 ? aura : '#fff'; ctx.shadowBlur = still ? 0 : 5 + 4 * k.warp
  ctx.beginPath(); ctx.arc(HUB.x, HUB.y, 2.3, 0, TAU); ctx.fill()
  ctx.shadowBlur = 0
  ctx.globalAlpha = 1

  // exit-portal flash: solid white held 120 ms, then fades over 420 ms
  const since = performance.now() - flashAt
  if (!still && since < 540) {
    ctx.fillStyle = rgba('#ffffff', since < 120 ? 1 : 1 - (since - 120) / 420)
    ctx.beginPath(); ctx.arc(C, C, 31.5, 0, TAU); ctx.fill()
  }
}

export function startAnimatedFavicon() {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = S
  // CPU-backed: a GPU canvas makes every toDataURL a ~19 ms readback (measured), which costs the 3D scene frames
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  if (!ctx) return () => {}
  // one icon link only: browsers prefer the static SVG if it stays, so the static ones step aside at runtime
  document.querySelectorAll('link[rel="icon"]:not(#dynamic-favicon)').forEach((l) => l.remove())
  let link = document.getElementById('dynamic-favicon') as HTMLLinkElement | null
  if (!link) {
    link = Object.assign(document.createElement('link'), { id: 'dynamic-favicon', rel: 'icon', type: 'image/png' })
    document.head.appendChild(link)
  }
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches
  const k: Clock = { t: 0, outer: 0, inner: 0, warp: 0 }
  let last = performance.now()
  let timer = 0

  const paint = () => {
    const now = performance.now()
    const dt = Math.min(0.5, (now - last) / 1000)
    last = now
    // integrate the orbits so speed changes (warp is 4x) never make them jump
    k.warp += ((state.warp ? 1 : 0) - k.warp) * Math.min(1, dt * 4)
    const speed = 1 + 3 * k.warp
    k.t += dt
    k.outer = (k.outer + (dt * speed * TAU) / 2.6) % TAU
    k.inner = (k.inner - (dt * speed * TAU) / 4.2) % TAU
    draw(ctx, k, still)
    link!.href = canvas.toDataURL('image/png')
  }
  let frame = 0
  // visible: every display frame, in step with the screen's refresh (a timer drifts and the steps show at tab size);
  // hidden: rAF stops, so a slow timer keeps background tabs alive
  const loop = () => {
    paint()
    if (still) timer = window.setTimeout(loop, 60_000)
    else if (document.hidden) timer = window.setTimeout(loop, 250)
    else frame = requestAnimationFrame(loop)
  }
  const wake = () => { clearTimeout(timer); cancelAnimationFrame(frame); loop() }
  document.addEventListener('visibilitychange', wake)
  repaint = () => { if (still) paint() }
  loop()
  return () => { clearTimeout(timer); cancelAnimationFrame(frame); document.removeEventListener('visibilitychange', wake); repaint = () => {} }
}
