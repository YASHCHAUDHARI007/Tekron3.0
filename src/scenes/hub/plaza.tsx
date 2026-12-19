import { Fragment, memo, type CSSProperties, type ReactNode } from 'react'
import TimeMachine from '../../art/TimeMachine'
import './plaza.css'
import { BENCHES, BOLLARDS, BUILDINGS, EDGE_BUSHES, EDGE_TREES, FOUNTAIN, H, KIOSKS, LAMPS, PLANTERS, STAGE, TMP, TREE_PLANTERS, W, type BuildingDef } from './layout'

// Art for the Tech Plaza. Ground = static SVG; objects = y-sorted small SVGs that <use> shared symbols;
// anything animated is its own small element so it composites on the GPU instead of repainting the map.
const OL = '#2a2150' // outline: dark indigo, a touch darker than any fill
const cs = (a: CSSProperties): CSSProperties => a

// ---------- symbols ----------
const lobe = (cx: number, cy: number, r: number, dark: string, base: string, light: string) => (
  <g>
    <circle cx={cx} cy={cy} r={r} fill={dark} stroke={OL} strokeWidth="3" />
    <circle cx={cx - 5} cy={cy - 7} r={r - 9} fill={base} />
    <circle cx={cx - 14} cy={cy - 20} r={r * 0.5} fill={light} />
  </g>
)
const tree = (id: string, c: [string, string, string]) => (
  <symbol id={id} viewBox="0 0 220 300">
    <ellipse cx="124" cy="288" rx="78" ry="14" fill="url(#pz-shadow)" />
    <rect x="97" y="190" width="28" height="98" rx="10" fill="#6e4528" stroke={OL} strokeWidth="3" />
    <rect x="100" y="194" width="8" height="90" rx="4" fill="#9a6a42" />
    {lobe(72, 150, 56, ...c)}
    {lobe(148, 150, 56, ...c)}
    {lobe(110, 98, 70, ...c)}
  </symbol>
)
function Sprite() {
  return (
    <svg width="0" height="0" style={{ position: 'absolute' }} aria-hidden>
      <defs>
        <radialGradient id="pz-shadow">
          <stop offset="0" stopColor="#1a1040" stopOpacity=".5" />
          <stop offset="1" stopColor="#1a1040" stopOpacity="0" />
        </radialGradient>
        <radialGradient id="pz-lamp">
          <stop offset="0" stopColor="#ffe9a8" stopOpacity=".95" />
          <stop offset=".4" stopColor="#ffc861" stopOpacity=".4" />
          <stop offset="1" stopColor="#ffc861" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="pz-screen" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#9bf2ff" />
          <stop offset="1" stopColor="#3b7ae0" />
        </linearGradient>
      </defs>
      {tree('p-tree0', ['#2b6f48', '#3f9a5a', '#7fd081'])}
      {tree('p-tree1', ['#35704a', '#58a35a', '#a6d96c'])}
      <symbol id="p-bush" viewBox="0 0 120 80">
        <ellipse cx="64" cy="74" rx="50" ry="8" fill="url(#pz-shadow)" />
        {lobe(36, 50, 28, '#2b6f48', '#3f9a5a', '#7fd081')}
        {lobe(84, 50, 28, '#2b6f48', '#3f9a5a', '#7fd081')}
        {lobe(60, 38, 32, '#2b6f48', '#3f9a5a', '#7fd081')}
      </symbol>
      <symbol id="p-bench" viewBox="0 0 170 100">
        <ellipse cx="88" cy="92" rx="76" ry="9" fill="url(#pz-shadow)" />
        <rect x="26" y="60" width="9" height="28" rx="3" fill="#5a6290" stroke={OL} strokeWidth="2.5" />
        <rect x="135" y="60" width="9" height="28" rx="3" fill="#5a6290" stroke={OL} strokeWidth="2.5" />
        <rect x="14" y="6" width="142" height="14" rx="5" fill="#b87b45" stroke={OL} strokeWidth="2.5" />
        <rect x="14" y="24" width="142" height="14" rx="5" fill="#a56d3b" stroke={OL} strokeWidth="2.5" />
        <rect x="10" y="44" width="150" height="18" rx="6" fill="#d19a5c" stroke={OL} strokeWidth="2.5" />
        <rect x="10" y="44" width="150" height="6" rx="3" fill="#ecc489" />
        <rect x="10" y="62" width="150" height="8" rx="3" fill="#8f5c30" stroke={OL} strokeWidth="2.5" />
        <rect x="8" y="42" width="12" height="30" rx="5" fill="#f2c14e" stroke={OL} strokeWidth="2.5" />
        <rect x="150" y="42" width="12" height="30" rx="5" fill="#f2c14e" stroke={OL} strokeWidth="2.5" />
      </symbol>
      <symbol id="p-lamp" viewBox="0 0 70 240">
        <ellipse cx="38" cy="230" rx="26" ry="8" fill="url(#pz-shadow)" />
        <rect x="27" y="216" width="16" height="14" rx="4" fill="#4a528a" stroke={OL} strokeWidth="2.5" />
        <rect x="31" y="40" width="8" height="178" rx="3" fill="#6068a0" stroke={OL} strokeWidth="2.5" />
        <rect x="31" y="40" width="3" height="178" fill="#8e96cc" />
        <circle cx="35" cy="30" r="40" fill="url(#pz-lamp)" />
        <rect x="21" y="16" width="28" height="30" rx="9" fill="#ffe9a8" stroke={OL} strokeWidth="2.5" />
        <rect x="21" y="16" width="10" height="30" rx="5" fill="#fff6d2" />
        <rect x="17" y="10" width="36" height="9" rx="4" fill="#f2c14e" stroke={OL} strokeWidth="2.5" />
      </symbol>
      <symbol id="p-bollard" viewBox="0 0 30 72">
        <ellipse cx="15" cy="66" rx="14" ry="5" fill="url(#pz-shadow)" />
        <rect x="6" y="22" width="18" height="42" rx="6" fill="#5a6290" stroke={OL} strokeWidth="2.5" />
        <rect x="6" y="22" width="6" height="42" rx="3" fill="#7c86c2" />
        <circle cx="15" cy="14" r="16" fill="url(#pz-lamp)" />
        <rect x="6" y="6" width="18" height="16" rx="6" fill="#ffe9a8" stroke={OL} strokeWidth="2.5" />
      </symbol>
      <symbol id="p-planter" viewBox="0 0 200 130">
        <ellipse cx="102" cy="118" rx="92" ry="10" fill="url(#pz-shadow)" />
        {lobe(52, 56, 34, '#2b6f48', '#3f9a5a', '#7fd081')}
        {lobe(148, 56, 34, '#2b6f48', '#3f9a5a', '#7fd081')}
        {lobe(100, 42, 40, '#2b6f48', '#3f9a5a', '#7fd081')}
        {[[72, 36, '#ff8fb8'], [124, 30, '#ffe08a'], [96, 58, '#ff8fb8'], [148, 50, '#fff'], [48, 48, '#ffe08a']].map(([x, y, c], i) => (
          <circle key={i} cx={x as number} cy={y as number} r="4.5" fill={c as string} stroke={OL} strokeWidth="1.5" />
        ))}
        <rect x="12" y="76" width="176" height="42" rx="10" fill="#c9c4dc" stroke={OL} strokeWidth="3" />
        <rect x="12" y="76" width="176" height="14" rx="7" fill="#e7e3f4" stroke={OL} strokeWidth="3" />
        <rect x="136" y="90" width="52" height="28" rx="8" fill="#a39fc2" />
        <rect x="12" y="96" width="176" height="6" fill="#f2c14e" stroke={OL} strokeWidth="2" />
      </symbol>
      <symbol id="p-kiosk" viewBox="0 0 150 230">
        <ellipse cx="80" cy="220" rx="62" ry="10" fill="url(#pz-shadow)" />
        <rect x="22" y="148" width="106" height="68" rx="14" fill="#3a47a8" stroke={OL} strokeWidth="3" />
        <rect x="22" y="148" width="34" height="68" rx="14" fill="#5361c6" />
        <rect x="22" y="148" width="106" height="12" rx="6" fill="#f2c14e" stroke={OL} strokeWidth="2.5" />
        <rect x="46" y="176" width="58" height="22" rx="6" fill="#1c2366" stroke={OL} strokeWidth="2.5" />
        <circle cx="75" cy="187" r="5" fill="#5ce1ff" />
        <rect x="32" y="30" width="86" height="124" rx="14" fill="#1c2366" stroke={OL} strokeWidth="3" />
        <rect x="40" y="38" width="70" height="104" rx="8" fill="url(#pz-screen)" />
        <rect x="46" y="48" width="38" height="7" rx="3.5" fill="#fff" opacity=".9" />
        <rect x="46" y="62" width="56" height="5" rx="2.5" fill="#fff" opacity=".6" />
        <rect x="46" y="72" width="48" height="5" rx="2.5" fill="#fff" opacity=".6" />
        <rect x="46" y="90" width="56" height="38" rx="6" fill="#fff" opacity=".3" />
        <rect x="26" y="20" width="98" height="14" rx="7" fill="#f2c14e" stroke={OL} strokeWidth="2.5" />
        <circle cx="75" cy="14" r="8" fill="#5ce1ff" stroke={OL} strokeWidth="2.5" />
      </symbol>
    </svg>
  )
}

// ---------- placement helpers ----------
type SymDef = { vw: number; vh: number; ax: number; ay: number }
const SYM: Record<string, SymDef> = {
  'p-tree0': { vw: 220, vh: 300, ax: 112, ay: 288 },
  'p-tree1': { vw: 220, vh: 300, ax: 112, ay: 288 },
  'p-bush': { vw: 120, vh: 80, ax: 62, ay: 74 },
  'p-bench': { vw: 170, vh: 100, ax: 88, ay: 90 },
  'p-lamp': { vw: 70, vh: 240, ax: 38, ay: 228 },
  'p-bollard': { vw: 30, vh: 72, ax: 15, ay: 64 },
  'p-planter': { vw: 200, vh: 130, ax: 102, ay: 116 },
  'p-kiosk': { vw: 150, vh: 230, ax: 80, ay: 216 },
}
function Sym({ id, x, y, s = 1 }: { id: string; x: number; y: number; s?: number }) {
  const d = SYM[id]
  return (
    <svg
      viewBox={`0 0 ${d.vw} ${d.vh}`}
      width={d.vw * s}
      height={d.vh * s}
      style={{ position: 'absolute', left: x - d.ax * s, top: y - d.ay * s, zIndex: Math.round(y), overflow: 'visible' }}
    >
      <use href={`#${id}`} width={d.vw} height={d.vh} />
    </svg>
  )
}
const At = ({ x, y, z, children, className, style }: { x: number; y: number; z?: number; children: ReactNode; className?: string; style?: CSSProperties }) => (
  <div className={className} style={{ position: 'absolute', left: 0, top: 0, transform: `translate3d(${x}px, ${y}px, 0)`, zIndex: Math.round(z ?? y), ...style }}>
    {children}
  </div>
)

// ---------- buildings ----------
function Building({ b }: { b: BuildingDef }) {
  const { w, roofH, faceH } = b
  const total = roofH + faceH
  const roof = b.tone ? ['#6f78b8', '#8d95cf', '#555d9c'] : ['#7a80b4', '#9aa1d6', '#5c6398']
  const face = b.tone ? ['#d3d7ec', '#e9ecf8', '#b4b9d8'] : ['#dcd5e4', '#f1ebf6', '#bcb3cc']
  const faceTop = roofH + 8
  const cols = Math.floor((w - 40) / 62)
  const cw = (w - 40) / cols
  const lit = (i: number, j: number) => (i * 7 + j * 13 + b.x) % 5 < 3
  return (
    <svg viewBox={`0 0 ${w} ${total + 24}`} width={w} height={total + 24} style={{ position: 'absolute', left: b.x, top: b.base - total, zIndex: b.base, overflow: 'visible' }}>
      <ellipse cx={w / 2} cy={total + 8} rx={w / 2 + 10} ry="14" fill="url(#pz-shadow)" />
      {/* roof, seen from above */}
      <rect x="0" y="0" width={w} height={roofH + 10} rx="14" fill={roof[0]} stroke={OL} strokeWidth="4" />
      <rect x="0" y="0" width={w} height="14" rx="7" fill={roof[1]} />
      <rect x="22" y="26" width={w - 44} height={roofH - 50} rx="8" fill={roof[2]} stroke={OL} strokeWidth="3" />
      {Array.from({ length: Math.floor((w - 120) / 56) }, (_, i) => (
        <g key={i}>
          <rect x={44 + i * 56} y="40" width="46" height={roofH - 78} rx="4" fill="#27307f" stroke={OL} strokeWidth="2.5" />
          <path d={`M${50 + i * 56} 46 L${64 + i * 56} 46 L${50 + i * 56} ${roofH - 46}Z`} fill="#6e8ef0" opacity=".6" />
        </g>
      ))}
      <rect x={w - 70} y="30" width="40" height="28" rx="5" fill="#c9cfe8" stroke={OL} strokeWidth="2.5" />
      <rect x={w - 66} y="34" width="14" height="20" rx="3" fill="#8e96cc" />
      <rect x="-6" y={roofH - 2} width={w + 12} height="18" rx="6" fill="#f2c14e" stroke={OL} strokeWidth="3" />
      <rect x="-6" y={roofH - 2} width={w + 12} height="6" rx="3" fill="#ffe08a" />
      {/* front face */}
      <rect x="0" y={faceTop} width={w} height={faceH - 8} rx="8" fill={face[0]} stroke={OL} strokeWidth="4" />
      <rect x="0" y={faceTop} width={w * 0.2} height={faceH - 8} rx="8" fill={face[1]} />
      <rect x={w * 0.78} y={faceTop + 14} width={w * 0.22} height={faceH - 22} fill={face[2]} opacity=".6" />
      <rect x="0" y={faceTop} width={w} height="22" fill="#1a1f55" opacity=".18" />
      {[0, 1].map((r) =>
        Array.from({ length: cols }, (_, i) => (
          <g key={`${r}${i}`}>
            <rect x={20 + i * cw + 6} y={faceTop + 34 + r * 58} width={cw - 12} height="44" rx="6" fill={lit(i, r) ? '#ffd98a' : '#3d6fb4'} stroke={OL} strokeWidth="2.5" />
            <rect x={20 + i * cw + 6} y={faceTop + 34 + r * 58} width={(cw - 12) * 0.35} height="44" rx="6" fill="#fff" opacity=".22" />
            <rect x={20 + i * cw + cw / 2 - 1} y={faceTop + 34 + r * 58} width="2" height="44" fill={OL} opacity=".45" />
          </g>
        )),
      )}
      {/* storefront and entrance */}
      <rect x="14" y={total - 66} width={w - 28} height="58" rx="8" fill="#2a2150" />
      <rect x="20" y={total - 60} width={w * 0.34} height="46" rx="5" fill="#ffd98a" />
      <rect x={w - 20 - w * 0.34} y={total - 60} width={w * 0.34} height="46" rx="5" fill="#ffd98a" />
      <rect x="20" y={total - 60} width={w * 0.12} height="46" rx="5" fill="#fff" opacity=".35" />
      <rect x={w / 2 - 38} y={total - 70} width="76" height="62" rx="10" fill="#1a1f55" stroke={OL} strokeWidth="3" />
      <rect x={w / 2 - 30} y={total - 62} width="60" height="54" rx="6" fill="#ffe9b0" />
      <path d={`M${w / 2} ${total - 62} V${total - 8}`} stroke={OL} strokeWidth="2.5" />
      <path d={`M${w / 2 - 54} ${total - 74} H${w / 2 + 54} L${w / 2 + 64} ${total - 98} H${w / 2 - 64}Z`} fill="#f2c14e" stroke={OL} strokeWidth="3" strokeLinejoin="round" />
      <text x={w / 2} y={total - 79} textAnchor="middle" fontFamily="'Big Shoulders Display Variable','Arial Narrow',sans-serif" fontWeight="800" fontSize="22" letterSpacing="2" fill={OL}>
        {b.name.toUpperCase()}
      </text>
      <rect x="0" y={total - 12} width={w} height="12" rx="4" fill="#6f78b8" stroke={OL} strokeWidth="3" />
    </svg>
  )
}

// ---------- animated set pieces ----------
function LampBanner({ x, y, i }: { x: number; y: number; i: number }) {
  const side = x < 1200 ? -1 : 1
  return (
    <>
      <Sym id="p-lamp" x={x} y={y} />
      <At x={x} y={y} z={y + 1}>
        <div style={{ position: 'absolute', left: side < 0 ? -62 : 4, top: -196, width: 58 }}>
          <svg viewBox="0 0 58 8" width="58" height="8" style={{ display: 'block', overflow: 'visible' }}>
            <rect width="58" height="8" rx="4" fill="#f2c14e" stroke={OL} strokeWidth="2" />
          </svg>
          <div className="pz-flag" style={cs({ ['--d' as string]: `${(i * 0.37) % 2.6}s`, ['--s' as string]: `${2.4 + (i % 3) * 0.3}s` })}>
            <svg viewBox="0 0 58 124" width="58" height="124" style={{ display: 'block', overflow: 'visible' }}>
              <path d="M2 0 H56 V112 L29 94 L2 112Z" fill="#3a47a8" stroke={OL} strokeWidth="3" strokeLinejoin="round" />
              <path d="M2 0 H18 V104 L2 112Z" fill="#5361c6" />
              <path d="M8 8 H50" stroke="#f2c14e" strokeWidth="3" strokeLinecap="round" />
              <text x="30" y="40" textAnchor="middle" fontFamily="'Big Shoulders Display Variable','Arial Narrow',sans-serif" fontWeight="800" fontSize="17" letterSpacing="1" fill="#f3efff">
                TEKRON
              </text>
              <text x="30" y="76" textAnchor="middle" fontFamily="'Big Shoulders Display Variable','Arial Narrow',sans-serif" fontWeight="800" fontSize="34" fill="#f2c14e">
                3.0
              </text>
            </svg>
          </div>
        </div>
      </At>
    </>
  )
}

function Kiosk({ x, y, i }: { x: number; y: number; i: number }) {
  return (
    <>
      <Sym id="p-kiosk" x={x} y={y} />
      <At x={x} y={y} z={y + 1}>
        <div className="pz-shimmer" style={cs({ position: 'absolute', left: -35, top: -178, width: 70, height: 104, background: 'linear-gradient(115deg, transparent 20%, rgba(255,255,255,.55) 45%, transparent 70%)', borderRadius: 8, ['--d' as string]: `${i * 0.9}s` })} />
      </At>
    </>
  )
}

function Fountain({ x, y }: { x: number; y: number }) {
  return (
    <At x={x} y={y + 112}>
      <svg viewBox="-170 -260 340 330" width="340" height="330" style={{ position: 'absolute', left: -170, top: -262, overflow: 'visible' }}>
        <ellipse cx="6" cy="-30" rx="190" ry="108" fill="url(#pz-shadow)" />
        <path d="M-156 -118 A156 96 0 0 0 156 -118 V-96 A156 96 0 0 1 -156 -96Z" fill="#b4b0d0" stroke={OL} strokeWidth="3.5" />
        <path d="M-156 -118 A156 96 0 0 0 -40 -26 V-4 A156 96 0 0 1 -156 -96Z" fill="#d6d3ea" />
        <ellipse cx="0" cy="-118" rx="156" ry="96" fill="#e3e0f2" stroke={OL} strokeWidth="3.5" />
        <ellipse cx="0" cy="-114" rx="132" ry="80" fill="#2b86d6" stroke={OL} strokeWidth="3" />
        <ellipse cx="0" cy="-108" rx="124" ry="70" fill="#5cc3f0" />
        <path d="M-96 -112 Q-40 -150 40 -142" fill="none" stroke="#fff" strokeWidth="5" strokeLinecap="round" opacity=".55" />
        <ellipse cx="0" cy="-112" rx="52" ry="32" fill="#c9c4dc" stroke={OL} strokeWidth="3" />
        <rect x="-20" y="-196" width="40" height="86" rx="10" fill="#aaa6cc" stroke={OL} strokeWidth="3" />
        <rect x="-20" y="-196" width="12" height="86" rx="6" fill="#d6d3ea" />
        <ellipse cx="0" cy="-196" rx="38" ry="12" fill="#f2c14e" stroke={OL} strokeWidth="3" />
        {/* armillary sphere */}
        <ellipse cx="0" cy="-236" rx="40" ry="40" fill="none" stroke={OL} strokeWidth="9" />
        <ellipse cx="0" cy="-236" rx="40" ry="40" fill="none" stroke="#f2c14e" strokeWidth="5" />
        <ellipse cx="0" cy="-236" rx="40" ry="14" fill="none" stroke={OL} strokeWidth="8" />
        <ellipse cx="0" cy="-236" rx="40" ry="14" fill="none" stroke="#ffe08a" strokeWidth="4" />
        <ellipse cx="0" cy="-236" rx="14" ry="40" fill="none" stroke={OL} strokeWidth="8" />
        <ellipse cx="0" cy="-236" rx="14" ry="40" fill="none" stroke="#f2c14e" strokeWidth="4" />
        <circle cx="0" cy="-236" r="12" fill="#5ce1ff" stroke={OL} strokeWidth="3" />
        {[-1, 1].map((s) => (
          <path key={s} d={`M${s * 14} -192 Q${s * 80} -226 ${s * 100} -128`} fill="none" stroke="#e8fbff" strokeWidth="6" strokeLinecap="round" opacity=".85" />
        ))}
      </svg>
      <div className="pz-ripple" style={cs({ position: 'absolute', left: -90, top: -178, width: 180, height: 90, borderRadius: '50%', border: '3px solid rgba(255,255,255,.7)' })} />
      <div className="pz-ripple" style={cs({ position: 'absolute', left: -90, top: -178, width: 180, height: 90, borderRadius: '50%', border: '3px solid rgba(255,255,255,.7)', ['--d' as string]: '1.7s' })} />
      {[[-40, 0], [10, 0.7], [-10, 1.3], [44, 1.9], [26, 0.3]].map(([dx, d], i) => (
        <i key={i} className="pz-mote" style={cs({ left: dx as number, top: -330, ['--dx' as string]: `${(i - 2) * 14}px`, ['--d' as string]: `${d}s`, ['--s' as string]: `${2.2 + i * 0.2}s` })} />
      ))}
    </At>
  )
}

function Stage({ x, y, w }: { x: number; y: number; w: number }) {
  const h = 330
  return (
    <At x={x} y={y}>
      <div style={{ position: 'absolute', left: -w / 2 - 30, top: -h, width: w + 60 }}>
        {/* beams drawn first so the truss sits in front */}
        {[[60, -14, 8, 0], [w + 0, 14, -8, 1.2]].map(([bx, a0, a1, d], i) => (
          <div
            key={i}
            className="pz-beam"
            style={cs({ position: 'absolute', left: (bx as number) - 20, top: 100, width: 80, height: 240, ['--a0' as string]: `${a0}deg`, ['--a1' as string]: `${a1}deg`, ['--d' as string]: `${d}s`, ['--s' as string]: `${4.6 + i}s` })}
          >
            <svg viewBox="0 0 80 240" width="80" height="240" style={{ display: 'block' }}>
              <defs>
                <linearGradient id={`pz-bm${i}`} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0" stopColor={i ? '#ff8fd0' : '#8ff6ff'} stopOpacity=".55" />
                  <stop offset="1" stopColor={i ? '#ff8fd0' : '#8ff6ff'} stopOpacity="0" />
                </linearGradient>
              </defs>
              <path d="M32 0 H48 L80 240 H0Z" fill={`url(#pz-bm${i})`} />
            </svg>
          </div>
        ))}
        <svg viewBox={`-30 0 ${w + 60} ${h}`} width={w + 60} height={h} style={{ position: 'relative', display: 'block', overflow: 'visible' }}>
          <ellipse cx={w / 2} cy={h - 4} rx={w / 2 + 30} ry="16" fill="url(#pz-shadow)" />
          {/* deck: top face then front face */}
          <rect x="0" y={h - 150} width={w} height="112" rx="10" fill="#6a72b8" stroke={OL} strokeWidth="3.5" />
          <rect x="0" y={h - 150} width={w} height="18" rx="9" fill="#8d95cf" />
          <rect x="22" y={h - 120} width={w - 44} height="62" rx="6" fill="#4a528f" opacity=".6" />
          <rect x="0" y={h - 44} width={w} height="38" rx="8" fill="#2a3190" stroke={OL} strokeWidth="3.5" />
          <rect x="0" y={h - 44} width={w} height="9" rx="4" fill="#f2c14e" stroke={OL} strokeWidth="2" />
          {Array.from({ length: 7 }, (_, i) => (
            <circle key={i} cx={24 + i * ((w - 48) / 6)} cy={h - 22} r="5" fill="#ffe9b0" stroke={OL} strokeWidth="1.5" />
          ))}
          {/* speakers */}
          {[34, w - 34].map((sx) => (
            <g key={sx}>
              <rect x={sx - 22} y={h - 158} width="44" height="64" rx="7" fill="#1c2366" stroke={OL} strokeWidth="3" />
              <circle cx={sx} cy={h - 138} r="11" fill="#3a47a8" stroke={OL} strokeWidth="2.5" />
              <circle cx={sx} cy={h - 110} r="7" fill="#3a47a8" stroke={OL} strokeWidth="2.5" />
            </g>
          ))}
          {/* truss: two columns and a header beam */}
          {[0, w].map((cx) => (
            <g key={cx}>
              <rect x={cx - 11} y="34" width="22" height={h - 40} rx="4" fill="#9aa1d6" stroke={OL} strokeWidth="3" />
              <path d={Array.from({ length: 9 }, (_, k) => `M${cx - 11} ${44 + k * 28} L${cx + 11} ${68 + k * 28}`).join(' ')} stroke={OL} strokeWidth="2" fill="none" />
            </g>
          ))}
          <rect x={-18} y="24" width={w + 36} height="30" rx="8" fill="#b9bfe8" stroke={OL} strokeWidth="3.5" />
          <path d={Array.from({ length: 12 }, (_, k) => `M${-12 + k * ((w + 24) / 12)} 26 L${-12 + (k + 0.5) * ((w + 24) / 12)} 52`).join(' ')} stroke={OL} strokeWidth="2" fill="none" />
          <rect x={w / 2 - 70} y="0" width="140" height="26" rx="8" fill="#f2c14e" stroke={OL} strokeWidth="3" />
          <text x={w / 2} y="21" textAnchor="middle" fontFamily="'Big Shoulders Display Variable','Arial Narrow',sans-serif" fontWeight="800" fontSize="22" letterSpacing="2" fill={OL}>
            TEKRON 3.0
          </text>
          {[40, 100, w - 100, w - 40].map((lx, k) => (
            <g key={lx}>
              <rect x={lx - 12} y="52" width="24" height="26" rx="6" fill="#1c2366" stroke={OL} strokeWidth="2.5" />
              <ellipse cx={lx} cy="80" rx="9" ry="5" fill={k % 2 ? '#ff8fd0' : '#8ff6ff'} />
            </g>
          ))}
        </svg>
      </div>
    </At>
  )
}

// ---------- ground ----------
function Ground() {
  const avenue = { x: 1060, w: 280 }
  return (
    <svg width={W} height={H} className="absolute inset-0">
      <defs>
        <pattern id="pz-lawn" width="240" height="120" patternUnits="userSpaceOnUse">
          <rect width="240" height="120" fill="#4f9a5c" />
          <rect y="60" width="240" height="60" fill="#58a564" />
          <circle cx="40" cy="30" r="3" fill="#3f8450" />
          <circle cx="160" cy="90" r="3" fill="#6bb874" />
          <circle cx="210" cy="40" r="2.5" fill="#3f8450" />
        </pattern>
        <pattern id="pz-tile" width="160" height="160" patternUnits="userSpaceOnUse">
          <rect width="160" height="160" fill="#ead7ae" />
          <path d="M0 0 H160 M0 0 V160" stroke="#cfb685" strokeWidth="3" />
          <path d="M80 26 L134 80 L80 134 L26 80Z" fill="#f2e3c0" stroke="#d6bd8c" strokeWidth="3" />
          <circle cx="80" cy="80" r="6" fill="#e6b94d" opacity=".85" />
          <circle cx="0" cy="0" r="5" fill="#d9c08f" />
        </pattern>
        <pattern id="pz-ave" width="100" height="100" patternUnits="userSpaceOnUse">
          <rect width="100" height="100" fill="#2b3375" />
          <path d="M0 0 H100 M0 0 V100" stroke="#38419a" strokeWidth="3" />
          <path d="M50 14 L86 50 L50 86 L14 50Z" fill="none" stroke="#3a43a0" strokeWidth="2.5" />
        </pattern>
        <radialGradient id="pz-pool">
          <stop offset="0" stopColor="#ffcf7a" stopOpacity=".55" />
          <stop offset="1" stopColor="#ffcf7a" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="pz-pad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#6b73ad" />
          <stop offset="1" stopColor="#3b4380" />
        </linearGradient>
      </defs>
      <rect width={W} height={H} fill="url(#pz-lawn)" />
      {/* plaza paving with a curb */}
      <rect x="196" y="426" width={W - 392} height="1668" rx="64" fill="#a98c5a" />
      <rect x="204" y="420" width={W - 408} height="1664" rx="60" fill="url(#pz-tile)" stroke="#bfa26c" strokeWidth="4" />
      {/* launch pad */}
      <ellipse cx="1200" cy="716" rx="448" ry="206" fill="#262c6e" stroke="#10133a" strokeWidth="5" />
      <ellipse cx="1200" cy="706" rx="440" ry="196" fill="url(#pz-pad)" stroke="#f2c14e" strokeWidth="7" />
      <ellipse cx="1200" cy="706" rx="392" ry="170" fill="none" stroke="#10133a" strokeWidth="3" strokeDasharray="26 16" opacity=".6" />
      <ellipse cx="1200" cy="706" rx="300" ry="130" fill="none" stroke="#f2c14e" strokeWidth="3" opacity=".5" />
      {Array.from({ length: 24 }, (_, i) => {
        const a = (i / 24) * Math.PI * 2
        return <circle key={i} cx={1200 + Math.cos(a) * 416} cy={706 + Math.sin(a) * 183} r="6" fill={i % 2 ? '#ffe9b0' : '#5ce1ff'} stroke="#10133a" strokeWidth="2" />
      })}
      {/* avenue: from the spawn ring to the pad */}
      <path d={`M${avenue.x} 2084 V800 Q${avenue.x} 760 ${avenue.x + 20} 744 H${avenue.x + avenue.w - 20} Q${avenue.x + avenue.w} 760 ${avenue.x + avenue.w} 800 V2084Z`} fill="#10133a" opacity=".9" />
      <rect x={avenue.x + 6} y="796" width={avenue.w - 12} height="1288" fill="url(#pz-ave)" />
      <path d={`M${avenue.x + 6} 796 V2084 M${avenue.x + avenue.w - 6} 796 V2084`} stroke="#f2c14e" strokeWidth="6" />
      <path d={`M${avenue.x + 30} 796 V2084 M${avenue.x + avenue.w - 30} 796 V2084`} stroke="#5ce1ff" strokeWidth="2" opacity=".5" />
      {/* spawn ring */}
      <ellipse cx="1200" cy="1932" rx="112" ry="52" fill="#1a1f55" stroke="#f2c14e" strokeWidth="5" />
      <ellipse cx="1200" cy="1932" rx="86" ry="38" fill="none" stroke="#5ce1ff" strokeWidth="3" opacity=".8" />
      {Array.from({ length: 12 }, (_, i) => {
        const a = (i / 12) * Math.PI * 2
        return <path key={i} d={`M${1200 + Math.cos(a) * 96} ${1932 + Math.sin(a) * 43} L${1200 + Math.cos(a) * 108} ${1932 + Math.sin(a) * 49}`} stroke="#f2c14e" strokeWidth="4" strokeLinecap="round" />
      })}
      {/* warm light pools under the lamps and bollards */}
      {LAMPS.map(([x, y], i) => (
        <ellipse key={i} cx={x} cy={y - 4} rx="110" ry="56" fill="url(#pz-pool)" />
      ))}
      {BOLLARDS.map(([x, y], i) => (
        <ellipse key={i} cx={x} cy={y} rx="46" ry="22" fill="url(#pz-pool)" opacity=".7" />
      ))}
      {/* stage footing and fountain apron */}
      <ellipse cx={FOUNTAIN.x} cy={FOUNTAIN.y + 14} rx="236" ry="132" fill="#d9c391" stroke="#bfa26c" strokeWidth="4" />
      <ellipse cx={FOUNTAIN.x} cy={FOUNTAIN.y + 14} rx="206" ry="112" fill="none" stroke="#f2c14e" strokeWidth="3" opacity=".6" strokeDasharray="4 14" strokeLinecap="round" />
      <rect x={STAGE.x - STAGE.w / 2 - 40} y={STAGE.y - 160} width={STAGE.w + 80} height="190" rx="30" fill="#2b3375" opacity=".85" />
    </svg>
  )
}

function Chevrons() {
  const x0 = 1150
  const tile = encodeURIComponent(
    `<svg xmlns='http://www.w3.org/2000/svg' width='100' height='112' viewBox='0 0 100 112'><path d='M14 62 L50 30 L86 62 L86 80 L50 48 L14 80Z' fill='#f2c14e'/><path d='M14 62 L50 30 L86 62' fill='none' stroke='#fff6d2' stroke-width='3' stroke-linejoin='round' opacity='.9'/></svg>`,
  )
  return (
    <div
      aria-hidden
      className="pointer-events-none absolute overflow-hidden"
      style={{
        left: x0,
        top: 770,
        width: 100,
        height: 1160,
        zIndex: 1,
        WebkitMaskImage: 'linear-gradient(to bottom, transparent, #000 8%, #000 90%, transparent)',
        maskImage: 'linear-gradient(to bottom, transparent, #000 8%, #000 90%, transparent)',
      }}
    >
      <div className="pz-chev" style={{ backgroundImage: `url("data:image/svg+xml,${tile}")`, backgroundRepeat: 'repeat-y', backgroundSize: '100px 112px', opacity: 0.85 }} />
    </div>
  )
}

function PadPulse() {
  return <div className="pz-pad pointer-events-none absolute rounded-[50%] border-4 border-brass" style={{ left: 760, top: 510, width: 880, height: 392, zIndex: 1 }} />
}

// ---------- objects (y-sorted) ----------
const Objects = memo(function Objects() {
  return (
    <>
      <Sprite />
      <Chevrons />
      <PadPulse />
      {BUILDINGS.map((b) => (
        <Building key={b.name} b={b} />
      ))}
      {EDGE_TREES.map((t, i) => (
        <Sym key={i} id={t.v ? 'p-tree1' : 'p-tree0'} x={t.x} y={t.y} s={t.s} />
      ))}
      {EDGE_BUSHES.map((b, i) => (
        <Sym key={i} id="p-bush" x={b.x} y={b.y} s={1.1} />
      ))}
      {/* gardens flanking the time machine */}
      {[
        [750, 470, 1], [820, 640, 0], [700, 620, 1], [770, 690, 0],
        [1650, 470, 0], [1580, 640, 1], [1700, 620, 0], [1630, 690, 1],
      ].map(([x, y, v], i) => (
        <Sym key={i} id={i % 4 === 0 ? (v ? 'p-tree1' : 'p-tree0') : i % 2 ? 'p-bush' : 'p-planter'} x={x} y={y} s={i % 4 === 0 ? 0.9 : 1.1} />
      ))}
      <Fountain {...FOUNTAIN} />
      <Stage {...STAGE} />
      {KIOSKS.map((k, i) => (
        <Kiosk key={i} {...k} i={i} />
      ))}
      {BENCHES.map((b, i) => (
        <Sym key={i} id="p-bench" x={b.x} y={b.y} />
      ))}
      {PLANTERS.map((p, i) => (
        <Sym key={i} id="p-planter" x={p.x} y={p.y} s={1.1} />
      ))}
      {TREE_PLANTERS.map((p, i) => (
        <Fragment key={i}>
          <Sym id="p-tree1" x={p.x} y={p.y - 10} s={0.9} />
          <Sym id="p-planter" x={p.x} y={p.y} s={0.9} />
        </Fragment>
      ))}
      {BOLLARDS.map(([x, y], i) => (
        <Sym key={i} id="p-bollard" x={x} y={y} />
      ))}
      {LAMPS.map(([x, y], i) => (
        <LampBanner key={i} x={x} y={y} i={i} />
      ))}
    </>
  )
})

/** The ship is driven by scene state, so it sits outside the memoised static objects. */
export function PlazaObjects({ doorOpen }: { doorOpen: boolean }) {
  return (
    <>
      <Objects />
      <At x={TMP.left} y={TMP.top} z={TMP.z}>
        <TimeMachine doorOpen={doorOpen} />
      </At>
    </>
  )
}

export const PlazaGround = memo(Ground)

// ---------- overhead ----------
const STRANDS: { x1: number; x2: number; y: number; sag: number }[] = [1080, 1300, 1520, 1740].map((y) => ({ x1: 1028, x2: 1372, y: y - 205, sag: 38 }))
const bulbsOf = (s: { x1: number; x2: number; y: number; sag: number }, parity: number) => {
  const n = 9
  return Array.from({ length: n + 1 }, (_, i) => i)
    .filter((i) => i % 2 === parity)
    .map((i) => {
      const t = i / n
      return { x: s.x1 + (s.x2 - s.x1) * t, y: s.y + 4 * s.sag * t * (1 - t) + 6 }
    })
}
const FILL = ['#ffe9a8', '#ffb3d6', '#9ff0ff']

export const PlazaForeground = memo(function PlazaForeground() {
  return (
    <div className="absolute inset-0" style={{ width: W, height: H }}>
      {/* golden hour sliding into dusk: warm upper-left light, cool indigo toward the bottom */}
      <div
        className="absolute inset-0"
        style={{
          background:
            'radial-gradient(1400px 900px at 18% 8%, rgba(255,176,86,.20), transparent 70%), radial-gradient(1600px 1000px at 85% 100%, rgba(26,24,96,.34), transparent 70%), linear-gradient(to bottom, rgba(255,170,90,.06), rgba(40,30,110,.20))',
        }}
      />
      <svg width={W} height={H} className="absolute inset-0">
        {STRANDS.map((s, k) => (
          <g key={k}>
            <path d={`M${s.x1} ${s.y} Q${(s.x1 + s.x2) / 2} ${s.y + s.sag * 2} ${s.x2} ${s.y}`} fill="none" stroke="#2a2150" strokeWidth="3" />
            {[0, 1].map((p) => bulbsOf(s, p).map((b, i) => <circle key={`${p}${i}`} cx={b.x} cy={b.y} r="5" fill={FILL[(i + p + k) % 3]} stroke="#2a2150" strokeWidth="1.5" />))}
          </g>
        ))}
      </svg>
      {STRANDS.map((s, k) =>
        [0, 1].map((p) => (
          <div key={`${k}${p}`} className="pz-twinkle pointer-events-none absolute" style={cs({ left: s.x1 - 30, top: s.y - 20, width: s.x2 - s.x1 + 60, height: 120, ['--d' as string]: `${p * 1.1 + k * 0.3}s` })}>
            <svg width={s.x2 - s.x1 + 60} height="120" viewBox={`${s.x1 - 30} ${s.y - 20} ${s.x2 - s.x1 + 60} 120`} style={{ display: 'block' }}>
              {bulbsOf(s, p).map((b, i) => (
                <circle key={i} cx={b.x} cy={b.y} r="18" fill="url(#pz-lamp)" />
              ))}
            </svg>
          </div>
        )),
      )}
      {/* soft canopy shadows drifting is skipped: keep the overhead layer cheap */}
    </div>
  )
})
