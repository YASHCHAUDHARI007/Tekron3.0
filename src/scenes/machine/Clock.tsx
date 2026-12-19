import type { RefObject } from 'react'

export type ClockRefs = {
  root: RefObject<HTMLDivElement | null>
  minute: RefObject<SVGGElement | null>
  hour: RefObject<SVGGElement | null>
  ghosts: RefObject<SVGGElement | null>
}

const TICKS = Array.from({ length: 60 }, (_, i) => i)
const NUM = Array.from({ length: 12 }, (_, i) => i + 1)

// Big brass clock over the tunnel. The Machine timeline rotates the hand groups anticlockwise.
export default function Clock({ r }: { r: ClockRefs }) {
  return (
    <div ref={r.root} aria-hidden="true" className="pointer-events-none absolute inset-0 z-20 grid place-items-center opacity-0">
      <svg viewBox="0 0 200 200" className="h-[min(82vmin,720px)] w-[min(82vmin,720px)]">
        <defs>
          <radialGradient id="ck-face" cx=".5" cy=".4" r=".7">
            <stop offset="0" stopColor="#2a2f8a" stopOpacity=".92" />
            <stop offset="1" stopColor="#0a0c2c" stopOpacity=".96" />
          </radialGradient>
          <linearGradient id="ck-brass" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#ffe08a" />
            <stop offset="1" stopColor="#b8892c" />
          </linearGradient>
        </defs>
        <circle cx="100" cy="100" r="96" fill="url(#ck-brass)" />
        <circle cx="100" cy="100" r="90" fill="url(#ck-face)" stroke="#5ce1ff" strokeOpacity=".5" strokeWidth=".8" />
        {TICKS.map((i) => (
          <line key={i} x1="100" y1={i % 5 ? 12 : 9} x2="100" y2={i % 5 ? 14.5 : 17} stroke={i % 5 ? '#a7a6d6' : '#f2c14e'} strokeWidth={i % 5 ? 0.6 : 1.4} transform={`rotate(${i * 6} 100 100)`} />
        ))}
        {NUM.map((n) => {
          const a = (n * 30 * Math.PI) / 180
          return (
            <text key={n} x={100 + Math.sin(a) * 70} y={100 - Math.cos(a) * 70 + 6} textAnchor="middle" fontFamily="'Big Shoulders Display Variable', sans-serif" fontWeight="600" fontSize="19" fill="#f3efff">
              {n}
            </text>
          )
        })}
        <g ref={r.ghosts} opacity="0">
          {[8, 16, 24, 32].map((a, i) => (
            <path key={a} d="M100 112 L97 40 L100 18 L103 40Z" fill="#5ce1ff" opacity={0.5 - i * 0.1} transform={`rotate(${a} 100 100)`} />
          ))}
        </g>
        <g ref={r.hour}>
          <path d="M100 108 L95 62 L100 44 L105 62Z" fill="#f3efff" stroke="#0a0c2c" strokeWidth=".8" />
        </g>
        <g ref={r.minute}>
          <path d="M100 114 L97 40 L100 16 L103 40Z" fill="#5ce1ff" stroke="#0a0c2c" strokeWidth=".8" />
        </g>
        <circle cx="100" cy="100" r="6" fill="url(#ck-brass)" stroke="#0a0c2c" strokeWidth="1" />
        <circle cx="100" cy="100" r="2" fill="#10133a" />
      </svg>
    </div>
  )
}
