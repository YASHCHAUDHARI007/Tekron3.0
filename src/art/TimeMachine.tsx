import { useId, type CSSProperties } from 'react'
import './timeMachine.css'

// The Time Machine: a monumental indigo-and-brass ship parked on its landing cradle, seen 3/4 from above.
// Art box is TM_SIZE; the cradle's front edge is the bottom of the box (feet line).
export const TM_SIZE = { w: 720, h: 640 }
export const TM_ANCHOR = { x: 360, y: 640 }

export type Rect = { x: number; y: number; w: number; h: number }

/**
 * World placement for a ship whose cradle front-centre sits at (cx, baseY).
 * `solids` wall off the hull, cradle and the dead space behind it, leaving a ramp lane in front of the door.
 */
export function timeMachineAt(cx: number, baseY: number) {
  const left = cx - TM_ANCHOR.x
  const top = baseY - TM_ANCHOR.y
  const y0 = top + 170
  const lane = 52
  return {
    left,
    top,
    /** y-sort depth of the ship: the hull's front line, so the player on the ramp draws in front */
    z: baseY - 60,
    /** where the player stands to board (on the ramp) */
    door: { x: cx, y: baseY - 20 },
    /** where the player vanishes to once inside */
    inside: { x: cx, y: baseY - 62 },
    solids: [
      { x: left + 20, y: y0, w: TM_ANCHOR.x - 20 - lane, h: baseY - y0 },
      { x: cx + lane, y: y0, w: TM_ANCHOR.x - 20 - lane, h: baseY - y0 },
      { x: cx - lane, y: y0, w: lane * 2, h: baseY - 80 - y0 },
    ] as Rect[],
  }
}

const OUT = '#0a0c2a'
const mix = (a: string, b: string, t: number) => {
  const A = [1, 3, 5].map((i) => parseInt(a.slice(i, i + 2), 16))
  const B = [1, 3, 5].map((i) => parseInt(b.slice(i, i + 2), 16))
  return '#' + A.map((v, i) => Math.round(v + (B[i] - v) * t).toString(16).padStart(2, '0')).join('')
}

type Props = {
  doorOpen: boolean
  glow?: string
  hovering?: boolean
  className?: string
  style?: CSSProperties
}

export default function TimeMachine({ doorOpen, glow = '#5ce1ff', hovering = false, className, style }: Props) {
  const u = useId().replace(/:/g, '')
  const id = (n: string) => `${u}-${n}`
  const url = (n: string) => `url(#${id(n)})`
  // hard-edged cel gradient: highlight, base, shade (light from the upper left)
  const cel = (n: string, base: string, dir: 'h' | 'v' = 'h') => (
    <linearGradient id={id(n)} x1="0" y1="0" x2={dir === 'h' ? 1 : 0.3} y2={dir === 'h' ? 0.3 : 1}>
      <stop offset="0" stopColor={mix(base, '#ffffff', 0.28)} />
      <stop offset="0.14" stopColor={mix(base, '#ffffff', 0.28)} />
      <stop offset="0.14" stopColor={base} />
      <stop offset="0.7" stopColor={base} />
      <stop offset="0.7" stopColor={mix(base, '#0a0c2a', 0.34)} />
      <stop offset="1" stopColor={mix(base, '#0a0c2a', 0.34)} />
    </linearGradient>
  )
  const ticks = Array.from({ length: 12 }, (_, i) => i * 30)

  return (
    <svg viewBox={`0 0 ${TM_SIZE.w} ${TM_SIZE.h}`} width={TM_SIZE.w} height={TM_SIZE.h} className={className} style={{ overflow: 'visible', ...style }} aria-hidden>
      <defs>
        {cel('hull', '#2f3891', 'v')}
        {cel('roof', '#3b46a8')}
        {cel('dark', '#171c5a')}
        {cel('brass', '#f2c14e')}
        {cel('steel', '#4a527f')}
        <linearGradient id={id('glass')} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={mix(glow, '#0a1a3a', 0.45)} />
          <stop offset="1" stopColor="#0c1244" />
        </linearGradient>
        <radialGradient id={id('glow')}>
          <stop offset="0" stopColor={glow} stopOpacity=".85" />
          <stop offset="1" stopColor={glow} stopOpacity="0" />
        </radialGradient>
        <radialGradient id={id('warm')}>
          <stop offset="0" stopColor="#ffe6a8" stopOpacity=".9" />
          <stop offset=".5" stopColor="#ffc861" stopOpacity=".35" />
          <stop offset="1" stopColor="#ffc861" stopOpacity="0" />
        </radialGradient>
        <radialGradient id={id('shadow')}>
          <stop offset="0" stopColor="#05061a" stopOpacity=".55" />
          <stop offset="1" stopColor="#05061a" stopOpacity="0" />
        </radialGradient>
        <linearGradient id={id('door')} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#ffe9b0" />
          <stop offset="1" stopColor="#ffb74d" />
        </linearGradient>
      </defs>

      {/* contact shadow + landing cradle */}
      <ellipse cx="360" cy="618" rx="372" ry="46" fill={url('shadow')} />
      <g>
        <rect x="20" y="548" width="680" height="86" rx="30" fill={url('dark')} stroke={OUT} strokeWidth="3" />
        <rect x="20" y="548" width="680" height="46" rx="30" fill={url('steel')} stroke={OUT} strokeWidth="3" />
        <path d="M44 606 H676" stroke="#f2c14e" strokeWidth="5" strokeLinecap="round" />
        <path d="M44 620 H676" stroke={OUT} strokeWidth="2" strokeDasharray="22 14" opacity=".55" />
        {[56, 664].map((x, i) => (
          <g key={x}>
            <circle cx={x} cy="574" r="14" fill={glow} opacity=".35" className="tm-beacon" style={{ ['--d' as string]: `${i * 0.9}s` }} />
            <circle cx={x} cy="574" r="5" fill="#ffe9b0" stroke={OUT} strokeWidth="2" />
          </g>
        ))}
      </g>

      {/* the ship; lifts and bobs when hovering */}
      <g className={`tm-ship${hovering ? ' hover' : ''}`}>
        {/* nacelles */}
        {[
          { x: 38, i: 0 },
          { x: 584, i: 1 },
        ].map(({ x, i }) => (
          <g key={x}>
            <rect x={x} y="330" width="98" height="250" rx="40" fill={url('dark')} stroke={OUT} strokeWidth="3" />
            <ellipse cx={x + 49} cy="344" rx="42" ry="20" fill={url('steel')} stroke={OUT} strokeWidth="3" />
            <rect x={x + 6} y="405" width="86" height="8" rx="4" fill={url('brass')} stroke={OUT} strokeWidth="2" />
            {[438, 466, 494, 522].map((y, k) => (
              <g key={y}>
                <rect x={x + 16} y={y} width="66" height="14" rx="7" fill="#0a0c2a" stroke={OUT} strokeWidth="2" />
                <rect x={x + 20} y={y + 3} width="58" height="8" rx="4" fill={glow} className="tm-pulse" style={{ ['--d' as string]: `${(i + k) * 0.35}s` }} />
              </g>
            ))}
          </g>
        ))}

        {/* front face */}
        <path d="M110 560 V340 Q110 296 152 292 H568 Q610 296 610 340 V560 Q610 592 578 592 H142 Q110 592 110 560Z" fill={url('hull')} stroke={OUT} strokeWidth="3.5" strokeLinejoin="round" />
        <path d="M110 540 H610" stroke="#f2c14e" strokeWidth="5" />
        <path d="M110 548 H610" stroke={OUT} strokeWidth="2" opacity=".5" />
        {[150, 210, 510, 570].map((x) => (
          <circle key={x} cx={x} cy="516" r="4.5" fill="#f2c14e" stroke={OUT} strokeWidth="2" />
        ))}
        {[196, 524].map((x) => (
          <path key={x} d={`M${x} 450 V532`} stroke={OUT} strokeWidth="2.5" opacity=".4" />
        ))}

        {/* panoramic cockpit glass */}
        <path d="M168 348 Q360 318 552 348 L538 424 Q360 446 182 424Z" fill="#f2c14e" stroke={OUT} strokeWidth="3.5" strokeLinejoin="round" />
        <path d="M180 352 Q360 326 540 352 L528 418 Q360 438 192 418Z" fill={url('glass')} stroke={OUT} strokeWidth="2" />
        <ellipse cx="360" cy="414" rx="170" ry="30" fill={url('glow')} opacity=".5" />
        {[260, 360, 460].map((x) => (
          <path key={x} d={`M${x} 336 L${x < 360 ? x + 4 : x > 360 ? x - 4 : x} 430`} stroke="#f2c14e" strokeWidth="4" />
        ))}
        <path d="M204 366 Q250 356 292 358 L284 372 Q244 372 200 382Z" fill="#fff" opacity=".28" />
        {[236, 300, 420, 484].map((x, i) => (
          <rect key={x} x={x - 8} y="394" width="16" height="9" rx="3" fill={i % 2 ? '#ff7a6b' : '#6ff0b0'} opacity=".85" className="tm-pulse" style={{ ['--d' as string]: `${i * 0.5}s` }} />
        ))}

        {/* hull plate */}
        <g>
          <rect x="124" y="462" width="140" height="38" rx="9" fill={url('brass')} stroke={OUT} strokeWidth="2.5" />
          <text x="194" y="488" textAnchor="middle" fontFamily="'Big Shoulders Display Variable','Arial Narrow',sans-serif" fontWeight="800" fontSize="23" letterSpacing="2" fill={OUT}>
            TEKRON 3.0
          </text>
        </g>

        {/* door */}
        <g>
          <path d="M312 592 V508 Q312 466 360 466 Q408 466 408 508 V592Z" fill="#f2c14e" stroke={OUT} strokeWidth="3.5" strokeLinejoin="round" />
          <path d="M320 592 V510 Q320 474 360 474 Q400 474 400 510 V592Z" fill={url('door')} className="tm-spill" opacity={doorOpen ? 1 : 0.2} />
          <ellipse cx="360" cy="560" rx="38" ry="52" fill={url('warm')} className="tm-spill" opacity={doorOpen ? 1 : 0} />
          <g>
            <g className="tm-door tm-door-l" data-open={doorOpen}>
              <path d="M320 592 V510 Q320 474 360 474 V592Z" fill={url('steel')} stroke={OUT} strokeWidth="2.5" strokeLinejoin="round" />
              <path d="M338 540 V576" stroke="#f2c14e" strokeWidth="4" strokeLinecap="round" />
            </g>
            <g className="tm-door tm-door-r" data-open={doorOpen}>
              <path d="M400 592 V510 Q400 474 360 474 V592Z" fill={url('steel')} stroke={OUT} strokeWidth="2.5" strokeLinejoin="round" />
              <path d="M382 540 V576" stroke="#f2c14e" strokeWidth="4" strokeLinecap="round" />
            </g>
          </g>
          {/* door-side lamps */}
          <circle cx="296" cy="520" r="6" fill="#ffe9b0" stroke={OUT} strokeWidth="2" />
          <circle cx="424" cy="520" r="6" fill="#ffe9b0" stroke={OUT} strokeWidth="2" />
        </g>

        {/* ramp (drawn over the cradle lip) and light on the ground */}
        <ellipse cx="360" cy="638" rx="150" ry="34" fill={url('warm')} className="tm-spill" opacity={doorOpen ? 1 : 0} />
        <path d="M312 592 H408 L436 634 H284Z" fill={url('steel')} stroke={OUT} strokeWidth="3" strokeLinejoin="round" />
        {[606, 620].map((y) => (
          <path key={y} d={`M${312 - (y - 592) * 0.66} ${y} H${408 + (y - 592) * 0.66}`} stroke={OUT} strokeWidth="2" opacity=".5" />
        ))}
        <path d="M284 634 H436" stroke="#f2c14e" strokeWidth="5" strokeLinecap="round" />

        {/* roof */}
        <path d="M110 306 Q100 126 360 108 Q620 126 610 306 Q490 340 360 340 Q230 340 110 306Z" fill={url('roof')} stroke={OUT} strokeWidth="3.5" strokeLinejoin="round" />
        <path d="M110 306 Q230 340 360 340 Q490 340 610 306" fill="none" stroke="#f2c14e" strokeWidth="6" strokeLinecap="round" />
        <path d="M150 190 Q190 140 290 124" fill="none" stroke="#fff" strokeOpacity=".4" strokeWidth="5" strokeLinecap="round" />
        {/* swept fins */}
        <path d="M120 270 Q80 230 70 190 Q108 208 152 236Z" fill={url('dark')} stroke={OUT} strokeWidth="3" strokeLinejoin="round" />
        <path d="M600 270 Q640 230 650 190 Q612 208 568 236Z" fill={url('dark')} stroke={OUT} strokeWidth="3" strokeLinejoin="round" />

        {/* chronometer dial: a squashed disc with rotating rings */}
        <g transform="translate(360 222) scale(1 0.42)">
          <circle cx="0" cy="26" r="224" fill={OUT} opacity=".5" />
          <circle cx="0" cy="0" r="224" fill={url('dark')} stroke={OUT} strokeWidth="6" />
          <circle cx="0" cy="0" r="206" fill="none" stroke="#f2c14e" strokeWidth="5" />
          <g className="tm-spin" style={{ ['--s' as string]: '90s' }}>
            <circle r="186" fill="none" stroke={OUT} strokeWidth="26" />
            <circle r="186" fill="none" stroke="#f2c14e" strokeWidth="20" />
            <circle r="186" fill="none" stroke={OUT} strokeWidth="14" strokeDasharray="3 15" opacity=".7" />
            {ticks.map((a) => (
              <rect key={a} x="-7" y="-198" width="14" height="30" rx="4" fill="#ffe9b0" stroke={OUT} strokeWidth="3" transform={`rotate(${a})`} />
            ))}
          </g>
          <g className="tm-spin rev" style={{ ['--s' as string]: '50s' }}>
            <circle r="146" fill="none" stroke={OUT} strokeWidth="22" />
            <circle r="146" fill="none" stroke="#2f3891" strokeWidth="16" />
            <circle r="146" fill="none" stroke={glow} strokeWidth="8" strokeDasharray="30 18" strokeLinecap="round" />
          </g>
          <circle r="112" fill={url('dark')} stroke={OUT} strokeWidth="5" />
          <g className="tm-spin" style={{ ['--s' as string]: '28s' }}>
            {ticks.map((a) => (
              <rect key={a} x="-4" y="-104" width="8" height="18" rx="3" fill="#f2c14e" transform={`rotate(${a})`} />
            ))}
            <path d="M-6 0 V-84 L0 -98 L6 -84 V0Z" fill="#f2c14e" stroke={OUT} strokeWidth="3.5" strokeLinejoin="round" />
          </g>
          <g className="tm-spin" style={{ ['--s' as string]: '8s' }}>
            <path d="M-4 0 V-66 L0 -76 L4 -66 V0Z" fill={glow} stroke={OUT} strokeWidth="3" strokeLinejoin="round" />
          </g>
          <circle r="46" fill={url('glow')} className="tm-pulse" style={{ ['--s' as string]: '3s' }} />
          <circle r="18" fill="#fff" stroke={OUT} strokeWidth="4" />
        </g>
        {/* crown spire */}
        <path d="M352 118 L360 70 L368 118Z" fill={url('brass')} stroke={OUT} strokeWidth="3" strokeLinejoin="round" />
        <circle cx="360" cy="66" r="7" fill="#ff7a6b" stroke={OUT} strokeWidth="2.5" className="tm-beacon" />

        {/* thruster glow under the hull (strong while hovering) */}
        <g className="tm-thrust" opacity={hovering ? 1 : 0.25}>
          <ellipse cx="87" cy="604" rx="52" ry="14" fill={url('glow')} />
          <ellipse cx="633" cy="604" rx="52" ry="14" fill={url('glow')} />
          <ellipse cx="360" cy="612" rx="130" ry="20" fill={url('glow')} opacity=".7" />
        </g>
      </g>
    </svg>
  )
}
