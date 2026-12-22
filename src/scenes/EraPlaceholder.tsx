import { useEffect, type MouseEvent } from 'react'
import { Link } from 'react-router-dom'
import { leave, reveal } from '../lab/cinematic'
import { ERAS, yearLabel } from '../lib/eras'
import '../styles/era-placeholder.css'

// 1920: a chrome sunburst rising behind stepped arches.
function Sunburst() {
  return (
    <svg className="ep-art" viewBox="0 0 1200 520" preserveAspectRatio="xMidYMax slice" aria-hidden>
      <defs>
        <linearGradient id="ep-chrome" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#fff" /><stop offset="0.45" stopColor="#6d7480" /><stop offset="0.55" stopColor="#e8ecf2" /><stop offset="1" stopColor="#2a2e37" />
        </linearGradient>
        <radialGradient id="ep-fade" cx="600" cy="520" r="620" gradientUnits="userSpaceOnUse">
          <stop offset="0.3" stopColor="#c9d0da" stopOpacity="0.42" /><stop offset="1" stopColor="#c9d0da" stopOpacity="0" />
        </radialGradient>
      </defs>
      <g className="ep-rays" fill="url(#ep-fade)">
        {Array.from({ length: 36 }, (_, i) => <path key={i} d="M600 520 L578 -260 L622 -260 Z" transform={`rotate(${i * 10} 600 520)`} />)}
      </g>
      <g fill="#000" stroke="url(#ep-chrome)" strokeWidth="3">
        {[250, 200, 152, 108].map((r) => <path key={r} d={`M${600 - r} 522 A${r} ${r} 0 0 1 ${600 + r} 522`} />)}
      </g>
      <g stroke="#c9d0da" strokeOpacity="0.55">
        {[470, 488, 503, 514].map((y, i) => <path key={y} d={`M0 ${y} H${330 - i * 14} M${870 + i * 14} ${y} H1200`} />)}
      </g>
    </svg>
  )
}

const TOWERS = [[0, 90, 150], [95, 60, 240], [160, 110, 120], [275, 70, 310], [350, 95, 190], [450, 55, 260], [510, 130, 100], [645, 65, 340], [715, 100, 170], [820, 75, 280], [900, 120, 140], [1025, 60, 230], [1090, 110, 180]]

// 2199: a dead-signal skyline under rain.
function Skyline() {
  return (
    <>
      <svg className="ep-art" viewBox="0 0 1200 380" preserveAspectRatio="xMidYMax slice" aria-hidden>
        {TOWERS.map(([x, w, h], i) => (
          <g key={x}>
            <path d={`M${x} 380 V${380 - h + 14} L${x + 14} ${380 - h} H${x + w} V380 Z`} fill="#07080b" stroke="rgba(201,208,218,0.32)" />
            {i % 3 === 1 && <path d={`M${x + w / 2} ${380 - h} v-34`} stroke="rgba(201,208,218,0.5)" />}
            <path className="ep-windows" d={`M${x + w / 2} ${380 - h + 24} V370`} stroke="#c9d0da" strokeOpacity={i % 2 ? 0.5 : 0.22} strokeWidth="3" strokeDasharray="4 19 4 41" />
          </g>
        ))}
      </svg>
      <div className="ep-rain" aria-hidden />
      <div className="ep-scan" aria-hidden />
    </>
  )
}

export default function EraPlaceholder({ era }: { era: 'retro' | 'future' }) {
  const e = ERAS[era]
  useEffect(() => { document.title = `${e.name} — Tekron 3.0`; reveal() }, [e])
  const home = (ev: MouseEvent) => { if (!(ev.metaKey || ev.ctrlKey || ev.shiftKey || ev.altKey)) { ev.preventDefault(); leave(era === 'retro' ? 'retro' : 'dystopian') } }
  return (
    <section className="ep" data-era={era} aria-labelledby="ep-name">
      {era === 'retro' ? <Sunburst /> : <Skyline />}
      <div className="ep-copy">
        <p className="arr-year">{yearLabel(e.year)}</p>
        <h1 id="ep-name">{e.name}</h1>
        <p>{e.blurb}. This sector is still being built.</p>
        <Link to="/" className="btn btn-solid" onClick={home}>← Return to Time Lab</Link>
      </div>
    </section>
  )
}
