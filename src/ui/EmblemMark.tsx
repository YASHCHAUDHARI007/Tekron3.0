import { useId, type AnimationEventHandler } from 'react'

// The Tekron emblem drawing itself out of black and dissolving back, one 1.5 s cycle (pl-* keyframes in index.css).
// Used by the startup preloader and every smaller loading state.
const TICKS = 60
const ARCS = [[-62, -28], [28, 62], [118, 152], [208, 242]]
const pt = (r: number, a: number) => `${100 + r * Math.sin((a * Math.PI) / 180)} ${100 - r * Math.cos((a * Math.PI) / 180)}`
const arc = (r: number, a0: number, a1: number) => `M${pt(r, a0)} A${r} ${r} 0 0 1 ${pt(r, a1)}`
// triangle around the clock pivot, apex up; facets run from each corner in to the centre
const C = { x: 100, y: 106 }
const TRI = [0, 120, 240].map((a) => ({ x: C.x + 50 * Math.sin((a * Math.PI) / 180), y: C.y - 50 * Math.cos((a * Math.PI) / 180) }))

export default function EmblemMark({ className = '', onAnimationIteration }: { className?: string; onAnimationIteration?: AnimationEventHandler<SVGSVGElement> }) {
  const mask = useId()
  return (
    <svg
      className={`pl-logo ${className}`} viewBox="0 0 200 200" aria-hidden onAnimationIteration={onAnimationIteration}
    >
      <defs>
        <mask id={mask}><circle className="pl-draw pl-d-ticks" cx="100" cy="100" r="91" pathLength={1} fill="none" stroke="#fff" strokeWidth="14" transform="rotate(-90 100 100)" /></mask>
      </defs>
      <g className="pl-orbit">
        <g mask={`url(#${mask})`} className="pl-ticks">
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
  )
}
