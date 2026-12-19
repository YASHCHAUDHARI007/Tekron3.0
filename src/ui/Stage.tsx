import { useGame } from '../store/useGame'
import { ERAS } from '../lib/eras'
import { dom, reset } from '../lab/cinematic'

function gearPath(r0: number, r1: number, teeth: number) {
  const pts: string[] = []
  for (let i = 0; i < teeth * 4; i++) {
    const a = (i / (teeth * 4)) * Math.PI * 2
    const r = i % 4 === 1 || i % 4 === 2 ? r1 : r0
    pts.push(`${(200 + Math.cos(a) * r).toFixed(1)},${(200 + Math.sin(a) * r).toFixed(1)}`)
  }
  return `M${pts.join('L')}Z`
}
const GEAR_A = gearPath(150, 162, 36)
const GEAR_B = gearPath(92, 102, 20)
const ticks = Array.from({ length: 60 }, (_, i) => i)

function Clock({ era }: { era: keyof typeof ERAS }) {
  return (
    <div
      ref={(el) => { dom.clock = el }}
      className="invisible absolute left-1/2 top-1/2 aspect-square w-[min(80vmin,560px)] -translate-x-1/2 -translate-y-1/2"
      style={{ opacity: 0 }}
    >
      <svg viewBox="0 0 400 400" className="size-full overflow-visible" aria-hidden>
        <defs>
          <linearGradient id="bezel" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#8fb0ff" /><stop offset="0.35" stopColor="#2a46c8" /><stop offset="0.6" stopColor="#0d1a66" /><stop offset="1" stopColor="#9aa7c8" />
          </linearGradient>
          <radialGradient id="face" cx="0.5" cy="0.42" r="0.6">
            <stop offset="0" stopColor="#14235f" /><stop offset="1" stopColor="#050a26" />
          </radialGradient>
          <linearGradient id="hand" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#ffe3a0" /><stop offset="0.5" stopColor="#ff8a1f" /><stop offset="1" stopColor="#b84a00" />
          </linearGradient>
          <filter id="glow" x="-30%" y="-30%" width="160%" height="160%">
            <feGaussianBlur stdDeviation="3" result="b" /><feMerge><feMergeNode in="b" /><feMergeNode in="SourceGraphic" /></feMerge>
          </filter>
        </defs>
        <circle cx="200" cy="200" r="196" fill="#02041a" stroke="url(#bezel)" strokeWidth="10" />
        <circle cx="200" cy="200" r="184" fill="none" stroke="#5ce1ff" strokeOpacity="0.55" strokeWidth="1" />
        <circle cx="200" cy="200" r="176" fill="url(#face)" stroke="#9aa7c8" strokeOpacity="0.6" strokeWidth="2" />
        <g className="gear-ccw" style={{ transformOrigin: '200px 200px' }}>
          <path d={GEAR_A} fill="none" stroke="#6f86d8" strokeOpacity="0.55" strokeWidth="2" />
          <circle cx="200" cy="200" r="140" fill="none" stroke="#6f86d8" strokeOpacity="0.25" strokeDasharray="3 9" />
        </g>
        <g className="gear-cw" style={{ transformOrigin: '200px 200px' }}>
          <path d={GEAR_B} fill="#0b1650" stroke="#ff8a1f" strokeOpacity="0.5" strokeWidth="1.5" />
          {[0, 1, 2, 3, 4].map((i) => <circle key={i} cx={200 + Math.cos((i / 5) * 6.283) * 66} cy={200 + Math.sin((i / 5) * 6.283) * 66} r="9" fill="#02041a" stroke="#6f86d8" strokeOpacity="0.5" />)}
        </g>
        {ticks.map((i) => {
          const big = i % 5 === 0
          const a = (i / 60) * Math.PI * 2
          const r0 = big ? 150 : 158, r1 = 168
          return (
            <line key={i} x1={200 + Math.sin(a) * r0} y1={200 - Math.cos(a) * r0} x2={200 + Math.sin(a) * r1} y2={200 - Math.cos(a) * r1}
              stroke={big ? '#ffb347' : '#cfeaff'} strokeWidth={big ? 3.2 : 1.2} strokeOpacity={big ? 1 : 0.7} filter={big ? 'url(#glow)' : undefined} />
          )
        })}
        <rect x="152" y="246" width="96" height="34" rx="6" fill="#02041a" stroke="#5ce1ff" strokeOpacity="0.7" />
        <text ref={(el) => { dom.year = el }} x="200" y="271" textAnchor="middle" fill="#bff3ff" filter="url(#glow)"
          style={{ font: '600 28px "Big Shoulders Display Variable", sans-serif', letterSpacing: '0.12em' }}>2027</text>
        <g ref={(el) => { dom.hourHand = el }} filter="url(#glow)">
          <path d="M194 214 L200 118 L206 214 Z" fill="url(#hand)" stroke="#ffd9a0" strokeWidth="0.8" />
        </g>
        <g ref={(el) => { dom.minuteHand = el }} filter="url(#glow)">
          <path d="M196.5 218 L200 46 L203.5 218 Z" fill="url(#hand)" stroke="#ffd9a0" strokeWidth="0.8" />
          <circle cx="200" cy="60" r="3" fill="#5ce1ff" />
        </g>
        <circle cx="200" cy="200" r="11" fill="#9aa7c8" stroke="#ff8a1f" strokeWidth="3" />
        <circle cx="200" cy="200" r="4" fill="#02041a" />
      </svg>
      <p role="status" className="sr-only">Travelling to the {ERAS[era].name}, year {ERAS[era].year}.</p>
    </div>
  )
}

function Doors({ era }: { era: keyof typeof ERAS }) {
  return (
    <div ref={(el) => { dom.doors = el }} className={`door-${era} invisible absolute inset-0 z-20 overflow-hidden`} style={{ perspective: '1400px', opacity: 0 }} aria-hidden>
      <div ref={(el) => { dom.left = el }} className="door-panel absolute inset-y-0 left-0 w-1/2" style={{ transformOrigin: '0% 50%' }} />
      <div ref={(el) => { dom.right = el }} className="door-panel door-panel-r absolute inset-y-0 right-0 w-1/2" style={{ transformOrigin: '100% 50%' }} />
      <div ref={(el) => { dom.seam = el }} className="door-seam absolute inset-y-0 left-1/2 w-[3px] -translate-x-1/2" />
    </div>
  )
}

export default function Stage() {
  const era = useGame((s) => s.era) ?? 'arabian'
  const phase = useGame((s) => s.phase)
  const e = ERAS[era]
  return (
    <>
      <div className="pointer-events-none fixed inset-0 z-30">
        <div ref={(el) => { dom.black = el }} className="invisible absolute inset-0 bg-black" style={{ opacity: 0 }} />
        <Clock era={era} />
        <div ref={(el) => { dom.portal = el }} className="invisible absolute left-1/2 top-1/2 size-[260vmax] -translate-x-1/2 -translate-y-1/2 rounded-full bg-white"
          style={{ opacity: 0, boxShadow: '0 0 120px 60px #fff' }} />
      </div>
      <section ref={(el) => { dom.arrival = el }} className={`arr-${era} invisible fixed inset-0 z-40 overflow-hidden`} style={{ opacity: 0 }} aria-label={e.name} inert={phase !== 'door'}>
        <div ref={(el) => { dom.spill = el }} className="arr-spill absolute inset-y-0 left-0 right-0" />
        <div ref={(el) => { dom.content = el }} className="invisible relative flex h-full flex-col items-center justify-center gap-5 px-6 text-center" style={{ opacity: 0 }}>
          <p className="arr-badge rounded-full px-4 py-2 text-sm">Era sector initializing · coming soon</p>
          <p className="arr-year font-display text-7xl font-semibold tabular-nums sm:text-9xl">{String(e.year).padStart(4, '0')}</p>
          <h1 className="arr-title text-4xl sm:text-6xl">{e.name}</h1>
          <p className="max-w-md text-base text-mute">{e.blurb}. This sector is still being built.</p>
          <button type="button" onClick={reset} className="btn-brass mt-2">Return to Time Lab</button>
        </div>
        <Doors era={era} />
      </section>
    </>
  )
}
