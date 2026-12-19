import { useEffect, useRef, type ReactNode } from 'react'
import { useGame } from '../store/useGame'
import { DESIGN_H, layerWidth, resizeCamera, type Camera } from './camera'
import { useTick } from './loop'
import type { Particles } from './particles'

export type Layer = {
  depth: number // 0 = fixed (sky), 1 = moves with the play layer
  render: (width: number) => ReactNode // authored in world units, DESIGN_H tall
}

type Props = {
  worldW: number
  camera: Camera
  layers: Layer[] // back to front, drawn behind the play layer
  foreground?: Layer[] // drawn over the play layer and VFX
  particles?: Particles
  onTick?: (dt: number, t: number) => void // scene logic; runs before the frame is composed
  onPointer?: (x: number, y: number) => void // click/tap in world units
  children?: ReactNode // play layer content, world units
}

/**
 * Layered 2.5D scene: parallax SVG layers translated by camera × depth (composited transforms only),
 * a play layer at depth 1, and a Canvas 2D VFX layer in world space.
 */
export default function Diorama({ worldW, camera, layers, foreground = [], particles, onTick, onPointer, children }: Props) {
  const root = useRef<HTMLDivElement>(null)
  const stage = useRef<HTMLDivElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const layerEls = useRef<(HTMLDivElement | null)[]>([])
  const play = useRef<HTMLDivElement>(null)
  const fgStage = useRef<HTMLDivElement>(null)
  const dpr = useRef(1)
  const all = [...layers, ...foreground]
  const quality = useGame((s) => s.quality)

  useEffect(() => {
    const el = root.current!
    const ro = new ResizeObserver(() => {
      const { width, height } = el.getBoundingClientRect()
      resizeCamera(camera, width, height)
      dpr.current = quality === 'high' ? Math.min(devicePixelRatio, 2) : 1
      const c = canvas.current
      if (c) {
        c.width = Math.round(width * dpr.current)
        c.height = Math.round(height * dpr.current)
      }
      for (const s of [stage.current, fgStage.current]) if (s) s.style.transform = `scale(${camera.scale})`
    })
    ro.observe(el)
    return () => ro.disconnect()
  }, [camera, quality])

  useTick((dt, t) => {
    onTick?.(dt, t)
    const cx = camera.x + camera.shakeX
    const cy = camera.y + camera.shakeY
    all.forEach((l, i) => {
      const el = layerEls.current[i]
      if (el) el.style.transform = `translate3d(${-cx * l.depth}px, ${-cy * l.depth}px, 0)`
    })
    if (play.current) play.current.style.transform = `translate3d(${-cx}px, ${-cy}px, 0)`

    const c = canvas.current
    if (particles && c) {
      particles.update(dt)
      const ctx = c.getContext('2d')!
      ctx.setTransform(1, 0, 0, 1, 0, 0)
      ctx.clearRect(0, 0, c.width, c.height)
      const s = camera.scale * dpr.current
      ctx.setTransform(s, 0, 0, s, -cx * s, -cy * s)
      particles.draw(ctx)
    }
  })

  const layerDiv = (l: Layer, i: number) => (
    <div
      key={i}
      ref={(el) => {
        layerEls.current[i] = el
      }}
      className="absolute left-0 top-0 will-change-transform"
      style={{ width: layerWidth(worldW, l.depth), height: DESIGN_H }}
    >
      {l.render(layerWidth(worldW, l.depth))}
    </div>
  )

  return (
    <div
      ref={root}
      className="absolute inset-0 touch-none select-none overflow-hidden"
      onPointerDown={(e) => {
        if (!onPointer) return
        const r = root.current!.getBoundingClientRect()
        onPointer((e.clientX - r.left) / camera.scale + camera.x, (e.clientY - r.top) / camera.scale + camera.y)
      }}
    >
      <div ref={stage} className="absolute left-0 top-0 origin-top-left" style={{ width: 0, height: DESIGN_H }}>
        {layers.map(layerDiv)}
        <div ref={play} className="absolute left-0 top-0 will-change-transform" style={{ width: worldW, height: DESIGN_H }}>
          {children}
        </div>
      </div>
      <canvas ref={canvas} className="pointer-events-none absolute inset-0 h-full w-full" />
      {foreground.length > 0 && (
        <div ref={fgStage} className="pointer-events-none absolute left-0 top-0 origin-top-left">
          {foreground.map((l, i) => layerDiv(l, layers.length + i))}
        </div>
      )}
    </div>
  )
}
