import { memo } from 'react'

// Static cockpit art. Panes are cut out of the hull (evenodd) so the canvas behind shows through the glass.
// Only needles, LEDs and the idle hum animate (CSS transform/opacity, see cockpit.css).
const PANE_L = 'M 70 330 C 90 235 190 165 410 128 L 446 438 L 96 462 Z'
const PANE_R = 'M 1530 330 C 1510 235 1410 165 1190 128 L 1154 438 L 1504 462 Z'
const PANE_C = 'M 480 124 C 680 78 920 78 1120 124 L 1086 408 Q 800 432 514 408 Z'
const PANES = [PANE_L, PANE_C, PANE_R]
const HULL = `M0 0H1600V900H0Z ${PANES.join(' ')}`

const rivets: [number, number][] = [
  ...[170, 230, 290, 350, 410].flatMap((y, i): [number, number][] => [[438 + i * 8, y], [1162 - i * 8, y]]),
  ...[40, 120, 200, 280, 360, 440, 520, 600, 680, 760, 840, 920, 1000, 1080, 1160, 1240, 1320, 1400, 1480, 1560].map((x): [number, number] => [x, 22]),
  ...[40, 130, 220, 310, 400].map((x): [number, number] => [x, 470]),
  ...[1200, 1290, 1380, 1470, 1560].map((x): [number, number] => [x, 470]),
]

function Gauge({ cx, cy, r = 30, n }: { cx: number; cy: number; r?: number; n: number }) {
  const ticks = Array.from({ length: 9 }, (_, i) => {
    const a = ((-120 + i * 30) * Math.PI) / 180
    return `M${(Math.sin(a) * (r - 4)).toFixed(1)} ${(-Math.cos(a) * (r - 4)).toFixed(1)}L${(Math.sin(a) * (r - 9)).toFixed(1)} ${(-Math.cos(a) * (r - 9)).toFixed(1)}`
  }).join('')
  return (
    <g transform={`translate(${cx} ${cy})`}>
      <circle r={r + 6} fill="#6b4d10" />
      <circle r={r + 4} fill="url(#brassG)" />
      <circle r={r} fill="#090b26" stroke="#000" strokeOpacity=".6" />
      <path d={ticks} stroke="#f2c14e" strokeOpacity=".7" strokeWidth="1.6" strokeLinecap="round" />
      <g className="needle" style={{ animationDuration: `${3.4 + n * 0.9}s`, animationDelay: `${-n * 1.3}s` }}>
        <path d={`M-2.4 0L0 ${-(r - 7)}L2.4 0Z`} fill="#5ce1ff" stroke="#0b6a80" strokeWidth=".8" strokeLinejoin="round" />
      </g>
      <circle r="4.5" fill="url(#brassG)" stroke="#6b4d10" />
      <ellipse cx={-r * 0.25} cy={-r * 0.45} rx={r * 0.55} ry={r * 0.25} fill="#fff" opacity=".1" />
    </g>
  )
}

function Leds({ x, y, colors }: { x: number; y: number; colors: string[] }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      {colors.map((c, i) => (
        <g key={i} transform={`translate(${i * 22} 0)`}>
          <circle r="9" fill={c} opacity=".18" />
          <circle className="led" r="4.5" fill={c} stroke="#000" strokeOpacity=".5" style={{ animationDelay: `${-i * 0.7}s`, animationDuration: `${2.2 + (i % 3) * 0.8}s` }} />
        </g>
      ))}
    </g>
  )
}

function Panel({ x, mirror }: { x: number; mirror?: boolean }) {
  return (
    <g>
      <rect x={x} y="482" width="360" height="86" rx="10" fill="url(#panelG)" stroke="#05061c" strokeWidth="2" />
      <rect x={x + 4} y="486" width="352" height="78" rx="7" fill="none" stroke="#f2c14e" strokeOpacity=".28" />
      {mirror ? (
        <>
          <Gauge cx={x + 52} cy={526} n={3} />
          <Gauge cx={x + 138} cy={526} n={4} />
          <Leds x={x + 200} y={502} colors={['#ff8a7a', '#f2c14e', '#5ce1ff', '#5ce1ff']} />
          <path d={`M${x + 200} 530h128M${x + 200} 548h128`} stroke="#f2c14e" strokeOpacity=".25" strokeWidth="6" strokeLinecap="round" />
          <rect x={x + 232} y="525" width="12" height="10" rx="2" fill="#f2c14e" />
          <rect x={x + 290} y="543" width="12" height="10" rx="2" fill="#5ce1ff" />
        </>
      ) : (
        <>
          <Gauge cx={x + 52} cy={526} n={1} />
          <Gauge cx={x + 138} cy={526} n={2} r={26} />
          <Gauge cx={x + 218} cy={526} n={5} r={26} />
          <Leds x={x + 272} y={510} colors={['#5ce1ff', '#f2c14e', '#ff8a7a']} />
          <path d={`M${x + 266} 538h76`} stroke="#f2c14e" strokeOpacity=".25" strokeWidth="6" strokeLinecap="round" />
        </>
      )}
    </g>
  )
}

/** Night plaza seen through the glass; sits in its own layer so it can fade out at warp start. */
export const Skyline = memo(function Skyline() {
  const lit = [[150, 396], [210, 380], [560, 370], [690, 392], [940, 380], [1080, 402], [1300, 372], [1420, 392]]
  return (
    <svg className="absolute inset-0 h-full w-full" viewBox="0 0 1600 900" preserveAspectRatio="xMidYMid slice" aria-hidden>
      <defs>
        <linearGradient id="dusk" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#8a6bff" stopOpacity="0" />
          <stop offset=".7" stopColor="#c4688f" stopOpacity=".28" />
          <stop offset="1" stopColor="#ffb06b" stopOpacity=".5" />
        </linearGradient>
      </defs>
      <rect x="0" y="230" width="1600" height="240" fill="url(#dusk)" />
      <path
        d="M0 470V420H70V380H120V412H190V352L214 330L238 352V420H300V392H360V430H430V400H480V376H540V342H570V320H600V342H640V396H700V420H760V380L800 350L840 380V420H900V398H960V360H1010V330H1034V360H1070V410H1130V386H1190V424H1250V370H1300V344H1328V370H1370V408H1430V380H1490V424H1550V404H1600V470Z"
        fill="#0b0d2c"
        stroke="#05061c"
        strokeWidth="3"
      />
      <path d="M0 470V446C300 436 700 452 1000 440S1450 436 1600 448V470Z" fill="#12163f" />
      {lit.map(([x, y]) => (
        <g key={x}>
          <rect x={x} y={y} width="9" height="12" rx="1.5" fill="#ffd27a" opacity=".85" />
          <rect x={x + 22} y={y + 22} width="9" height="12" rx="1.5" fill="#ffd27a" opacity=".6" />
        </g>
      ))}
      {[260, 640, 1000, 1360].map((x) => (
        <g key={x}>
          <path d={`M${x} 446V408`} stroke="#05061c" strokeWidth="4" />
          <circle cx={x} cy="404" r="16" fill="#ffd27a" opacity=".22" />
          <circle cx={x} cy="404" r="5" fill="#ffe9a8" />
        </g>
      ))}
    </svg>
  )
})

export const Frame = memo(function Frame() {
  return (
    <svg className="absolute inset-0 h-full w-full" viewBox="0 0 1600 900" preserveAspectRatio="xMidYMid slice" aria-hidden>
      <defs>
        <linearGradient id="hullG" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#0a0c2b" />
          <stop offset=".55" stopColor="#151a4c" />
          <stop offset="1" stopColor="#0d1036" />
        </linearGradient>
        <linearGradient id="brassG" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#ffe9a8" />
          <stop offset=".45" stopColor="#f2c14e" />
          <stop offset="1" stopColor="#b88a22" />
        </linearGradient>
        <linearGradient id="panelG" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#222862" />
          <stop offset="1" stopColor="#12163f" />
        </linearGradient>
        <linearGradient id="sheen" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#fff" stopOpacity=".16" />
          <stop offset=".35" stopColor="#fff" stopOpacity=".02" />
          <stop offset=".7" stopColor="#fff" stopOpacity="0" />
          <stop offset="1" stopColor="#5ce1ff" stopOpacity=".1" />
        </linearGradient>
        <radialGradient id="vig" cx=".5" cy=".4" r=".75">
          <stop offset=".55" stopColor="#000" stopOpacity="0" />
          <stop offset="1" stopColor="#000" stopOpacity=".5" />
        </radialGradient>
        <symbol id="rivet" overflow="visible">
          <circle r="4" fill="url(#brassG)" stroke="#5a4008" strokeWidth="1" />
          <circle cx="-1.2" cy="-1.2" r="1.2" fill="#fff" opacity=".7" />
        </symbol>
        <clipPath id="glassClip"><path d={PANES.join(' ')} /></clipPath>
      </defs>

      <path d={HULL} fill="url(#hullG)" fillRule="evenodd" />
      <path d={HULL} fill="url(#vig)" fillRule="evenodd" />
      {/* panel seams */}
      <g fill="none" stroke="#f2c14e" strokeOpacity=".14" strokeWidth="2">
        <path d="M0 62C400 30 1200 30 1600 62" />
        <path d="M0 78C400 46 1200 46 1600 78" strokeOpacity=".08" />
        <path d="M446 128L430 0M1154 128L1170 0M514 408L500 470M1086 408L1100 470" />
        <path d="M0 470H1600" strokeOpacity=".3" />
      </g>
      {/* struts: brass plates */}
      <path d="M426 130L450 436L510 408L476 128Z" fill="#1d2262" stroke="#05061c" strokeWidth="2" />
      <path d="M1174 130L1150 436L1090 408L1124 128Z" fill="#1d2262" stroke="#05061c" strokeWidth="2" />

      {/* glass: sheen and edge glow, then trim */}
      <g>
        {PANES.map((d, i) => (
          <path key={i} d={d} fill="url(#sheen)" />
        ))}
        <g clipPath="url(#glassClip)" opacity=".5">
          <path d="M160 100L260 100L120 520L20 520Z" fill="#fff" opacity=".07" />
          <path d="M700 100L760 100L640 520L580 520Z" fill="#fff" opacity=".07" />
          <path d="M1260 100L1340 100L1200 520L1120 520Z" fill="#fff" opacity=".06" />
        </g>
      </g>
      {PANES.map((d, i) => (
        <g key={i} fill="none" strokeLinejoin="round">
          <path d={d} stroke="#5ce1ff" strokeOpacity=".35" strokeWidth="12" />
          <path d={d} stroke="#05061c" strokeWidth="11" />
          <path d={d} stroke="url(#brassG)" strokeWidth="6" />
          <path d={d} stroke="#fff" strokeOpacity=".5" strokeWidth="1.2" transform="translate(-1 -1)" />
        </g>
      ))}

      {/* sills */}
      <path d="M0 470H1600V490H0Z" fill="#0a0c2b" />
      <path d="M0 468H1600" stroke="url(#brassG)" strokeWidth="4" />
      <Panel x={30} />
      <Panel x={1210} mirror />
      {rivets.map(([x, y], i) => (
        <use key={i} href="#rivet" x={x} y={y} />
      ))}
    </svg>
  )
})
