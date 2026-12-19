import { useEffect, useRef } from 'react'
import { useGame } from '../store/useGame'
import { damp, useTick } from './loop'

type Props = {
  speed?: number // 0.05 drifting … 1 full warp; eased internally
  tint?: string // streak colour, 6-digit hex
  glow?: string // tunnel centre glow, 6-digit hex
  className?: string
}

const N_HIGH = 700
const N_LOW = 320

/** Star-streak / chronos tunnel on Canvas 2D. Used behind the boarding pass and through the cockpit glass. */
export default function WarpCanvas({ speed = 0.06, tint = '#cfd8ff', glow = '#5ce1ff', className = '' }: Props) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const quality = useGame((s) => s.quality)
  const state = useRef({ speed, stars: new Float32Array(0), w: 0, h: 0, dpr: 1 })

  useEffect(() => {
    const c = canvas.current!
    const st = state.current
    const n = quality === 'high' ? N_HIGH : N_LOW
    st.stars = new Float32Array(n * 3)
    for (let i = 0; i < n; i++) {
      st.stars[i * 3] = Math.random() * 2 - 1
      st.stars[i * 3 + 1] = Math.random() * 2 - 1
      st.stars[i * 3 + 2] = Math.random()
    }
    const ro = new ResizeObserver(() => {
      const r = c.getBoundingClientRect()
      st.dpr = quality === 'high' ? Math.min(devicePixelRatio, 2) : 1
      st.w = c.width = Math.round(r.width * st.dpr)
      st.h = c.height = Math.round(r.height * st.dpr)
    })
    ro.observe(c)
    return () => ro.disconnect()
  }, [quality])

  useTick((dt) => {
    const c = canvas.current
    const st = state.current
    if (!c || !st.w) return
    st.speed = damp(st.speed, speed, 2.2, dt)
    const ctx = c.getContext('2d')!
    const { w, h, stars } = st
    const cx = w / 2
    const cy = h / 2
    const fov = Math.min(w, h) * 0.6
    // trail fade: faster warp keeps more of the previous frame for longer streaks
    ctx.globalCompositeOperation = 'source-over'
    ctx.fillStyle = `rgba(9, 11, 40, ${0.55 - st.speed * 0.35})`
    ctx.fillRect(0, 0, w, h)

    const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, Math.max(w, h) * 0.6)
    g.addColorStop(0, glow + Math.round(20 + st.speed * 70).toString(16).padStart(2, '0'))
    g.addColorStop(1, glow + '00')
    ctx.fillStyle = g
    ctx.fillRect(0, 0, w, h)

    ctx.globalCompositeOperation = 'lighter'
    ctx.strokeStyle = tint
    ctx.lineCap = 'round'
    const dz = dt * (0.05 + st.speed * 1.6)
    for (let i = 0; i < stars.length; i += 3) {
      const z0 = stars[i + 2]
      let z1 = z0 - dz
      if (z1 <= 0.02) {
        stars[i] = Math.random() * 2 - 1
        stars[i + 1] = Math.random() * 2 - 1
        z1 = 1
        stars[i + 2] = z1
        continue
      }
      stars[i + 2] = z1
      const x0 = cx + (stars[i] / z0) * fov
      const y0 = cy + (stars[i + 1] / z0) * fov
      const x1 = cx + (stars[i] / z1) * fov
      const y1 = cy + (stars[i + 1] / z1) * fov
      ctx.globalAlpha = Math.min(1, (1 - z1) * 1.4)
      ctx.lineWidth = (1 - z1) * 2.4 * st.dpr
      ctx.beginPath()
      ctx.moveTo(x0, y0)
      ctx.lineTo(x1 + (x1 - x0) * st.speed * 6, y1 + (y1 - y0) * st.speed * 6)
      ctx.stroke()
    }
    ctx.globalAlpha = 1
  })

  return <canvas ref={canvas} aria-hidden className={`h-full w-full ${className}`} />
}
