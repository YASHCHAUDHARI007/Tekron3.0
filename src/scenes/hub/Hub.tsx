import { useMemo, useRef } from 'react'
import { createCamera, follow } from '../../engine/camera'
import Diorama from '../../engine/Diorama'
import { input } from '../../engine/input'
import { Particles } from '../../engine/particles'
import { createBody, depthScale, stepBody, type Bounds } from '../../engine/player'

// Phase-1 engine test bed: parallax layers, walking body, click-to-walk, VFX canvas. Art replaced in Phase 3.
const WORLD_W = 4200
const BOUNDS: Bounds = { minX: 120, maxX: WORLD_W - 120, top: 760, bottom: 930 }

function Skyline({ w, h, color, seed, base }: { w: number; h: number; color: string; seed: number; base: number }) {
  const d = useMemo(() => {
    let path = `M0 1000 L0 ${base}`
    let x = 0
    let s = seed
    while (x < w) {
      s = (s * 9301 + 49297) % 233280
      const bw = 60 + (s / 233280) * 160
      const bh = base - 40 - ((s * 7) % 233280) / 233280 * h
      path += ` L${x} ${bh} L${x + bw} ${bh}`
      x += bw + 10
    }
    return path + ` L${w} ${base} L${w} 1000 Z`
  }, [w, h, seed, base])
  return (
    <svg width={w} height={1000} className="absolute inset-0">
      <path d={d} fill={color} />
    </svg>
  )
}

export default function Hub() {
  const camera = useMemo(() => createCamera(), [])
  const vfx = useMemo(() => new Particles(), [])
  const body = useMemo(() => createBody(500, 850), [])
  const player = useRef<HTMLDivElement>(null)

  return (
    <Diorama
      worldW={WORLD_W}
      camera={camera}
      particles={vfx}
      onPointer={(x, y) => {
        input.target = { x, y: Math.min(BOUNDS.bottom, Math.max(BOUNDS.top, y)) }
        vfx.emit('sparkle', x, input.target.y, 18)
      }}
      onTick={(dt, t) => {
        stepBody(body, dt, BOUNDS, 420)
        follow(camera, body.x, 0, WORLD_W, dt)
        const s = depthScale(body.y, BOUNDS)
        const bob = Math.abs(Math.sin(t * 10)) * 10 * body.moving
        if (player.current) {
          player.current.style.transform = `translate3d(${body.x}px, ${body.y - bob}px, 0) scale(${s * body.facing}, ${s})`
          player.current.style.zIndex = String(Math.round(body.y))
        }
      }}
      layers={[
        { depth: 0, render: (w) => <div className="absolute inset-0" style={{ width: w, background: 'linear-gradient(#141a5c, #3b2f86 55%, #f08a6a)' }} /> },
        { depth: 0.15, render: (w) => <Skyline w={w} h={260} color="#2b2a78" seed={3} base={720} /> },
        { depth: 0.4, render: (w) => <Skyline w={w} h={200} color="#1d1f5c" seed={11} base={760} /> },
        { depth: 1, render: (w) => <div className="absolute inset-x-0 bottom-0" style={{ width: w, height: 260, background: 'linear-gradient(#2a2f6e, #151845)' }} /> },
      ]}
    >
      <div ref={player} className="absolute left-0 top-0" style={{ transformOrigin: '0 0' }}>
        <div className="absolute -left-10 -top-40 h-40 w-20 rounded-full bg-brass" />
        <div className="absolute -left-12 -top-3 h-6 w-24 rounded-[50%] bg-black/30" />
      </div>
    </Diorama>
  )
}
