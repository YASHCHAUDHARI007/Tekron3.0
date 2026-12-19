// Seven hand-authored isometric lab dioramas (30 degree axes, light from the top-left).
// World axes: +x runs right-down, +y runs left-down, +z up. One unit = U px.
import type { ReactNode } from 'react'

const U = 8.5
const K = 0.8660254
const P = (x: number, y: number, z: number): [number, number] => [60 + (x - y) * K * U, 90 + (x + y) * 0.5 * U - z * U]
const pts = (a: [number, number][]) => a.map((p) => `${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(' ')
const rx = (r: number) => r * U * 1.2247
const ry = (r: number) => r * U * 0.7071

type Tone = { t: string; l: string; r: string }
const NAVY: Tone = { t: '#5a78ee', l: '#2e49b0', r: '#17256f' }
const DARK: Tone = { t: '#34479e', l: '#1a2672', r: '#0b1247' }
const STEEL: Tone = { t: '#b4c4f4', l: '#7088d2', r: '#3d4f9c' }
const AMBER: Tone = { t: '#ffd596', l: '#ff9a3c', r: '#b8540c' }
const CYAN = '#5ce1ff'
const GOLD = '#ffb347'

function Box({ x, y, z = 0, w, d, h, c = NAVY }: { x: number; y: number; z?: number; w: number; d: number; h: number; c?: Tone }) {
  const t = z + h
  return (
    <g>
      <polygon points={pts([P(x + w, y, z), P(x + w, y + d, z), P(x + w, y + d, t), P(x + w, y, t)])} fill={c.r} />
      <polygon points={pts([P(x, y + d, z), P(x + w, y + d, z), P(x + w, y + d, t), P(x, y + d, t)])} fill={c.l} />
      <polygon points={pts([P(x, y, t), P(x + w, y, t), P(x + w, y + d, t), P(x, y + d, t)])} fill={c.t} />
      <polyline points={pts([P(x, y + d, t), P(x + w, y + d, t), P(x + w, y, t)])} fill="none" stroke="#fff" strokeOpacity=".55" strokeWidth=".7" />
      <line x1={P(x + w, y + d, z)[0]} y1={P(x + w, y + d, z)[1]} x2={P(x + w, y + d, t)[0]} y2={P(x + w, y + d, t)[1]} stroke="#fff" strokeOpacity=".22" strokeWidth=".6" />
    </g>
  )
}
// Flat emissive panels lying on the face at y (left face) or x (right face).
const FaceL = ({ x0, x1, z0, z1, y, f }: { x0: number; x1: number; z0: number; z1: number; y: number; f: string }) => (
  <polygon points={pts([P(x0, y, z0), P(x1, y, z0), P(x1, y, z1), P(x0, y, z1)])} fill={f} />
)
const FaceR = ({ y0, y1, z0, z1, x, f }: { y0: number; y1: number; z0: number; z1: number; x: number; f: string }) => (
  <polygon points={pts([P(x, y0, z0), P(x, y1, z0), P(x, y1, z1), P(x, y0, z1)])} fill={f} />
)
function Cyl({ x, y, z, r, h, g, top }: { x: number; y: number; z: number; r: number; h: number; g: string; top: string }) {
  const [cx, cy] = P(x, y, z)
  const a = rx(r), b = ry(r), hp = h * U
  return (
    <g>
      <path d={`M${cx - a},${cy}V${cy - hp}A${a},${b} 0 0 0 ${cx + a},${cy - hp}V${cy}A${a},${b} 0 0 1 ${cx - a},${cy}Z`} fill={`url(#${g})`} />
      <ellipse cx={cx} cy={cy - hp} rx={a} ry={b} fill={top} stroke="#fff" strokeOpacity=".5" strokeWidth=".7" />
    </g>
  )
}
const Ring = ({ x, y, z, r, c, cls = '', w = 1.2, dash = '6 4' }: { x: number; y: number; z: number; r: number; c: string; cls?: string; w?: number; dash?: string }) => {
  const [cx, cy] = P(x, y, z)
  return <ellipse cx={cx} cy={cy} rx={rx(r)} ry={ry(r)} fill="none" stroke={c} strokeWidth={w} strokeDasharray={dash} className={cls} />
}
// A circle-friendly vertical plane: along x (skews down-right) or along y (skews up-right).
const planeX = (x: number, y: number, z: number) => `matrix(${K} .5 0 1 ${P(x, y, z)[0].toFixed(1)} ${P(x, y, z)[1].toFixed(1)})`
const planeY = (x: number, y: number, z: number) => `matrix(${K} -.5 0 1 ${P(x, y, z)[0].toFixed(1)} ${P(x, y, z)[1].toFixed(1)})`

function Platform({ accent = CYAN }: { accent?: string }) {
  return (
    <g>
      <Box x={-3} y={-3} w={6} d={6} h={0.5} c={DARK} />
      <polygon points={pts([P(-2.5, -2.5, 0.5), P(2.5, -2.5, 0.5), P(2.5, 2.5, 0.5), P(-2.5, 2.5, 0.5)])} fill="none" stroke={accent} strokeOpacity=".75" strokeWidth=".8" />
      <polyline points={pts([P(-3, 3, 0.5), P(3, 3, 0.5), P(3, -3, 0.5)])} fill="none" stroke={accent} strokeWidth="1" filter="url(#stGlow)" />
    </g>
  )
}

export function StationDefs() {
  const cg = (id: string, a: string, b: string, c: string) => (
    <linearGradient id={id} x1="0" x2="1">
      <stop offset="0" stopColor={a} /><stop offset=".45" stopColor={b} /><stop offset="1" stopColor={c} />
    </linearGradient>
  )
  return (
    <svg width="0" height="0" className="absolute" aria-hidden focusable="false">
      <defs>
        <filter id="stGlow" x="-40%" y="-40%" width="180%" height="180%">
          <feGaussianBlur stdDeviation="1.6" result="b" />
          <feMerge><feMergeNode in="b" /><feMergeNode in="SourceGraphic" /></feMerge>
        </filter>
        {cg('cNavy', '#6a86f4', '#2e49b0', '#13205f')}
        {cg('cAmber', '#ffd596', '#ff9a3c', '#9a4308')}
        {cg('cSteel', '#d4defc', '#7088d2', '#34458f')}
        {cg('cGold', '#fff1b8', '#ffb347', '#a8550a')}
        <radialGradient id="vortex" cx=".5" cy=".5" r=".5">
          <stop offset="0" stopColor="#fff" /><stop offset=".25" stopColor="#ffe3a0" /><stop offset=".6" stopColor="#ff7a1f" /><stop offset="1" stopColor="#2a0e06" />
        </radialGradient>
        <radialGradient id="orb" cx=".35" cy=".3" r=".8">
          <stop offset="0" stopColor="#fff" /><stop offset=".4" stopColor="#5ce1ff" /><stop offset="1" stopColor="#0a4a9a" />
        </radialGradient>
        <radialGradient id="dome" cx=".35" cy=".25" r=".9">
          <stop offset="0" stopColor="#8aa4ff" /><stop offset=".55" stopColor="#2e49b0" /><stop offset="1" stopColor="#0f1a55" />
        </radialGradient>
        <linearGradient id="beam" x1="0" x2="0" y1="1" y2="0">
          <stop offset="0" stopColor="#5ce1ff" stopOpacity=".5" /><stop offset="1" stopColor="#5ce1ff" stopOpacity="0" />
        </linearGradient>
      </defs>
    </svg>
  )
}

function Frame({ w = 3.2, h = 2.2, c = CYAN, cls = '' }: { w?: number; h?: number; c?: string; cls?: string }) {
  const W = w * U, H = h * U
  return (
    <g className={cls}>
      <rect x={-W / 2} y={-H} width={W} height={H} rx="1.5" fill="#06103a" fillOpacity=".85" stroke={c} strokeWidth="1.1" />
      <path d={`M${-W / 2 + 2},${-3}L${-W * 0.12},${-H * 0.62}L${W * 0.02},${-H * 0.38}L${W * 0.16},${-H * 0.7}L${W / 2 - 2},${-3}Z`} fill={c} fillOpacity=".4" />
      <circle cx={W * 0.26} cy={-H * 0.72} r="2" fill="#fff" fillOpacity=".9" />
    </g>
  )
}

function Events() {
  return (
    <>
      <Platform accent={GOLD} />
      <Box x={-2.9} y={-0.6} z={0.5} w={1} d={1.2} h={6.2} />
      <FaceL x0={-2.6} x1={-2.0} y={0.6} z0={1.3} z1={6} f={GOLD} />
      <g filter="url(#stGlow)">
        <g transform={planeX(0, 0, 3.9)}>
          <circle r="13.5" fill="url(#vortex)" />
          <circle r="12.5" fill="none" stroke="#fff" strokeOpacity=".9" strokeWidth="1.2" strokeDasharray="5 6" className="st-d1" />
          <circle r="9" fill="none" stroke={GOLD} strokeWidth="1.4" strokeDasharray="3 5" className="st-d2" />
          <circle r="5.5" fill="none" stroke="#fff" strokeWidth="1" strokeDasharray="2 4" className="st-d1" />
        </g>
      </g>
      <Box x={1.9} y={-0.6} z={0.5} w={1} d={1.2} h={6.2} />
      <FaceL x0={2.2} x1={2.8} y={0.6} z0={1.3} z1={6} f={GOLD} />
      <Box x={-3} y={-0.6} z={6.7} w={6.1} d={1.2} h={1} c={DARK} />
      <FaceL x0={-2.4} x1={2.5} y={0.6} z0={7.1} z1={7.3} f={GOLD} />
      <g filter="url(#stGlow)" className="st-blink">
        <circle cx={P(0, 0.6, 8)[0]} cy={P(0, 0.6, 8)[1] + 1} r="2" fill="#fff" />
      </g>
      <Box x={-1.2} y={1.2} z={0.5} w={2.4} d={1.5} h={1.3} c={AMBER} />
      <FaceL x0={-0.9} x1={0.9} y={2.7} z0={0.9} z1={1.5} f="#2a1206" />
      <FaceL x0={-0.7} x1={0.2} y={2.7} z0={1} z1={1.15} f={CYAN} />
      <FaceL x0={0.35} x1={0.7} y={2.7} z0={1} z1={1.15} f="#fff" />
    </>
  )
}

function Competitions() {
  const [cx, cy] = P(0, 0, 2.6)
  return (
    <>
      <Platform accent={GOLD} />
      <Box x={-3} y={0.9} z={0.5} w={0.9} d={0.9} h={4.6} c={DARK} />
      <FaceL x0={-2.8} x1={-2.3} y={1.8} z0={1} z1={3} f={CYAN} />
      <FaceL x0={-2.8} x1={-2.3} y={1.8} z0={3.2} z1={3.6} f={GOLD} />
      <Box x={2.1} y={-1.9} z={0.5} w={0.9} d={0.9} h={4.6} c={DARK} />
      <FaceL x0={2.3} x1={2.8} y={-1} z0={1} z1={3.6} f={CYAN} />
      <FaceL x0={2.3} x1={2.8} y={-1} z0={3.8} z1={4.2} f={GOLD} />
      <Ring x={0} y={0} z={0.5} r={2.5} c={GOLD} cls="st-d1" w={1.1} />
      <Cyl x={0} y={0} z={0.5} r={1.8} h={0.8} g="cNavy" top="#5a78ee" />
      <Cyl x={0} y={0} z={1.3} r={1.2} h={1.3} g="cSteel" top="#dfe7ff" />
      <g filter="url(#stGlow)">
        <ellipse cx={cx} cy={cy + 1} rx="9" ry="3.5" fill="none" stroke={GOLD} strokeWidth="1" className="st-pulse" />
        <path d={`M${cx - 3},${cy}H${cx + 3}L${cx + 1.5},${cy - 8}H${cx - 1.5}Z`} fill="url(#cGold)" />
        <path d={`M${cx - 11},${cy - 24}H${cx + 11}C${cx + 11},${cy - 12} ${cx + 5},${cy - 8} ${cx},${cy - 8}C${cx - 5},${cy - 8} ${cx - 11},${cy - 12} ${cx - 11},${cy - 24}Z`} fill="url(#cGold)" stroke="#fff3c4" strokeWidth=".8" />
        <path d={`M${cx - 11},${cy - 21}C${cx - 18},${cy - 21} ${cx - 17},${cy - 11} ${cx - 8},${cy - 12}M${cx + 11},${cy - 21}C${cx + 18},${cy - 21} ${cx + 17},${cy - 11} ${cx + 8},${cy - 12}`} fill="none" stroke={GOLD} strokeWidth="1.8" />
        <ellipse cx={cx} cy={cy - 24} rx="11" ry="3" fill="#fff0b0" />
        <path d={`M${cx - 6},${cy - 21}V${cy - 14}`} stroke="#fff" strokeOpacity=".7" strokeWidth="1.4" />
      </g>
    </>
  )
}

function Gallery() {
  return (
    <>
      <Platform />
      <Box x={-2} y={-2} z={0.5} w={4} d={4} h={1.5} />
      <FaceL x0={-1.6} x1={1.6} y={2} z0={0.9} z1={1.2} f={CYAN} />
      <FaceR y0={-1.6} y1={1.6} x={2} z0={0.9} z1={1.2} f={GOLD} />
      <ellipse cx={P(0, 0, 2)[0]} cy={P(0, 0, 2)[1]} rx="16" ry="9" fill="#06103a" stroke={CYAN} strokeWidth="1" />
      <path d={`M${P(0, 0, 2)[0] - 14},${P(0, 0, 2)[1]}L${P(0, 0, 2)[0] - 22},${P(0, 0, 2)[1] - 52}H${P(0, 0, 2)[0] + 22}L${P(0, 0, 2)[0] + 14},${P(0, 0, 2)[1]}Z`} fill="url(#beam)" opacity=".55" />
      <g transform={planeX(-3.2, -0.6, 3.2)} filter="url(#stGlow)"><g className="st-bob2" style={{ animationDelay: '-1.1s' }}><Frame w={2.8} h={2.1} c={CYAN} /></g></g>
      <g transform={planeY(2.2, 0.6, 3.8)} filter="url(#stGlow)"><g className="st-bob2" style={{ animationDelay: '-2.3s' }}><Frame w={2.6} h={2} c={GOLD} /></g></g>
      <g transform={planeX(-1.2, -0.4, 5.6)} filter="url(#stGlow)"><g className="st-bob2"><Frame w={3.4} h={2.5} c="#fff" /></g></g>
    </>
  )
}

function About() {
  const [ox, oy] = P(0, -1.2, 6.4)
  return (
    <>
      <Platform />
      <Cyl x={0} y={-1.3} z={0.5} r={1.3} h={3.4} g="cNavy" top="#34479e" />
      <Ring x={0} y={-1.3} z={3.9} r={1.1} c={CYAN} w={1.2} dash="4 3" cls="st-d2" />
      <g filter="url(#stGlow)">
        <circle cx={ox} cy={oy} r="6.5" fill="url(#orb)" />
        <ellipse cx={ox} cy={oy} rx="17" ry="9.8" fill="none" stroke={GOLD} strokeWidth="1.6" strokeDasharray="14 5" className="st-d1" />
        <ellipse cx={ox} cy={oy} rx="12" ry="12" fill="none" stroke="#fff" strokeOpacity=".7" strokeWidth=".9" strokeDasharray="3 5" className="st-d2" transform={`rotate(-28 ${ox} ${oy})`} />
      </g>
      <Box x={-3} y={0.2} z={0.5} w={6} d={2.6} h={1.5} c={DARK} />
      <FaceL x0={-2.6} x1={-0.4} y={2.8} z0={0.8} z1={1.1} f={CYAN} />
      <FaceL x0={0.4} x1={2.6} y={2.8} z0={0.8} z1={1.1} f={GOLD} />
      <polygon points={pts([P(-1.5, 0.9, 2), P(1.5, 0.9, 2), P(1.5, 2.3, 2), P(-1.5, 2.3, 2)])} fill="#0a1450" stroke={CYAN} strokeOpacity=".7" strokeWidth=".7" />
      <g transform={planeX(-2.9, 1.3, 2)} filter="url(#stGlow)">
        <rect x="0" y={-U * 2.2} width={U * 2.2} height={U * 1.8} rx="1" fill="#06103a" stroke={CYAN} strokeWidth="1" />
        <path d={`M3,-${U * 1.1}H${U * 1.6}M3,-${U * 0.8}H${U * 1.2}M3,-${U * 1.4}H${U * 1.9}`} stroke={CYAN} strokeWidth="1.2" />
      </g>
      <g transform={planeX(0.9, 1.3, 2)} filter="url(#stGlow)">
        <rect x="0" y={-U * 2.4} width={U * 2.1} height={U * 2} rx="1" fill="#06103a" stroke={GOLD} strokeWidth="1" />
        <polyline points={`3,-6 9,-14 15,-9 21,-19 27,-14`} fill="none" stroke={GOLD} strokeWidth="1.3" />
      </g>
    </>
  )
}

function Sponsors() {
  return (
    <>
      <Platform accent={GOLD} />
      <Box x={-1.7} y={-1.7} z={0.5} w={3.4} d={3.4} h={2.2} c={DARK} />
      <FaceL x0={-1.3} x1={1.3} y={1.7} z0={1} z1={2.4} f="#06103a" />
      <FaceL x0={-1.1} x1={0.1} y={1.7} z0={1.4} z1={1.9} f={CYAN} />
      <FaceL x0={0.3} x1={1.1} y={1.7} z0={1.4} z1={1.9} f={GOLD} />
      <FaceR y0={-1.3} y1={1.3} x={1.7} z0={1} z1={2.4} f={GOLD} />
      <Box x={-1.2} y={-1.2} z={2.7} w={2.4} d={2.4} h={2.8} />
      <FaceL x0={-0.9} x1={0.9} y={1.2} z0={3.1} z1={5.1} f="#06103a" />
      <FaceL x0={-0.7} x1={0.7} y={1.2} z0={3.4} z1={3.6} f={CYAN} />
      <FaceL x0={-0.7} x1={0.2} y={1.2} z0={3.9} z1={4.1} f={CYAN} />
      <FaceL x0={-0.7} x1={0.5} y={1.2} z0={4.4} z1={4.6} f={CYAN} />
      <FaceR y0={-0.9} y1={0.9} x={1.2} z0={3.1} z1={5.1} f={GOLD} />
      <Box x={-0.7} y={-0.7} z={5.7} w={1.4} d={1.4} h={1.4} c={STEEL} />
      <FaceL x0={-0.4} x1={0.4} y={0.7} z0={6.1} z1={6.7} f={GOLD} />
      <line x1={P(0, 0, 7.1)[0]} y1={P(0, 0, 7.1)[1]} x2={P(0, 0, 9)[0]} y2={P(0, 0, 9)[1]} stroke="#cfe0ff" strokeWidth="1.2" />
      <g filter="url(#stGlow)">
        <circle cx={P(0, 0, 9)[0]} cy={P(0, 0, 9)[1]} r="2.2" fill="#ff5a3c" className="st-blink" />
        <g transform={planeY(1.7, 0.8, 7.6)} className="st-bob2">
          <rect x="0" y={-U * 1.6} width={U * 2.2} height={U * 1.4} rx="1" fill="#2a1206" fillOpacity=".8" stroke={GOLD} strokeWidth="1" />
          <path d={`M4,-${U * 0.7}H${U * 1.8}M4,-${U * 1}H${U * 1.2}`} stroke={GOLD} strokeWidth="1.3" />
        </g>
      </g>
    </>
  )
}

function Contact() {
  const [dx, dy] = P(0, 0, 5.6)
  return (
    <>
      <Platform />
      <Ring x={0} y={0} z={0.5} r={2.3} c={CYAN} cls="st-pulse" dash="" w={1} />
      <Box x={-1.2} y={-1.2} z={0.5} w={2.4} d={2.4} h={0.9} c={DARK} />
      <Box x={-0.45} y={-0.45} z={1.4} w={0.9} d={0.9} h={3.6} c={STEEL} />
      <FaceL x0={-0.3} x1={0.3} y={0.45} z0={2} z1={2.2} f={CYAN} />
      <FaceL x0={-0.3} x1={0.3} y={0.45} z0={3} z1={3.2} f={CYAN} />
      <g transform={`rotate(-32 ${dx} ${dy})`}>
        <path d={`M${dx - 3},${dy + 8}L${dx + 22},${dy}`} stroke="#cfe0ff" strokeWidth="1.4" />
        <ellipse cx={dx} cy={dy} rx="9" ry="26" fill="url(#cNavy)" stroke="#d4defc" strokeWidth=".9" />
        <ellipse cx={dx + 1.5} cy={dy} rx="6" ry="22" fill="#0a1450" />
        <ellipse cx={dx + 1.5} cy={dy} rx="3" ry="12" fill="none" stroke={CYAN} strokeWidth=".8" />
        <circle cx={dx + 23} cy={dy} r="2.4" fill={GOLD} filter="url(#stGlow)" className="st-blink" />
        <g filter="url(#stGlow)">
          {[0, 1, 2].map((i) => (
            <path key={i} d={`M${dx + 28},${dy - 9}A14,14 0 0 1 ${dx + 28},${dy + 9}`} fill="none" stroke={CYAN} strokeWidth="1.6" strokeLinecap="round" className="st-wave" style={{ animationDelay: `${i * 0.6}s`, transformOrigin: `${dx + 23}px ${dy}px` }} />
          ))}
        </g>
      </g>
    </>
  )
}

function Hospitality() {
  const [hx, hy] = P(-0.9, -0.9, 0.5)
  const [px, py] = P(1.1, 1.1, 0.5)
  const beacon = (x: number, y: number, d: string) => {
    const [bx, by] = P(x, y, 2.9)
    return (
      <g>
        <Box x={x - 0.2} y={y - 0.2} z={0.5} w={0.4} d={0.4} h={2.4} c={STEEL} />
        <circle cx={bx} cy={by - 1} r="6" fill="#ff9a3c" opacity=".25" className="st-blink" style={{ animationDelay: d }} />
        <circle cx={bx} cy={by - 1} r="2.6" fill="#ffe3a0" filter="url(#stGlow)" className="st-blink" style={{ animationDelay: d }} />
      </g>
    )
  }
  return (
    <>
      <Platform accent={GOLD} />
      <ellipse cx={hx} cy={hy} rx={rx(2.4)} ry={ry(2.4)} fill="#0b1247" stroke="#fff" strokeOpacity=".4" strokeWidth=".7" />
      <path d={`M${hx - rx(2.4)},${hy}A${rx(2.4)},${ry(2.4) * 2.7} 0 0 1 ${hx + rx(2.4)},${hy}Z`} fill="url(#dome)" stroke="#fff" strokeOpacity=".55" strokeWidth=".8" />
      <path d={`M${hx - rx(2.3)},${hy - 4}A${rx(2.3)},${ry(2.3) * 2.25} 0 0 1 ${hx + rx(2.3)},${hy - 4}`} fill="none" stroke={GOLD} strokeWidth="2.4" filter="url(#stGlow)" />
      <path d={`M${hx - 10},${hy - 30}Q${hx - 4},${hy - 40} ${hx},${hy - 40}`} fill="none" stroke="#fff" strokeOpacity=".5" strokeWidth="1.2" />
      <rect x={hx - 5} y={hy - 2} width="10" height="2" fill={GOLD} />
      {beacon(-2.4, 0.9, '0s')}
      {beacon(0.9, -2.4, '-0.7s')}
      <ellipse cx={px} cy={py} rx={rx(1.5)} ry={ry(1.5)} fill="#2a1206" stroke={GOLD} strokeWidth="1.3" filter="url(#stGlow)" />
      <ellipse cx={px} cy={py} rx={rx(1.0)} ry={ry(1.0)} fill="none" stroke="#ffe3a0" strokeWidth="1.2" strokeDasharray="4 4" className="st-d1" />
      <ellipse cx={px} cy={py} rx={rx(0.35)} ry={ry(0.35)} fill="#fff" filter="url(#stGlow)" className="st-blink" />
    </>
  )
}

export const STATIONS: Record<string, () => ReactNode> = {
  EVENTS: Events,
  COMPETITIONS: Competitions,
  GALLERY: Gallery,
  ABOUT: About,
  SPONSORS: Sponsors,
  CONTACT: Contact,
  HOSPITALITY: Hospitality,
}
