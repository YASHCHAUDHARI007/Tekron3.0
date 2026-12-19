import { useEffect, useRef, useState } from 'react'
import { input } from '../engine/input'

const RADIUS = 56
const DEAD = 0.18

/** Touch-only controls: a virtual stick (bottom-left) writing input.stick, and an action button (bottom-right). */
export default function Joystick() {
  const [touch, setTouch] = useState(() => matchMedia('(pointer: coarse)').matches)
  const knob = useRef<HTMLDivElement>(null)
  const origin = useRef<{ id: number; x: number; y: number } | null>(null)

  useEffect(() => {
    const mq = matchMedia('(pointer: coarse)')
    const on = () => setTouch(mq.matches)
    mq.addEventListener('change', on)
    return () => {
      mq.removeEventListener('change', on)
      input.stick.x = input.stick.y = 0
    }
  }, [])

  if (!touch) return null

  const move = (e: React.PointerEvent) => {
    const o = origin.current
    if (!o || o.id !== e.pointerId) return
    let dx = e.clientX - o.x
    let dy = e.clientY - o.y
    const d = Math.hypot(dx, dy)
    if (d > RADIUS) {
      dx = (dx / d) * RADIUS
      dy = (dy / d) * RADIUS
    }
    const n = Math.min(1, d / RADIUS)
    const mag = n < DEAD ? 0 : (n - DEAD) / (1 - DEAD)
    // dx, dy are clamped to RADIUS, so dx / RADIUS is the unit vector scaled by n; rescale it to the dead-zone-adjusted magnitude
    input.stick.x = n ? (dx / RADIUS / n) * mag : 0
    input.stick.y = n ? (dy / RADIUS / n) * mag : 0
    if (knob.current) knob.current.style.transform = `translate3d(${dx}px, ${dy}px, 0)`
  }
  const end = (e: React.PointerEvent) => {
    if (origin.current?.id !== e.pointerId) return
    origin.current = null
    input.stick.x = input.stick.y = 0
    if (knob.current) knob.current.style.transform = 'translate3d(0,0,0)'
  }

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-0 z-30 flex items-end justify-between px-5 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
      <div
        role="application"
        aria-label="Movement stick"
        className="pointer-events-auto relative size-32 touch-none rounded-full border-2 border-brass/60 bg-ink/55"
        onPointerDown={(e) => {
          const r = e.currentTarget.getBoundingClientRect()
          origin.current = { id: e.pointerId, x: r.left + r.width / 2, y: r.top + r.height / 2 }
          e.currentTarget.setPointerCapture(e.pointerId)
          move(e)
        }}
        onPointerMove={move}
        onPointerUp={end}
        onPointerCancel={end}
      >
        <span aria-hidden className="absolute inset-3 rounded-full border border-paper/15" />
        <div ref={knob} className="absolute left-1/2 top-1/2 -ml-7 -mt-7 size-14 rounded-full border-2 border-brass bg-gradient-to-br from-brass to-[#b98a24] will-change-transform" />
      </div>
      <button
        type="button"
        aria-label="Talk or enter"
        className="pointer-events-auto grid size-[72px] touch-none place-items-center rounded-full border-2 border-brass bg-ink/70 text-brass outline-none active:scale-90 active:bg-brass active:text-ink focus-visible:ring-2 focus-visible:ring-signal"
        onPointerDown={(e) => {
          e.preventDefault()
          input.press('e')
        }}
      >
        <svg viewBox="0 0 24 24" width="30" height="30" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          <path d="M5 5h14a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-7l-4.5 4v-4H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2Z" />
          <path d="M8 10h8M8 13h5" />
        </svg>
      </button>
    </div>
  )
}
