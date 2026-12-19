import { useEffect, useId, useMemo, useRef, type CSSProperties, type ReactNode } from 'react'
import { clamp, damp, useTick } from '../../engine/loop'
import { AVATAR_ANCHOR, AVATAR_SIZE } from '../avatars/Avatar'

// Ira, the Tekron crew guide. Same chibi proportions, outline weight, cel shading and feet anchor as the
// travellers in Avatar.tsx. Authored views: down (front) and right (profile); 'left' mirrors the profile.

export const GUIDE_SIZE = AVATAR_SIZE
export const GUIDE_ANCHOR = AVATAR_ANCHOR
export type GuideMotion = { facing?: 'down' | 'left' | 'right'; wave?: number }

const BASE: Record<string, string> = {
  main: '#3a47a8', dark: '#1c2366', trim: '#f2c14e', skin: '#e8b48e', hair: '#3a2150',
  metal: '#b9bdd8', leather: '#6b4326', pants: '#262c6e', acc: '#5ce1ff', white: '#f3efff',
}
const rgb = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16))
const mix = (a: string, b: string, t: number) => {
  const A = rgb(a)
  const B = rgb(b)
  return '#' + A.map((v, i) => Math.round(v + (B[i] - v) * t).toString(16).padStart(2, '0')).join('')
}
const OUT: Record<string, string> = {}
for (const k in BASE) OUT[k] = mix(BASE[k], '#120a2e', 0.6)

const SW = 2.4
const INK = '#1a1230'
const SHADE = '#120a2e'
type F = (m: string) => string
const sh = (f: F, m: string) => ({ fill: f(m), stroke: OUT[m], strokeWidth: SW, strokeLinejoin: 'round' as const })
const R = (f: F, m: string, x: number, y: number, w: number, h: number, rx: number, far?: boolean) => (
  <>
    <rect x={x} y={y} width={w} height={h} rx={rx} {...sh(f, m)} />
    {far && <rect x={x} y={y} width={w} height={h} rx={rx} fill={SHADE} opacity=".3" />}
  </>
)
const E = (f: F, m: string, cx: number, cy: number, rx: number, ry: number) => <ellipse cx={cx} cy={cy} rx={rx} ry={ry} {...sh(f, m)} />
const Ci = (f: F, m: string, cx: number, cy: number, r: number) => <circle cx={cx} cy={cy} r={r} {...sh(f, m)} />
const Pa = (f: F, m: string, d: string) => <path d={d} {...sh(f, m)} />
const line = (d: string, stroke: string, w = 2.4) => <path d={d} fill="none" stroke={stroke} strokeWidth={w} strokeLinecap="round" />
// brass headset parts read as outlined metal: dark stroke under a brass stroke
const band = (f: F, d: string) => (
  <>
    {line(d, OUT.trim, 7)}
    {line(d, f('trim'), 4)}
  </>
)

const eyeAt = (x: number, y: number, side?: boolean) => (
  <>
    <ellipse cx={x} cy={y} rx={side ? 8 : 9.5} ry="12.5" fill="#2f8a9a" stroke={INK} strokeWidth="2" />
    <ellipse cx={x + (side ? 1.5 : 0)} cy={y + 1} rx={side ? 5 : 6} ry="9" fill={INK} />
    <circle cx={x - (side ? 1 : 3.2)} cy={y - 4} r="3.6" fill="#fff" />
    <circle cx={x + (side ? 3.5 : 3)} cy={y + 5} r="1.7" fill="#fff" />
  </>
)
const blinkG = (cy: number, x: number, children: ReactNode) => (
  <g data-p="eye" style={{ transformOrigin: `${x}px ${cy}px` }}>
    {children}
  </g>
)

function arm(f: F, x: number, upper: string, hand: string, far?: boolean) {
  return (
    <g>
      {Ci(f, hand, x + 9, 208, 8.5)}
      {R(f, upper, x, 174, 18, 32, 9, far)}
      {R(f, upper, x, 150, 18, 34, 9, far)}
      {R(f, 'trim', x - 1, 174, 20, 7, 3, far)}
    </g>
  )
}

function views(f: F) {
  const legsF = {
    legL: (
      <g>
        {R(f, 'pants', 78, 218, 20, 62, 7)}
        {R(f, 'leather', 74, 274, 26, 22, 9)}
        {R(f, 'trim', 77, 262, 20, 6, 2)}
      </g>
    ),
    legR: (
      <g>
        {R(f, 'pants', 102, 218, 20, 62, 7)}
        {R(f, 'leather', 100, 274, 26, 22, 9)}
        {R(f, 'trim', 103, 262, 20, 6, 2)}
      </g>
    ),
  }
  const legsS = {
    legL: (
      <g>
        {R(f, 'pants', 87, 218, 26, 62, 9, true)}
        {R(f, 'leather', 88, 274, 38, 22, 10, true)}
      </g>
    ),
    legR: (
      <g>
        {R(f, 'pants', 87, 218, 26, 62, 9)}
        {R(f, 'leather', 88, 274, 38, 22, 10)}
        {R(f, 'trim', 90, 262, 24, 6, 2)}
      </g>
    ),
  }
  const badge = (x: number, y: number) => (
    <g>
      <circle cx={x + 10} cy={y + 12} r="22" fill={f('glow')} data-p="glow" />
      {R(f, 'dark', x, y, 20, 26, 5)}
      <rect x={x + 3} y={y + 3} width="14" height="14" rx="3" fill={f('acc')} />
      <rect x={x + 4} y={y + 20} width="12" height="2.6" rx="1.3" fill="#fff" opacity=".8" />
    </g>
  )

  const down = {
    legL: legsF.legL,
    legR: legsF.legR,
    torso: (
      <g>
        {R(f, 'main', 70, 146, 60, 78, 17)}
        {R(f, 'trim', 70, 208, 60, 11, 4)}
        {line('M100 156 L100 208', OUT.main, 2.4)}
        {R(f, 'trim', 66, 148, 18, 9, 4)}
        {R(f, 'trim', 116, 148, 18, 9, 4)}
        {R(f, 'dark', 80, 142, 40, 14, 6)}
        {badge(105, 164)}
        {R(f, 'trim', 82, 168, 12, 5, 2)}
        {R(f, 'trim', 82, 177, 8, 5, 2)}
      </g>
    ),
    head: (
      <g>
        <g data-p="tail" style={{ transformOrigin: '140px 70px' }}>
          {Pa(f, 'hair', 'M138 64 Q184 62 180 124 Q178 164 160 182 Q168 130 148 98Z')}
          {E(f, 'trim', 140, 72, 7, 10)}
        </g>
        {E(f, 'hair', 100, 98, 54, 50)}
        {Ci(f, 'skin', 49, 112, 8.5)}
        {Ci(f, 'skin', 151, 112, 8.5)}
        {E(f, 'skin', 100, 106, 50, 46)}
        {Pa(f, 'hair', 'M48 104 Q38 50 100 46 Q162 50 152 104 Q146 80 126 74 Q118 94 96 82 Q64 88 48 104Z')}
        {line('M62 78 Q74 62 96 60', '#fff', 3)}
        {band(f, 'M52 94 Q54 42 100 42 Q146 42 148 94')}
        {R(f, 'trim', 38, 94, 18, 30, 8)}
        {R(f, 'trim', 144, 94, 18, 30, 8)}
        <circle cx="47" cy="109" r="3" fill={f('acc')} />
        <circle cx="153" cy="109" r="3" fill={f('acc')} />
        {line('M42 124 Q48 150 76 146', OUT.trim, 5)}
        {line('M42 124 Q48 150 76 146', f('trim'), 2.6)}
        {Ci(f, 'acc', 79, 146, 5)}
        {blinkG(115, 100, <>{eyeAt(80, 115)}{eyeAt(120, 115)}</>)}
        {line('M68 96 Q80 90 92 95', OUT.hair, 3)}
        {line('M108 95 Q120 90 132 96', OUT.hair, 3)}
        {line('M93 134 Q100 141 107 134', INK, 2.4)}
        <ellipse cx="64" cy="128" rx="9" ry="5" fill="#ff7a6b" opacity=".25" />
        <ellipse cx="136" cy="128" rx="9" ry="5" fill="#ff7a6b" opacity=".25" />
      </g>
    ),
    armL: arm(f, 52, 'main', 'skin'),
    armR: arm(f, 130, 'main', 'skin'),
  }

  const right = {
    back: (
      <g data-p="tail" style={{ transformOrigin: '70px 74px' }}>
        {Pa(f, 'hair', 'M72 64 Q22 66 28 130 Q32 170 52 190 Q48 140 82 106Z')}
        {E(f, 'trim', 68, 72, 7, 10)}
      </g>
    ),
    legL: legsS.legL,
    legR: legsS.legR,
    torso: (
      <g>
        {R(f, 'main', 73, 146, 54, 78, 18)}
        {R(f, 'trim', 73, 208, 54, 11, 4)}
        {R(f, 'trim', 84, 148, 20, 9, 4)}
        {E(f, 'dark', 102, 148, 22, 8)}
        {badge(99, 164)}
      </g>
    ),
    head: (
      <g>
        {E(f, 'hair', 92, 98, 50, 50)}
        {E(f, 'skin', 102, 106, 48, 46)}
        {Pa(f, 'hair', 'M52 106 Q44 52 100 46 Q152 50 148 90 Q136 72 112 76 Q96 84 84 104 Q68 90 52 106Z')}
        {line('M66 76 Q78 60 100 58', '#fff', 3)}
        {band(f, 'M58 92 Q62 44 100 44 Q132 46 140 74')}
        {R(f, 'trim', 82, 94, 22, 30, 9)}
        <circle cx="93" cy="109" r="3" fill={f('acc')} />
        {line('M90 126 Q108 152 134 144', OUT.trim, 5)}
        {line('M90 126 Q108 152 134 144', f('trim'), 2.6)}
        {Ci(f, 'acc', 137, 144, 5)}
        {blinkG(115, 126, eyeAt(126, 115, true))}
        {line('M112 96 Q124 90 138 96', OUT.hair, 3)}
        {line('M126 134 Q134 140 140 133', INK, 2.4)}
        <ellipse cx="112" cy="128" rx="8" ry="4.5" fill="#ff7a6b" opacity=".25" />
      </g>
    ),
    armL: arm(f, 91, 'dark', 'skin', true),
    armR: arm(f, 91, 'main', 'skin'),
  }
  return { down, right }
}

type Props = { motion?: GuideMotion; className?: string; style?: CSSProperties; title?: string }

const PIV = {
  fb: { legL: '88px 220px', legR: '112px 220px', armL: '61px 156px', armR: '139px 156px' },
  side: { legL: '101px 220px', legR: '101px 220px', armL: '100px 157px', armR: '100px 157px' },
}
const VIEWS = ['down', 'right'] as const

function Base({ motion, className, style, title, portrait }: Props & { portrait?: boolean }) {
  const uid = useId().replace(/:/g, '')
  const f = useMemo<F>(() => (m) => `url(#${uid}-${m})`, [uid])
  const art = useMemo(() => views(f), [f])
  const root = useRef<SVGSVGElement>(null)
  const parts = useRef<Record<string, Record<string, SVGGElement>>>({})
  const st = useRef({ flip: 1, wave: 0, blink: 0, next: 2.4, seed: Math.random() * 6, view: 'down' as 'down' | 'right' })
  const reduced = useRef(false)
  useEffect(() => {
    const mq = matchMedia('(prefers-reduced-motion: reduce)')
    const on = () => (reduced.current = mq.matches)
    on()
    mq.addEventListener('change', on)
    return () => mq.removeEventListener('change', on)
  }, [])
  useEffect(() => {
    const map: typeof parts.current = {}
    root.current?.querySelectorAll<SVGGElement>('[data-view]').forEach((v) => {
      const m: Record<string, SVGGElement> = { self: v }
      v.querySelectorAll<SVGGElement>('[data-p]').forEach((el) => (m[el.dataset.p!] = el))
      map[v.dataset.view!] = m
    })
    parts.current = map
  }, [])

  useTick((dt, t) => {
    const s = st.current
    const rm = reduced.current
    const fk = portrait ? 'down' : (motion?.facing ?? 'down')
    const view = fk === 'down' ? 'down' : 'right'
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
      if (P[k]) P[k].style.transform = v
    }
    s.flip = damp(s.flip, fk === 'left' ? -1 : 1, 20, dt)
    if (view === 'right') set('self', `scaleX(${s.flip.toFixed(3)})`)
    const w = (s.wave = damp(s.wave, rm ? 0 : clamp(motion?.wave ?? 0, 0, 1), 12, dt))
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
    if (P.glow) P.glow.style.opacity = (0.55 + 0.35 * Math.sin(t * 3)).toFixed(2)
    set('upper', `translateY(${(b * 0.6).toFixed(2)}px)`)
    set('torso', `scaleY(${(1 + 0.015 * b).toFixed(4)})`)
    set('head', `translateY(${(-1.2 * b).toFixed(2)}px) rotate(${(-w * 3).toFixed(2)}deg)`)
    set('tail', `rotate(${((view === 'right' ? 1 : -1) * Math.sin(t * 2.2 + s.seed) * 2.6).toFixed(2)}deg)`)
    const wv = Math.sin(t * 10) * 13
    const aR = (1.2 * b) * (1 - w) + (-150 + wv) * w
    set('armR', `rotate(${aR.toFixed(2)}deg)`)
    set('armL', `rotate(${(-1.2 * b).toFixed(2)}deg)`)
  })

  const o = (k: string, origin: string) => ({ 'data-p': k, style: { transformOrigin: origin } }) as const
  const box = portrait ? '16 34 168 154' : `0 0 ${GUIDE_SIZE.w} ${GUIDE_SIZE.h}`
  const cel = (n: string, base: string, pos = 0.66) => {
    const hi = mix(base, '#ffffff', 0.32)
    const sd = mix(base, '#1a1040', 0.32)
    return (
      <linearGradient key={n} id={`${uid}-${n}`} x1="0" y1="0" x2="1" y2="0.6">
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
      <defs>
        {Object.keys(BASE).map((k) => cel(k, BASE[k], k === 'skin' ? 0.78 : 0.66))}
        <radialGradient id={`${uid}-glow`}>
          <stop offset="0" stopColor="#5ce1ff" stopOpacity=".55" />
          <stop offset="1" stopColor="#5ce1ff" stopOpacity="0" />
        </radialGradient>
        <radialGradient id={`${uid}-shadow`}>
          <stop offset="0" stopColor="#05061a" stopOpacity=".5" />
          <stop offset="1" stopColor="#05061a" stopOpacity="0" />
        </radialGradient>
      </defs>
      {!portrait && <ellipse cx="100" cy="297" rx="52" ry="10" fill={f('shadow')} />}
      {VIEWS.map((v) => {
        const piv = v === 'right' ? PIV.side : PIV.fb
        const a = art[v] as typeof art.right
        return (
          <g key={v} data-view={v} style={{ display: v === 'down' ? undefined : 'none', transformOrigin: '100px 0px' }}>
            <g {...o('legL', piv.legL)}>{a.legL}</g>
            <g {...o('legR', piv.legR)}>{a.legR}</g>
            <g {...o('upper', '100px 224px')}>
              {'back' in a && a.back}
              <g {...o('armL', piv.armL)}>{a.armL}</g>
              <g {...o('torso', '100px 224px')}>{a.torso}</g>
              <g {...o('head', '100px 146px')}>{a.head}</g>
              <g {...o('armR', piv.armR)}>{a.armR}</g>
            </g>
          </g>
        )
      })}
    </svg>
  )
}

export function Guide(props: Props) {
  return <Base {...props} />
}

/** Front-facing head-and-shoulders bust for dialogue boxes. */
export function GuidePortrait(props: Omit<Props, 'motion'>) {
  return <Base {...props} portrait />
}
