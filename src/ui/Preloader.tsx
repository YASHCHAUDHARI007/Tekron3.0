import { useEffect, useState } from 'react'
import { useApp } from '../store/useApp'

// Startup loader: the emblem draws itself out of black and dissolves back into black, one 1.5 s cycle at a time.
// It only ever leaves at the end of a cycle (the screen is empty then), once the 3D scene reports ready.
const MAX_WAIT = 8000 // never hold the page longer than this, even if an asset stalls
const TICKS = 60
const ARCS = [[-62, -28], [28, 62], [118, 152], [208, 242]]
const pt = (r: number, a: number) => `${100 + r * Math.sin((a * Math.PI) / 180)} ${100 - r * Math.cos((a * Math.PI) / 180)}`
const arc = (r: number, a0: number, a1: number) => `M${pt(r, a0)} A${r} ${r} 0 0 1 ${pt(r, a1)}`
// triangle around the clock pivot, apex up; facets run from each corner in to the centre
const C = { x: 100, y: 106 }
const TRI = [0, 120, 240].map((a) => ({ x: C.x + 50 * Math.sin((a * Math.PI) / 180), y: C.y - 50 * Math.cos((a * Math.PI) / 180) }))

export default function Preloader() {
  const ready = useApp((s) => s.ready)
  const [state, setState] = useState<'run' | 'out' | 'gone'>('run')
  const reduced = typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches
  // reduced motion: no drawing cycle to wait for, so leave as soon as the scene is ready
  const out = state === 'out' || (reduced && ready)
  useEffect(() => {
    const id = setTimeout(() => setState((s) => (s === 'run' ? 'out' : s)), MAX_WAIT)
    return () => clearTimeout(id)
  }, [])

  if (state === 'gone') return null
  return (
    <div
      className="preloader" data-out={out || undefined} role="status" aria-label="Loading the Time Lab"
      onTransitionEnd={(e) => { if (e.target === e.currentTarget && out) setState('gone') }}
    >
      <svg
        className="pl-logo" viewBox="0 0 200 200" aria-hidden
        // fires as each cycle ends on an empty frame: the only point the loader may leave
        onAnimationIteration={(e) => { if (e.animationName === 'pl-cycle' && useApp.getState().ready) setState('out') }}
      >
        <defs>
          <mask id="pl-tick-mask"><circle className="pl-draw pl-d-ticks" cx="100" cy="100" r="91" pathLength={1} fill="none" stroke="#fff" strokeWidth="14" transform="rotate(-90 100 100)" /></mask>
        </defs>
        <g className="pl-orbit">
          <g mask="url(#pl-tick-mask)" className="pl-ticks">
            {Array.from({ length: TICKS }, (_, i) => (
              <line key={i} x1="100" y1={i % 5 ? 12 : 9} x2="100" y2="16" transform={`rotate(${i * 6} 100 100)`} strokeWidth={i % 5 ? 1 : 1.8} />
            ))}
          </g>
          {ARCS.map(([a0, a1], i) => <path key={i} className="pl-draw pl-d-arcs" d={arc(80, a0, a1)} pathLength={1} strokeWidth="2.4" />)}
          <circle className="pl-draw pl-d-ring" cx="100" cy="100" r="72" pathLength={1} strokeWidth="0.8" transform="rotate(-90 100 100)" />
        </g>
        <path className="pl-draw pl-d-tri" d={`M${TRI[0].x} ${TRI[0].y} L${TRI[1].x} ${TRI[1].y} L${TRI[2].x} ${TRI[2].y} Z`} pathLength={1} strokeWidth="2.2" strokeLinejoin="round" />
        {TRI.map((p, i) => <path key={i} className="pl-draw pl-d-facet" d={`M${p.x} ${p.y} L${C.x} ${C.y}`} pathLength={1} strokeWidth="0.9" />)}
        <g className="pl-core">
          <circle cx={C.x} cy={C.y} r="13" strokeWidth="1.6" />
          <line x1={C.x} y1={C.y} x2={C.x} y2={C.y - 10} strokeWidth="1.8" strokeLinecap="round" transform={`rotate(-60 ${C.x} ${C.y})`} />
          <line x1={C.x} y1={C.y} x2={C.x} y2={C.y - 7} strokeWidth="2.2" strokeLinecap="round" transform={`rotate(60 ${C.x} ${C.y})`} />
        </g>
        <circle className="pl-spark" cx={C.x} cy={C.y} r="3" />
      </svg>
    </div>
  )
}
