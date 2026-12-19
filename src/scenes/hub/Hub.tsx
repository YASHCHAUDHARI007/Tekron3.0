import { useMemo, useRef } from 'react'
import { createCamera, follow, snap } from '../../engine/camera'
import Diorama from '../../engine/Diorama'
import { input } from '../../engine/input'
import { Particles } from '../../engine/particles'
import { createBody, stepBody, type Area } from '../../engine/player'

// Engine test bed for the top-down overworld: ground art, solids, y-sorting, click-to-walk, VFX.
// Real plaza art arrives in Phase 3.
const W = 2400
const H = 1800
const SOLIDS = [
  { x: 900, y: 500, w: 600, h: 260 },
  { x: 300, y: 1100, w: 260, h: 180 },
  { x: 1700, y: 1150, w: 300, h: 200 },
]
const AREA: Area = { w: W, h: H, solids: SOLIDS }

export default function Hub() {
  const camera = useMemo(() => createCamera(), [])
  const vfx = useMemo(() => new Particles(), [])
  const body = useMemo(() => createBody(1200, 1000), [])
  const player = useRef<HTMLDivElement>(null)
  const arrow = useRef<HTMLDivElement>(null)
  const started = useRef(false)

  return (
    <Diorama
      worldW={W}
      worldH={H}
      camera={camera}
      particles={vfx}
      onPointer={(x, y) => {
        input.target = { x, y }
        vfx.emit('sparkle', x, y, 14)
      }}
      onTick={(dt, t) => {
        if (!started.current) {
          snap(camera, body.x, body.y, W, H)
          started.current = true
        }
        stepBody(body, dt, AREA, 330)
        follow(camera, body.x, body.y, W, H, dt)
        const bob = Math.abs(Math.sin(t * 12)) * 6 * body.moving
        if (player.current) {
          player.current.style.transform = `translate3d(${body.x}px, ${body.y - bob}px, 0)`
          player.current.style.zIndex = String(Math.round(body.y))
        }
        const rot = { down: 0, left: 90, up: 180, right: -90 }[body.facing]
        if (arrow.current) arrow.current.style.transform = `rotate(${rot}deg)`
      }}
      layers={[
        {
          depth: 1,
          render: () => (
            <svg width={W} height={H} className="absolute inset-0">
              <defs>
                <pattern id="tiles" width="80" height="80" patternUnits="userSpaceOnUse">
                  <rect width="80" height="80" fill="#c9cfe0" />
                  <rect x="2" y="2" width="76" height="76" rx="6" fill="#dde2ee" />
                </pattern>
              </defs>
              <rect width={W} height={H} fill="#6fbf73" />
              <rect x="160" y="160" width={W - 320} height={H - 320} rx="40" fill="url(#tiles)" />
            </svg>
          ),
        },
      ]}
    >
      {SOLIDS.map((s, i) => (
        <div
          key={i}
          className="absolute rounded-lg bg-ink-2 shadow-[inset_0_-24px_0_rgba(0,0,0,0.25)]"
          style={{ left: s.x, top: s.y - 140, width: s.w, height: s.h + 140, zIndex: s.y + s.h }}
        />
      ))}
      <div ref={player} className="absolute left-0 top-0">
        <div className="absolute -left-6 -top-3 h-5 w-12 rounded-[50%] bg-black/25" />
        <div className="absolute -left-7 -top-24 h-24 w-14 rounded-t-full rounded-b-2xl bg-brass" />
        <div ref={arrow} className="absolute -left-3 -top-16 h-6 w-6 text-center text-ink">▼</div>
      </div>
    </Diorama>
  )
}
