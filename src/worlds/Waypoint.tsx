import { useRef } from 'react'
import { ERAS } from './eras'
import type { Camera } from '../engine/camera'
import type { Era } from '../lib/api'

/** World-anchored destination pin: a bobbing gem pin, a light shaft and a pulsing ground ring. Place in Diorama children. */
export function Waypoint({ x, y, era, visible }: { x: number; y: number; era: Era; visible: boolean }) {
  const c = ERAS[era].colors
  return (
    <div
      aria-hidden
      className="pointer-events-none absolute left-0 top-0"
      style={{ transform: `translate3d(${x}px, ${y}px, 0)`, zIndex: 99990, opacity: visible ? 1 : 0, transition: 'opacity 0.3s ease-out' }}
    >
      <span className="wp-ring absolute block rounded-full border-[3px]" style={{ left: -90, top: -28, width: 180, height: 56, borderColor: c.glow }} />
      <span className="wp-ring wp-ring-2 absolute block rounded-full border-2" style={{ left: -90, top: -28, width: 180, height: 56, borderColor: c.main }} />
      <span className="absolute block" style={{ left: -3, top: -330, width: 6, height: 330, background: `linear-gradient(to top, ${c.glow}aa, ${c.glow}00)` }} />
      <div className="wp-bob absolute" style={{ left: -26, top: -250 }}>
        <svg viewBox="0 0 52 76" width="52" height="76" overflow="visible">
          <ellipse cx="26" cy="72" rx="14" ry="4" fill="#05061a" opacity=".35" />
          <path d="M26 70 C8 46 4 36 4 26 A22 22 0 0 1 48 26 C48 36 44 46 26 70Z" fill={c.main} stroke="#2a1a0a" strokeWidth="3" strokeLinejoin="round" />
          <path d="M12 22 A15 15 0 0 1 24 10" fill="none" stroke="#fff" strokeOpacity=".55" strokeWidth="4" strokeLinecap="round" />
          <circle cx="26" cy="26" r="11" fill={c.glow} stroke="#2a1a0a" strokeWidth="3" />
          <circle cx="22.5" cy="22.5" r="3.5" fill="#fff" opacity=".85" />
        </svg>
      </div>
    </div>
  )
}

const PAD_X = 56
const PAD_TOP = 128
const PAD_BOTTOM = 150

/** Screen-edge arrow pointing at an off-screen target, with distance in metres. Driven from onTick via `update`. */
export function useEdgeArrow(era: Era) {
  const root = useRef<HTMLDivElement>(null)
  const arrow = useRef<HTMLDivElement>(null)
  const label = useRef<HTMLSpanElement>(null)
  const shown = useRef(false)
  const metres = useRef(-1)
  const c = ERAS[era].colors

  const update = (cam: Camera, tx: number, ty: number, dist: number, active: boolean) => {
    const el = root.current
    if (!el) return
    const pw = cam.viewW * cam.scale
    const ph = cam.viewH * cam.scale
    const sx = (tx - cam.x) * cam.scale
    const sy = (ty - cam.y) * cam.scale
    const off = active && (sx < PAD_X || sx > pw - PAD_X || sy < PAD_TOP || sy > ph - PAD_BOTTOM)
    if (off !== shown.current) {
      shown.current = off
      el.style.opacity = off ? '1' : '0'
    }
    if (!off) return
    const cx = pw / 2
    const cy = ph / 2
    const dx = sx - cx
    const dy = sy - cy
    const room = dy < 0 ? cy - PAD_TOP : ph - PAD_BOTTOM - cy
    const k = Math.min(1, (cx - PAD_X) / Math.abs(dx || 1e-6), room / Math.abs(dy || 1e-6))
    const px = cx + dx * k
    const py = cy + dy * k
    const len = Math.hypot(dx, dy) || 1
    el.style.transform = `translate3d(${px.toFixed(1)}px, ${py.toFixed(1)}px, 0)`
    if (arrow.current) arrow.current.style.transform = `rotate(${Math.atan2(dy, dx).toFixed(3)}rad)`
    if (label.current) label.current.style.transform = `translate(${((-dx / len) * 46).toFixed(0)}px, ${((-dy / len) * 38).toFixed(0)}px) translate(-50%, -50%)`
    const m = Math.round(dist / 10)
    if (m !== metres.current && label.current) {
      metres.current = m
      label.current.textContent = `${m} m`
    }
  }

  const node = (
    <div ref={root} aria-hidden className="pointer-events-none fixed left-0 top-0 z-[15] opacity-0 transition-opacity duration-200">
      <div ref={arrow} className="absolute -left-6 -top-6 size-12">
        <div className="wp-nudge size-full">
          <svg viewBox="0 0 48 48" width="48" height="48">
            <path d="M8 10 L42 24 L8 38 L16 24Z" fill={c.main} stroke="#1a1020" strokeWidth="3.5" strokeLinejoin="round" />
            <path d="M12 14 L32 22" stroke="#fff" strokeOpacity=".5" strokeWidth="3" strokeLinecap="round" />
          </svg>
        </div>
      </div>
      <span
        ref={label}
        className="absolute left-0 top-0 whitespace-nowrap rounded-full border px-2.5 py-0.5 font-display text-lg font-bold leading-6"
        style={{ background: `${c.bg}ee`, borderColor: c.main, color: c.text }}
      />
    </div>
  )
  return { node, update }
}
