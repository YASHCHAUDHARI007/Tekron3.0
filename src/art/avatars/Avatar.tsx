import { useEffect, useId, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { clamp, damp, useTick } from '../../engine/loop'
import type { AvatarId } from './meta'

// Chibi travellers (about 2.5 heads tall), drawn crisp with a dark outline and hard-edged cel shading.
// Three authored views: down (front), up (back) and right (profile); 'left' is the profile mirrored.
// Light comes from the upper left: every material has a highlight band, a base tone and a shade tone.

export const AVATAR_SIZE = { w: 200, h: 320 }
/** Ground point between the feet (or under Pip) in avatar units. */
export const AVATAR_ANCHOR = { x: 100, y: 296 }

export type Facing = 'down' | 'up' | 'left' | 'right'
export type AvatarMotion = { moving: number; facing?: Facing; cheer?: number }

type Pal = { main: string; dark: string; trim: string }
export const OUTFITS: Record<AvatarId, { name: string; colors: Pal }[]> = {
  nova: [
    { name: 'Flight blue', colors: { main: '#3b66e0', dark: '#1f3a95', trim: '#f1eadb' } },
    { name: 'Sunset', colors: { main: '#e8703a', dark: '#a23d1c', trim: '#ffe3b0' } },
    { name: 'Night shift', colors: { main: '#2f3566', dark: '#171a43', trim: '#9aa6e6' } },
  ],
  rook: [
    { name: 'Workshop orange', colors: { main: '#d9822b', dark: '#8e4b12', trim: '#46557c' } },
    { name: 'Foundry green', colors: { main: '#3f8f6b', dark: '#1f5a43', trim: '#e6d9b8' } },
    { name: 'Night shift', colors: { main: '#5b4a8a', dark: '#2e2455', trim: '#2f4a6b' } },
  ],
  sable: [
    { name: 'Plum coat', colors: { main: '#7a4fb0', dark: '#43276e', trim: '#e9c6ff' } },
    { name: 'Sand coat', colors: { main: '#c9a46a', dark: '#8a6a38', trim: '#3b3560' } },
    { name: 'Night shift', colors: { main: '#2c3e5e', dark: '#142038', trim: '#7fb4d8' } },
  ],
  pip: [
    { name: 'Pearl', colors: { main: '#e9e6f5', dark: '#9a98c4', trim: '#5b5fa8' } },
    { name: 'Copper', colors: { main: '#e0a070', dark: '#99572c', trim: '#4a3a66' } },
    { name: 'Night shift', colors: { main: '#4a50a0', dark: '#242a66', trim: '#a9b2f0' } },
  ],
}

const SKIN: Record<string, string> = { rook: '#c58a5a', sable: '#e2ad88' }
const HAIR: Record<string, string> = { rook: '#2f1d14', sable: '#241a3d' }
const IRIS: Record<string, string> = { rook: '#7a4a2a' }

const rgb = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16))
const mix = (a: string, b: string, t: number) => {
  const A = rgb(a)
  const B = rgb(b)
  return '#' + A.map((v, i) => Math.round(v + (B[i] - v) * t).toString(16).padStart(2, '0')).join('')
}
const lighten = (c: string, t: number) => mix(c, '#ffffff', t)

type View = 'down' | 'up' | 'right'
type Art = { back?: ReactNode; legL: ReactNode; legR: ReactNode; torso: ReactNode; head: ReactNode; armL: ReactNode; armR: ReactNode; front?: ReactNode }
type C = { f: (m: string) => string; o: Record<string, string>; accent: string; id: string }

// ---------- drawing helpers ----------
const SW = 2.4
const SHADE = '#120a2e'
const sh = (c: C, m: string) => ({ fill: c.f(m), stroke: c.o[m], strokeWidth: SW, strokeLinejoin: 'round' as const })
const R = (c: C, m: string, x: number, y: number, w: number, h: number, rx: number, far?: boolean) => (
  <>
    <rect x={x} y={y} width={w} height={h} rx={rx} {...sh(c, m)} />
    {far && <rect x={x} y={y} width={w} height={h} rx={rx} fill={SHADE} opacity=".3" />}
  </>
)
const E = (c: C, m: string, cx: number, cy: number, rx: number, ry: number) => <ellipse cx={cx} cy={cy} rx={rx} ry={ry} {...sh(c, m)} />
const Ci = (c: C, m: string, cx: number, cy: number, r: number) => <circle cx={cx} cy={cy} r={r} {...sh(c, m)} />
const Pa = (c: C, m: string, d: string) => <path d={d} {...sh(c, m)} />
const line = (d: string, stroke: string, w = 2.4) => <path d={d} fill="none" stroke={stroke} strokeWidth={w} strokeLinecap="round" />
const INK = '#1a1230'

function EyeF({ x, y, iris }: { x: number; y: number; iris: string }) {
  return (
    <>
      <ellipse cx={x} cy={y} rx="9.5" ry="12.5" fill={iris} stroke={INK} strokeWidth="2" />
      <ellipse cx={x} cy={y + 1} rx="6" ry="9" fill={INK} />
      <circle cx={x - 3.2} cy={y - 4} r="3.6" fill="#fff" />
      <circle cx={x + 3} cy={y + 5} r="1.7" fill="#fff" />
    </>
  )
}
function EyeS({ x, y, iris }: { x: number; y: number; iris: string }) {
  return (
    <>
      <ellipse cx={x} cy={y} rx="8" ry="12.5" fill={iris} stroke={INK} strokeWidth="2" />
      <ellipse cx={x + 1.5} cy={y + 1} rx="5" ry="9" fill={INK} />
      <circle cx={x - 1} cy={y - 4} r="3.4" fill="#fff" />
      <circle cx={x + 3.5} cy={y + 5} r="1.6" fill="#fff" />
    </>
  )
}
const eye = (cy: number, x: number, children: ReactNode) => (
  <g data-p="eye" style={{ transformOrigin: `${x}px ${cy}px` }}>
    {children}
  </g>
)

// shared limbs
function arm(c: C, x: number, upper: string, lower: string, hand: string, cuff?: string, far?: boolean, extra?: ReactNode) {
  return (
    <g>
      {Ci(c, hand, x + 9, 208, 8.5)}
      {R(c, lower, x, 174, 18, 32, 9, far)}
      {R(c, upper, x, 150, 18, 34, 9, far)}
      {cuff && R(c, cuff, x - 1, 174, 20, 7, 3, far)}
      {extra}
    </g>
  )
}
const legsFront = (c: C, pants: string, boot: string, extra?: ReactNode) => ({
  legL: (
    <g>
      {R(c, pants, 78, 218, 20, 62, 7)}
      {R(c, boot, 74, 274, 26, 22, 9)}
      {extra}
    </g>
  ),
  legR: (
    <g>
      {R(c, pants, 102, 218, 20, 62, 7)}
      {R(c, boot, 100, 274, 26, 22, 9)}
      {extra && <g transform="translate(24 0)">{extra}</g>}
    </g>
  ),
})
const legsSide = (c: C, pants: string, boot: string) => ({
  legL: (
    <g>
      {R(c, pants, 87, 218, 26, 62, 9, true)}
      {R(c, boot, 88, 274, 38, 22, 10, true)}
    </g>
  ),
  legR: (
    <g>
      {R(c, pants, 87, 218, 26, 62, 9)}
      {R(c, boot, 88, 274, 38, 22, 10)}
    </g>
  ),
})

// ---------- NOVA: time pilot ----------
function nova(c: C): Record<View, Art> {
  const a = c.accent
  const lights = (xs: number[], y: number) => xs.map((x, i) => <circle key={x} cx={x} cy={y} r="2.5" fill={i === 0 ? a : i === 1 ? '#ff7a6b' : '#6ff0b0'} />)
  const antenna = (x: number) => (
    <g>
      {line(`M${x} 56 L${x} 38`, c.o.metal, 4)}
      {Ci(c, 'acc', x, 34, 5.5)}
    </g>
  )
  const stripe = (x: number) => R(c, 'trim', x, 244, 20, 7, 2)
  const fl = legsFront(c, 'main', 'dark', stripe(78))
  const down: Art = {
    legL: fl.legL,
    legR: fl.legR,
    torso: (
      <g>
        {R(c, 'main', 70, 146, 60, 78, 17)}
        {R(c, 'trim', 88, 160, 24, 28, 7)}
        {lights([94.5, 100, 105.5], 169)}
        {R(c, 'dark', 93, 177, 14, 6, 3)}
        {R(c, 'dark', 70, 208, 60, 12, 4)}
        {R(c, 'brass', 94, 209, 12, 10, 3)}
        {E(c, 'dark', 100, 148, 27, 8)}
      </g>
    ),
    head: (
      <g>
        {Ci(c, 'dark', 47, 102, 10)}
        {Ci(c, 'dark', 153, 102, 10)}
        {Ci(c, 'acc', 47, 102, 4)}
        {Ci(c, 'acc', 153, 102, 4)}
        {antenna(100)}
        {E(c, 'trim', 100, 100, 53, 50)}
        {R(c, 'dark', 56, 80, 88, 52, 24)}
        {R(c, 'acc', 62, 86, 76, 40, 19)}
        {eye(108, 100, (
          <>
            <ellipse cx="84" cy="108" rx="6.5" ry="10" fill={INK} />
            <ellipse cx="116" cy="108" rx="6.5" ry="10" fill={INK} />
            <circle cx="82" cy="103" r="2.4" fill="#fff" />
            <circle cx="114" cy="103" r="2.4" fill="#fff" />
          </>
        ))}
        {line('M68 96 Q78 90 94 91', '#fff', 3)}
        {line('M54 82 Q60 62 84 55', '#fff', 3)}
      </g>
    ),
    armL: arm(c, 52, 'main', 'main', 'trim', 'trim', false, <>{E(c, 'trim', 61, 154, 14, 10)}</>),
    armR: arm(c, 130, 'main', 'main', 'trim', 'trim', false, <>{E(c, 'trim', 139, 154, 14, 10)}{R(c, 'dark', 128, 184, 22, 14, 4)}{R(c, 'acc', 132, 187, 14, 8, 2)}</>),
  }
  const up: Art = {
    legL: fl.legL,
    legR: fl.legR,
    torso: (
      <g>
        {R(c, 'main', 70, 146, 60, 78, 17)}
        {R(c, 'dark', 70, 208, 60, 12, 4)}
        {R(c, 'dark', 76, 152, 48, 60, 12)}
        {R(c, 'acc', 95, 162, 10, 38, 4)}
        {E(c, 'dark', 100, 148, 27, 8)}
      </g>
    ),
    head: (
      <g>
        {Ci(c, 'dark', 47, 102, 10)}
        {Ci(c, 'dark', 153, 102, 10)}
        {antenna(100)}
        {E(c, 'trim', 100, 100, 53, 50)}
        {R(c, 'dark', 92, 55, 16, 76, 7)}
        {line('M64 96 Q70 76 84 66', '#fff', 3)}
      </g>
    ),
    armL: down.armL,
    armR: arm(c, 130, 'main', 'main', 'trim', 'trim', false, <>{E(c, 'trim', 139, 154, 14, 10)}</>),
  }
  const sl = legsSide(c, 'main', 'dark')
  const right: Art = {
    back: (
      <g>
        {R(c, 'dark', 62, 152, 24, 58, 10)}
        {R(c, 'acc', 68, 162, 7, 30, 3)}
      </g>
    ),
    legL: sl.legL,
    legR: sl.legR,
    torso: (
      <g>
        {R(c, 'main', 73, 146, 54, 78, 18)}
        {R(c, 'trim', 96, 160, 22, 26, 7)}
        {lights([103, 111], 169)}
        {R(c, 'dark', 73, 208, 54, 12, 4)}
        {R(c, 'brass', 96, 209, 11, 10, 3)}
        {E(c, 'dark', 102, 148, 22, 8)}
      </g>
    ),
    head: (
      <g>
        {antenna(86)}
        {E(c, 'trim', 100, 100, 50, 50)}
        {R(c, 'dark', 96, 80, 54, 52, 24)}
        {R(c, 'acc', 101, 86, 44, 40, 19)}
        {eye(108, 126, (
          <>
            <ellipse cx="127" cy="108" rx="6" ry="10" fill={INK} />
            <circle cx="125" cy="103" r="2.4" fill="#fff" />
          </>
        ))}
        {line('M104 96 Q112 90 128 91', '#fff', 3)}
        {Ci(c, 'dark', 84, 102, 12)}
        {Ci(c, 'acc', 84, 102, 4.5)}
        {line('M56 84 Q62 62 84 55', '#fff', 3)}
      </g>
    ),
    armL: arm(c, 91, 'dark', 'dark', 'trim', 'trim', true),
    armR: arm(c, 91, 'main', 'main', 'trim', 'trim', false, <>{E(c, 'trim', 100, 154, 14, 10)}{R(c, 'dark', 89, 184, 22, 14, 4)}{R(c, 'acc', 93, 187, 14, 8, 2)}</>),
  }
  return { down, up, right }
}

// ---------- ROOK: engineer ----------
function rook(c: C): Record<View, Art> {
  const antenna = (
    <g>
      {R(c, 'dark', 46, 152, 32, 64, 10)}
      {line('M54 156 Q38 140 42 120', c.o.metal, 3.5)}
      <circle cx="42" cy="116" r="18" fill={c.f('glow')} data-p="glow" />
      {Ci(c, 'acc', 42, 116, 5.5)}
    </g>
  )
  const wrench = (x: number) => (
    <g transform={`rotate(-14 ${x} 222)`}>
      {R(c, 'metal', x - 3, 214, 7, 32, 3.5)}
      {Pa(c, 'metal', `M${x - 8} 216 L${x - 8} 207 Q${x - 8} 200 ${x} 200 Q${x + 8} 200 ${x + 8} 207 L${x + 8} 216 L${x + 4} 216 L${x + 4} 208 L${x - 4} 208 L${x - 4} 216Z`)}
    </g>
  )
  const blush = <ellipse cx="66" cy="124" rx="9" ry="5" fill="#ff7a6b" opacity=".22" />
  const fl = legsFront(c, 'main', 'leather')
  const sleeves = (x: number, far?: boolean) => arm(c, x, 'trim', 'skin', 'skin', 'main', far)
  const down: Art = {
    back: antenna,
    legL: fl.legL,
    legR: fl.legR,
    torso: (
      <g>
        {R(c, 'trim', 70, 146, 60, 78, 17)}
        {R(c, 'main', 78, 172, 44, 52, 10)}
        {R(c, 'main', 80, 150, 11, 30, 5)}
        {R(c, 'main', 109, 150, 11, 30, 5)}
        {Ci(c, 'brass', 85, 177, 2.8)}
        {Ci(c, 'brass', 115, 177, 2.8)}
        {R(c, 'dark', 90, 190, 20, 14, 4)}
        {R(c, 'leather', 70, 214, 60, 10, 3)}
        {R(c, 'brass', 94, 214, 12, 10, 2)}
        {wrench(122)}
      </g>
    ),
    head: (
      <g>
        {Ci(c, 'skin', 49, 110, 8.5)}
        {Ci(c, 'skin', 151, 110, 8.5)}
        {E(c, 'skin', 100, 104, 50, 46)}
        {Pa(c, 'hair', 'M49 98 Q40 52 100 50 Q160 52 151 98 Q140 78 100 78 Q60 78 49 98Z')}
        {R(c, 'leather', 50, 64, 100, 11, 5)}
        {Ci(c, 'brass', 74, 70, 15)}
        {Ci(c, 'acc', 74, 70, 10.5)}
        {Ci(c, 'brass', 126, 70, 15)}
        {Ci(c, 'acc', 126, 70, 10.5)}
        {line('M69 65 Q73 62 78 63', '#fff', 2.4)}
        {line('M121 65 Q125 62 130 63', '#fff', 2.4)}
        {eye(113, 100, (<><EyeF x={80} y={113} iris={IRIS.rook} /><EyeF x={120} y={113} iris={IRIS.rook} /></>))}
        {line('M68 96 Q80 90 92 95', c.o.hair, 3)}
        {line('M108 95 Q120 90 132 96', c.o.hair, 3)}
        {line('M92 132 Q100 140 108 132', INK, 2.4)}
        {blush}
        <ellipse cx="134" cy="124" rx="9" ry="5" fill="#ff7a6b" opacity=".22" />
      </g>
    ),
    armL: sleeves(52),
    armR: sleeves(130),
  }
  const up: Art = {
    back: antenna,
    legL: fl.legL,
    legR: fl.legR,
    torso: (
      <g>
        {R(c, 'trim', 70, 146, 60, 78, 17)}
        {R(c, 'leather', 70, 214, 60, 10, 3)}
        {R(c, 'dark', 64, 150, 72, 66, 14)}
        {R(c, 'main', 68, 150, 64, 28, 10)}
        {R(c, 'brass', 94, 170, 12, 10, 2)}
        {R(c, 'metal', 112, 138, 6, 18, 3)}
      </g>
    ),
    head: (
      <g>
        {Ci(c, 'skin', 49, 110, 8.5)}
        {Ci(c, 'skin', 151, 110, 8.5)}
        {E(c, 'hair', 100, 102, 52, 48)}
        {R(c, 'leather', 49, 78, 102, 11, 5)}
        {Ci(c, 'brass', 100, 83, 5.5)}
        {line('M70 70 Q80 60 96 58', '#fff', 3)}
      </g>
    ),
    armL: sleeves(52),
    armR: sleeves(130),
  }
  const sl = legsSide(c, 'main', 'leather')
  const right: Art = {
    back: (
      <g>
        {R(c, 'dark', 56, 150, 30, 64, 10)}
        {R(c, 'main', 58, 150, 26, 26, 8)}
        {line('M62 154 Q48 140 52 120', c.o.metal, 3.5)}
        <circle cx="52" cy="116" r="18" fill={c.f('glow')} data-p="glow" />
        {Ci(c, 'acc', 52, 116, 5.5)}
      </g>
    ),
    legL: sl.legL,
    legR: sl.legR,
    torso: (
      <g>
        {R(c, 'trim', 73, 146, 54, 78, 18)}
        {R(c, 'main', 84, 172, 38, 52, 10)}
        {R(c, 'main', 98, 150, 11, 30, 5)}
        {Ci(c, 'brass', 103, 177, 2.8)}
        {R(c, 'leather', 73, 214, 54, 10, 3)}
        {R(c, 'brass', 98, 214, 11, 10, 2)}
        {wrench(114)}
      </g>
    ),
    head: (
      <g>
        {Ci(c, 'skin', 96, 110, 8.5)}
        {E(c, 'skin', 102, 104, 48, 46)}
        {Pa(c, 'skin', 'M146 106 Q160 114 146 124Z')}
        {Pa(c, 'hair', 'M52 100 Q42 54 100 50 Q154 52 150 90 Q132 76 100 78 Q66 80 52 100Z')}
        {R(c, 'leather', 54, 64, 96, 11, 5)}
        {Ci(c, 'brass', 112, 70, 15)}
        {Ci(c, 'acc', 112, 70, 10.5)}
        {line('M107 65 Q111 62 116 63', '#fff', 2.4)}
        {eye(113, 126, <EyeS x={126} y={113} iris={IRIS.rook} />)}
        {line('M114 96 Q126 90 138 96', c.o.hair, 3)}
        {line('M128 134 Q138 138 146 131', INK, 2.4)}
        <ellipse cx="116" cy="124" rx="8" ry="4.5" fill="#ff7a6b" opacity=".22" />
      </g>
    ),
    armL: sleeves(91, true),
    armR: sleeves(91),
  }
  return { down, up, right }
}

// ---------- SABLE: coder and scholar ----------
function sable(c: C): Art2 {
  const a = c.accent
  const tablet = (
    <g data-p="extra">
      <circle cx="172" cy="176" r="42" fill={c.f('glow')} />
      <g transform="rotate(-8 172 176)">
        {R(c, 'dark', 150, 146, 44, 60, 7)}
        <rect x="155" y="151" width="34" height="50" rx="3.5" fill={a} opacity=".92" />
        <rect x="159" y="157" width="20" height="3.5" rx="1.7" fill="#fff" opacity=".85" />
        <rect x="159" y="165" width="26" height="3.5" rx="1.7" fill="#fff" opacity=".55" />
        <rect x="159" y="173" width="16" height="3.5" rx="1.7" fill="#fff" opacity=".55" />
        <rect x="159" y="183" width="24" height="12" rx="3" fill="#fff" opacity=".3" />
      </g>
    </g>
  )
  const coatF = 'M70 152 Q100 142 130 152 L142 252 Q100 268 58 252Z'
  const hem = line('M60 250 Q100 266 140 250', c.o.trim, 5)
  const glasses = (
    <>
      <circle cx="80" cy="113" r="16" fill={a} fillOpacity=".15" stroke={c.o.brass} strokeWidth="2.6" />
      <circle cx="120" cy="113" r="16" fill={a} fillOpacity=".15" stroke={c.o.brass} strokeWidth="2.6" />
      {line('M96 112 L104 112', c.o.brass, 2.6)}
    </>
  )
  const fl = legsFront(c, 'dark', 'leather')
  const coatArm = (x: number, far?: boolean) => arm(c, x, 'main', 'main', 'skin', 'trim', far)
  const down: Art = {
    legL: fl.legL,
    legR: fl.legR,
    torso: (
      <g>
        {Pa(c, 'main', coatF)}
        {line('M100 150 L102 258', c.o.main, 2.4)}
        {Ci(c, 'brass', 106, 184, 3)}
        {Ci(c, 'brass', 106, 208, 3)}
        {hem}
        {line('M76 154 L122 236', c.o.leather, 9)}
        {line('M76 154 L122 236', c.f('leather'), 5.5)}
        {R(c, 'leather', 112, 224, 28, 26, 6)}
        {Ci(c, 'brass', 126, 238, 3)}
        {Pa(c, 'trim', 'M62 148 Q100 170 138 148 Q142 168 100 174 Q58 168 62 148Z')}
        {R(c, 'trim', 86, 164, 16, 42, 7)}
      </g>
    ),
    head: (
      <g>
        {E(c, 'main', 100, 100, 60, 56)}
        {E(c, 'dark', 100, 106, 54, 50)}
        {E(c, 'skin', 100, 108, 45, 42)}
        {Pa(c, 'hair', 'M54 108 Q50 58 100 56 Q150 58 146 108 Q138 88 120 84 Q100 94 80 84 Q62 88 54 108Z')}
        {glasses}
        {eye(113, 100, (<><EyeF x={80} y={113} iris={a} /><EyeF x={120} y={113} iris={a} /></>))}
        {line('M92 133 Q100 140 108 133', INK, 2.4)}
        <ellipse cx="66" cy="128" rx="8" ry="4.5" fill="#ff7a6b" opacity=".25" />
        <ellipse cx="134" cy="128" rx="8" ry="4.5" fill="#ff7a6b" opacity=".25" />
        {line('M48 112 Q42 70 70 56', c.o.trim, 3.5)}
        {line('M152 112 Q158 70 130 56', c.o.trim, 3.5)}
      </g>
    ),
    armL: coatArm(52),
    armR: coatArm(130),
    front: tablet,
  }
  const up: Art = {
    legL: fl.legL,
    legR: fl.legR,
    torso: (
      <g>
        {Pa(c, 'main', coatF)}
        {line('M100 168 L100 256', c.o.main, 2.4)}
        {line('M100 168 Q92 190 100 214', c.o.main, 2.4)}
        {hem}
        {Pa(c, 'trim', 'M62 148 Q100 164 138 148 Q140 160 100 168 Q60 160 62 148Z')}
      </g>
    ),
    head: (
      <g>
        {E(c, 'main', 100, 100, 60, 56)}
        {line('M100 46 Q94 100 100 150', c.o.main, 2.4)}
        {Pa(c, 'hair', 'M70 128 Q100 150 130 128 Q124 142 100 148 Q76 142 70 128Z')}
        {line('M48 112 Q42 70 70 56', c.o.trim, 3.5)}
        {line('M152 112 Q158 70 130 56', c.o.trim, 3.5)}
      </g>
    ),
    armL: down.armL,
    armR: down.armR,
    front: tablet,
  }
  const sl = legsSide(c, 'dark', 'leather')
  const right: Art = {
    back: (
      <g>
        {Pa(c, 'dark', 'M80 160 Q58 220 54 258 Q82 264 108 252Z')}
        {Pa(c, 'trim', 'M84 152 Q56 160 46 198 Q60 190 68 188 Q80 178 92 168Z')}
      </g>
    ),
    legL: sl.legL,
    legR: sl.legR,
    torso: (
      <g>
        {Pa(c, 'main', 'M80 152 Q100 144 120 152 L132 252 Q100 264 68 252Z')}
        {line('M70 250 Q100 262 130 250', c.o.trim, 5)}
        {line('M106 154 L106 254', c.o.main, 2.4)}
        {line('M84 156 L116 228', c.o.leather, 9)}
        {line('M84 156 L116 228', c.f('leather'), 5.5)}
        {R(c, 'leather', 98, 218, 28, 28, 6)}
        {Ci(c, 'brass', 112, 232, 3)}
        {Pa(c, 'trim', 'M72 148 Q100 170 128 148 Q132 164 100 172 Q68 164 72 148Z')}
      </g>
    ),
    head: (
      <g>
        {E(c, 'main', 94, 100, 56, 56)}
        {E(c, 'dark', 98, 106, 50, 50)}
        {E(c, 'skin', 108, 108, 40, 42)}
        {Pa(c, 'skin', 'M146 110 Q158 118 146 126Z')}
        {Pa(c, 'hair', 'M60 108 Q56 58 104 56 Q146 58 146 96 Q132 84 114 84 Q98 92 82 86 Q66 90 60 108Z')}
        <circle cx="124" cy="113" r="15" fill={a} fillOpacity=".15" stroke={c.o.brass} strokeWidth="2.6" />
        {eye(113, 124, <EyeS x={124} y={113} iris={a} />)}
        {line('M126 134 Q136 138 144 132', INK, 2.4)}
        <ellipse cx="114" cy="126" rx="8" ry="4.5" fill="#ff7a6b" opacity=".25" />
        {line('M46 112 Q40 70 66 56', c.o.trim, 3.5)}
      </g>
    ),
    armL: coatArm(91, true),
    armR: coatArm(91),
    front: tablet,
  }
  return { down, up, right }
}
type Art2 = Record<View, Art>

// ---------- defs ----------
function Defs({ u, p, accent, id }: { u: string; p: Pal; accent: string; id: string }) {
  const cel = (n: string, base: string, pos = 0.66) => {
    const hi = lighten(base, 0.32)
    const sd = mix(base, '#1a1040', 0.32)
    return (
      <linearGradient key={n} id={`${u}-${n}`} x1="0" y1="0" x2="1" y2="0.6">
        <stop offset="0" stopColor={hi} />
        <stop offset="0.16" stopColor={hi} />
        <stop offset="0.16" stopColor={base} />
        <stop offset={pos} stopColor={base} />
        <stop offset={pos} stopColor={sd} />
        <stop offset="1" stopColor={sd} />
      </linearGradient>
    )
  }
  return (
    <defs>
      {cel('main', p.main)}
      {cel('dark', p.dark)}
      {cel('trim', p.trim)}
      {cel('skin', SKIN[id] ?? '#e2ad88', 0.78)}
      {cel('hair', HAIR[id] ?? '#2a2030')}
      {cel('metal', '#b9bdd8')}
      {cel('brass', '#f2c14e')}
      {cel('leather', '#7a4d2e')}
      {cel('acc', accent)}
      <radialGradient id={`${u}-glow`}>
        <stop offset="0" stopColor={accent} stopOpacity=".55" />
        <stop offset="1" stopColor={accent} stopOpacity="0" />
      </radialGradient>
      <radialGradient id={`${u}-shadow`}>
        <stop offset="0" stopColor="#05061a" stopOpacity=".5" />
        <stop offset="1" stopColor="#05061a" stopOpacity="0" />
      </radialGradient>
      <linearGradient id={`${u}-beam`} x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stopColor={accent} stopOpacity=".5" />
        <stop offset="1" stopColor={accent} stopOpacity="0" />
      </linearGradient>
    </defs>
  )
}

// ---------- PIP: hover bot ----------
function pip(c: C, view: View): ReactNode {
  const a = c.accent
  const arms = (xl: number, xr: number | null) => (
    <>
      <g data-p="armL" style={{ transformOrigin: `${xl + 8}px 176px` }}>
        {R(c, 'dark', xl, 172, 16, 40, 8)}
        {Ci(c, 'trim', xl + 8, 214, 8)}
      </g>
      {xr !== null && (
        <g data-p="armR" style={{ transformOrigin: `${xr + 8}px 176px` }}>
          {R(c, 'main', xr, 172, 16, 40, 8)}
          {Ci(c, 'trim', xr + 8, 214, 8)}
        </g>
      )}
    </>
  )
  const body = (rx: number) => E(c, 'main', 100, 180, rx, 58)
  const cap = (x: number) => (
    <g data-p="head" style={{ transformOrigin: `${x}px 126px` }}>
      {line(`M${x} 126 L${x + 4} 100`, c.o.metal, 3.5)}
      <circle cx={x + 4} cy="96" r="15" fill={c.f('glow')} data-p="glow" />
      {Ci(c, 'acc', x + 4, 96, 5.5)}
      {E(c, 'trim', x, 128, 28, 10)}
    </g>
  )
  return (
    <g data-p="root" style={{ transformOrigin: '100px 200px' }}>
      <path d="M78 258 L122 258 L134 296 L66 296Z" fill={c.f('beam')} opacity=".5" />
      <g data-p="thruster" style={{ transformOrigin: '100px 252px' }}>
        {E(c, 'dark', 100, 252, 34, 11)}
        <ellipse cx="100" cy="254" rx="25" ry="7" fill={c.f('acc')} />
        <ellipse cx="100" cy="255" rx="14" ry="3.6" fill="#fff" opacity=".7" />
      </g>
      {view === 'down' && (
        <>
          {arms(26, 158)}
          <g data-p="torso" style={{ transformOrigin: '100px 240px' }}>
            {body(66)}
            {line('M44 214 Q100 240 156 214', c.o.main, 2.4)}
            {R(c, 'dark', 52, 140, 96, 68, 34)}
            {eye(176, 100, (
              <g data-p="pupil">
                <circle cx="100" cy="176" r="25" fill={c.f('acc')} stroke={c.o.acc} strokeWidth="2" />
                <circle cx="100" cy="176" r="12" fill={INK} />
                <circle cx="94" cy="169" r="4.5" fill="#fff" />
                <circle cx="106" cy="183" r="2" fill="#fff" />
              </g>
            ))}
            <circle cx="64" cy="200" r="3.5" fill={a} />
            <circle cx="136" cy="200" r="3.5" fill={a} />
          </g>
          {cap(100)}
        </>
      )}
      {view === 'right' && (
        <>
          {arms(30, null)}
          <g data-p="torso" style={{ transformOrigin: '100px 240px' }}>
            {Pa(c, 'dark', 'M48 150 Q30 170 40 204 Q56 214 64 196 Q60 170 66 146Z')}
            {body(62)}
            {R(c, 'dark', 86, 142, 70, 64, 32)}
            {eye(176, 126, (
              <g data-p="pupil">
                <circle cx="126" cy="176" r="23" fill={c.f('acc')} stroke={c.o.acc} strokeWidth="2" />
                <circle cx="129" cy="177" r="11" fill={INK} />
                <circle cx="123" cy="170" r="4.2" fill="#fff" />
                <circle cx="133" cy="183" r="2" fill="#fff" />
              </g>
            ))}
          </g>
          <g data-p="armR" style={{ transformOrigin: '70px 176px' }}>
            {R(c, 'main', 62, 172, 16, 40, 8)}
            {Ci(c, 'trim', 70, 214, 8)}
          </g>
          {cap(92)}
        </>
      )}
      {view === 'up' && (
        <>
          {arms(26, 158)}
          <g data-p="torso" style={{ transformOrigin: '100px 240px' }}>
            {body(66)}
            {line('M44 214 Q100 240 156 214', c.o.main, 2.4)}
            {R(c, 'dark', 70, 150, 60, 52, 16)}
            <rect x="80" y="160" width="40" height="5" rx="2.5" fill={a} />
            <rect x="80" y="172" width="40" height="5" rx="2.5" fill={a} opacity=".7" />
            <rect x="80" y="184" width="40" height="5" rx="2.5" fill={a} opacity=".45" />
          </g>
          {cap(100)}
        </>
      )}
    </g>
  )
}

// ---------- component ----------
type Props = {
  id: AvatarId | string
  accent: string
  outfit: number
  motion?: AvatarMotion
  className?: string
  style?: CSSProperties
  title?: string
}

const PIV = {
  fb: { legL: '88px 220px', legR: '112px 220px', armL: '61px 156px', armR: '139px 156px' },
  side: { legL: '101px 220px', legR: '101px 220px', armL: '100px 157px', armR: '100px 157px' },
}
const BACK_PIVOT: Record<string, string> = { nova: '74px 160px', rook: '56px 156px', sable: '90px 150px' }
const BACK_SIGN: Record<string, number> = { nova: 0, rook: -1, sable: 1 }
const VIEWS: View[] = ['down', 'up', 'right']
const PORTRAIT_BOX: Record<string, string> = { nova: '24 36 152 152', rook: '20 36 160 152', sable: '20 36 160 152', pip: '14 84 172 172' }

type Parts = Record<string, SVGGElement | undefined>

function Base({ id, accent, outfit, motion, className, style, title, portrait }: Props & { portrait?: boolean }) {
  const aid = (id in OUTFITS ? id : 'nova') as AvatarId
  const uid = useId().replace(/:/g, '')
  const pal = OUTFITS[aid][clamp(outfit, 0, 2)].colors
  const root = useRef<SVGSVGElement>(null)
  const parts = useRef<Record<string, Parts>>({})
  const [seed] = useState(() => Math.random() * 6)
  const st = useRef({ mv: 0, phase: 0, flip: 1, cheer: 0, blink: 0, next: 2.2, seed, view: 'down' as View })
  const reduced = useRef(false)
  useEffect(() => {
    const mq = matchMedia('(prefers-reduced-motion: reduce)')
    const on = () => (reduced.current = mq.matches)
    on()
    mq.addEventListener('change', on)
    return () => mq.removeEventListener('change', on)
  }, [])

  const c: C = useMemo(() => {
    const base: Record<string, string> = {
      main: pal.main, dark: pal.dark, trim: pal.trim, skin: SKIN[aid] ?? '#e2ad88', hair: HAIR[aid] ?? '#2a2030',
      metal: '#b9bdd8', brass: '#f2c14e', leather: '#7a4d2e', acc: accent,
    }
    const o: Record<string, string> = {}
    for (const k in base) o[k] = mix(base[k], '#120a2e', 0.6)
    return { f: (m: string) => `url(#${uid}-${m})`, o, accent, id: aid }
  }, [uid, accent, pal, aid])
  const art = useMemo(() => (aid === 'nova' ? nova(c) : aid === 'rook' ? rook(c) : aid === 'sable' ? sable(c) : null), [aid, c])

  // Collect the named part groups per view after each render.
  useEffect(() => {
    const map: Record<string, Parts> = {}
    root.current?.querySelectorAll<SVGGElement>('[data-view]').forEach((v) => {
      const m: Parts = { self: v }
      v.querySelectorAll<SVGGElement>('[data-p]').forEach((el) => (m[el.dataset.p!] = el))
      map[v.dataset.view!] = m
    })
    parts.current = map
  })

  useTick((dt, t) => {
    const s = st.current
    const rm = reduced.current
    const fk: Facing = portrait ? 'down' : (motion?.facing ?? 'down')
    const view: View = fk === 'left' || fk === 'right' ? 'right' : fk
    if (view !== s.view) {
      for (const v of VIEWS) {
        const el = parts.current[v]?.self
        if (el) el.style.display = v === view ? '' : 'none'
      }
      s.view = view
    }
    const P = parts.current[view]
    if (!P) return
    const set = (k: string, v: string) => {
      const el = P[k]
      if (el) el.style.transform = v
    }
    const mv = (s.mv = damp(s.mv, rm ? 0 : clamp(motion?.moving ?? 0, 0, 1), 9, dt))
    const ch = (s.cheer = damp(s.cheer, rm ? 0 : clamp(motion?.cheer ?? 0, 0, 1), 12, dt))
    s.flip = damp(s.flip, fk === 'left' ? -1 : 1, 20, dt)
    if (view === 'right') set('self', `scaleX(${s.flip.toFixed(3)})`)
    s.phase += dt * 12.6 * mv // two steps per stride, ~4 steps a second at full speed
    const b = Math.sin(t * 1.9 + s.seed) * (rm ? 0.6 : 1)

    if (!rm) {
      s.next -= dt
      if (s.next < 0) {
        s.blink = 0.16
        s.next = 2.4 + Math.random() * 3
      }
    }
    const bl = s.blink > 0 ? Math.sin(Math.PI * (1 - s.blink / 0.16)) : 0
    s.blink -= dt
    set('eye', `scaleY(${(1 - 0.92 * bl).toFixed(3)})`)
    const g = P.glow
    if (g) g.style.opacity = (0.65 + 0.35 * Math.sin(t * 3)).toFixed(2)

    if (aid === 'pip') {
      const hover = Math.sin(t * 2.1 + s.seed) * (rm ? 1.2 : 5)
      const tilt = view === 'right' ? mv * 7 : view === 'up' ? 0 : Math.sin(t * 1.3) * 1.5
      set('root', `translateY(${hover.toFixed(2)}px) rotate(${tilt.toFixed(2)}deg)`)
      if (P.thruster) P.thruster.style.transform = `scale(${(1 + (rm ? 0 : 0.1 * Math.sin(t * 16))).toFixed(3)}, ${(1 + (rm ? 0 : 0.18 * Math.sin(t * 13))).toFixed(3)})`
      set('head', `rotate(${(Math.sin(t * 3) * 4).toFixed(2)}deg)`)
      set('pupil', `translateX(${(Math.sin(t * 0.9) * 2.5).toFixed(2)}px)`)
      set('armR', `rotate(${(-10 - 6 * Math.sin(t * 2.4) - ch * 150).toFixed(2)}deg)`)
      set('armL', `rotate(${(10 + 6 * Math.sin(t * 2.4 + 1) + ch * 150).toFixed(2)}deg)`)
      set('torso', `scaleY(${(1 + 0.012 * b).toFixed(4)})`)
      return
    }

    const sw = Math.sin(s.phase)
    const bob = -Math.abs(Math.cos(s.phase)) * 4.2 * mv
    set('upper', `translateY(${(bob + b * 0.6 * (1 - mv)).toFixed(2)}px) rotate(${(view === 'right' ? mv * 3 : sw * 1.2 * mv).toFixed(2)}deg)`)
    set('torso', `scaleY(${(1 + 0.015 * b).toFixed(4)})`)
    set('head', `translateY(${(-1.2 * b).toFixed(2)}px) rotate(${(sw * 1.5 * mv - ch * 4).toFixed(2)}deg)`)
    let aR: number
    let aL: number
    if (view === 'right') {
      set('legR', `translateY(${(-Math.max(0, sw) * 4 * mv).toFixed(2)}px) rotate(${(-sw * 32 * mv).toFixed(2)}deg)`)
      set('legL', `translateY(${(-Math.max(0, -sw) * 4 * mv).toFixed(2)}px) rotate(${(sw * 32 * mv).toFixed(2)}deg)`)
      aR = (aid === 'sable' ? -24 : 0) + sw * 34 * mv + 1.2 * b
      aL = -sw * 34 * mv - 1.2 * b
      aR = aR * (1 - ch) - 165 * ch
      aL = aL * (1 - ch) - 150 * ch
    } else {
      set('legL', `translateY(${(-Math.max(0, sw) * 9 * mv).toFixed(2)}px)`)
      set('legR', `translateY(${(-Math.max(0, -sw) * 9 * mv).toFixed(2)}px)`)
      aL = (-sw * 7 * mv + 1.2 * b) * (1 - ch) + 150 * ch
      aR = (aid === 'sable' && view === 'down' ? -22 : 0) * (1 - ch) - 150 * ch
      set('armL', `translateY(${(sw * 6 * mv).toFixed(2)}px) rotate(${aL.toFixed(2)}deg)`)
      set('armR', `translateY(${(-sw * 6 * mv).toFixed(2)}px) rotate(${aR.toFixed(2)}deg)`)
    }
    if (view === 'right') {
      set('armR', `rotate(${aR.toFixed(2)}deg)`)
      set('armL', `rotate(${aL.toFixed(2)}deg)`)
    }
    const sway = Math.sin(t * 2.2 + s.seed) * 2.2 + mv * (view === 'right' ? 7 + 3 * Math.sin(s.phase * 2) : 0)
    set('back', `rotate(${(BACK_SIGN[aid] * sway).toFixed(2)}deg)`)
    set('extra', `translateY(${(Math.sin(t * 2 + s.seed) * 4).toFixed(2)}px) rotate(${(Math.sin(t * 1.4) * 1.5).toFixed(2)}deg)`)
  })

  const o = (k: string, origin: string) => ({ 'data-p': k, style: { transformOrigin: origin } }) as const
  const shown: View[] = portrait ? ['down'] : VIEWS
  const box = portrait ? PORTRAIT_BOX[aid] : `0 0 ${AVATAR_SIZE.w} ${AVATAR_SIZE.h}`

  return (
    <svg
      ref={root}
      viewBox={box}
      preserveAspectRatio="xMidYMax meet"
      className={className}
      style={{ overflow: portrait ? 'hidden' : 'visible', ...style }}
      role={title ? 'img' : undefined}
      aria-label={title}
      aria-hidden={title ? undefined : true}
    >
      <Defs u={uid} p={pal} accent={accent} id={aid} />
      {!portrait && (
        <>
          <ellipse cx="100" cy="297" rx={aid === 'pip' ? 40 : 52} ry={aid === 'pip' ? 8 : 10} fill={c.f('shadow')} />
          {aid === 'pip' && <ellipse cx="100" cy="296" rx="40" ry="7" fill={c.f('glow')} opacity=".6" />}
        </>
      )}
      {shown.map((v) => {
        const piv = v === 'right' ? PIV.side : PIV.fb
        const a = art?.[v]
        return (
          <g key={v} data-view={v} style={{ display: v === 'down' ? undefined : 'none', transformOrigin: '100px 0px' }}>
            {aid === 'pip' ? (
              pip(c, v)
            ) : (
              a && (
                <>
                  <g {...o('legL', piv.legL)}>{a.legL}</g>
                  <g {...o('legR', piv.legR)}>{a.legR}</g>
                  <g {...o('upper', '100px 224px')}>
                    <g {...o('back', BACK_PIVOT[aid])}>{a.back}</g>
                    <g {...o('armL', piv.armL)}>{a.armL}</g>
                    <g {...o('torso', '100px 224px')}>{a.torso}</g>
                    <g {...o('head', '100px 146px')}>{a.head}</g>
                    <g {...o('armR', piv.armR)}>{a.armR}</g>
                    {a.front}
                  </g>
                </>
              )
            )}
          </g>
        )
      })}
    </svg>
  )
}

export function Avatar(props: Props) {
  return <Base {...props} />
}

/** Front-facing head-and-shoulders bust for dialogue boxes and the fest pass. */
export function AvatarPortrait(props: Omit<Props, 'motion'>) {
  return <Base {...props} portrait />
}
