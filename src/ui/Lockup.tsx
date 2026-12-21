import { useLayoutEffect, useRef } from 'react'

// Animated Tekron 3.0 lockup. The halftone triangle is the logo raster with its clock painted out; the dial
// rings, cardinal nodes and every clock hand are vector so they can move.
const TICKS = Array.from({ length: 60 }, (_, i) => i)
const ARCS = [[-62, -28], [28, 62], [118, 152], [208, 242]] // bright arc segments at 10, 2, 4 and 8 o'clock
const P = { x: 100, y: 105.4 } // emblem clock pivot (measured on the logo)
const W = { x: 260, y: 50.5 } // clock pivot inside the "o" of the wordmark (image px)

const arc = (r: number, a0: number, a1: number) => {
  const p = (a: number) => `${100 + r * Math.sin((a * Math.PI) / 180)} ${100 - r * Math.cos((a * Math.PI) / 180)}`
  return `M${p(a0)} A${r} ${r} 0 0 1 ${p(a1)}`
}

// Both clocks show local time. Layout effect: the hands are set before first paint, never a flash of 12:00.
function useClock(hands: React.RefObject<SVGGElement[]>) {
  useLayoutEffect(() => {
    const set = () => {
      const d = new Date()
      const m = d.getMinutes() + d.getSeconds() / 60, h = (d.getHours() % 12) + m / 60
      for (const g of hands.current) {
        const k = g.dataset.hand, deg = k === 's' ? d.getSeconds() * 6 : k === 'm' ? m * 6 : h * 30
        // keep turning forward through 60 -> 0 instead of spinning back
        const prev = Number(g.dataset.deg ?? deg)
        const next = prev + ((((deg - prev) % 360) + 360) % 360)
        g.dataset.deg = String(next)
        g.style.transform = `rotate(${next}deg)`
      }
    }
    set()
    const id = setInterval(set, 1000)
    return () => clearInterval(id)
  }, [hands])
}

export default function Lockup() {
  const hands = useRef<SVGGElement[]>([])
  const dial = useRef<SVGGElement>(null)
  const add = (el: SVGGElement | null) => { if (el && !hands.current.includes(el)) hands.current.push(el) }
  useClock(hands)

  // hover: the outer dial spins up smoothly and settles back (playbackRate keeps its phase, so no jump)
  const spin = (to: number) => {
    const a = dial.current?.getAnimations()[0]
    if (!a) return
    const from = a.playbackRate, t0 = performance.now(), dur = to > 1 ? 450 : 1400
    const step = (now: number) => {
      const k = Math.min(1, (now - t0) / dur)
      a.updatePlaybackRate(from + (to - from) * (1 - (1 - k) ** 3))
      if (k < 1) requestAnimationFrame(step)
    }
    requestAnimationFrame(step)
  }

  return (
    <div className="lockup" onPointerEnter={() => spin(7)} onPointerLeave={() => spin(1)}>
      <svg className="emblem" viewBox="0 0 200 200" aria-hidden focusable="false">
        <defs>
          <clipPath id="emb-disc"><circle cx="100" cy="100" r="68" /></clipPath>
          <linearGradient id="emb-sheen" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0.38" stopColor="#fff" stopOpacity="0" />
            <stop offset="0.5" stopColor="#fff" stopOpacity="0.22" />
            <stop offset="0.62" stopColor="#fff" stopOpacity="0" />
          </linearGradient>
        </defs>
        <circle cx="100" cy="100" r="98" fill="#000" />
        <g ref={dial} className="emb-ticks">
          {TICKS.map((i) => {
            const a = (i / 60) * Math.PI * 2, r0 = i % 5 ? 88 : 84
            return <line key={i} x1={100 + Math.sin(a) * r0} y1={100 - Math.cos(a) * r0} x2={100 + Math.sin(a) * 93} y2={100 - Math.cos(a) * 93} strokeWidth={i % 5 ? 0.9 : 1.8} opacity={i % 5 ? 0.55 : 0.95} />
          })}
        </g>
        <g className="emb-arcs">
          <circle cx="100" cy="100" r="78" strokeWidth="0.8" opacity="0.4" />
          {ARCS.map(([a0, a1]) => <path key={a0} d={arc(78, a0, a1)} strokeWidth="2.6" strokeLinecap="round" />)}
        </g>
        {[0, 90, 180, 270].map((a, i) => (
          <circle key={a} className="emb-node" style={{ animationDelay: `${i}s` }} r="2.6"
            cx={100 + Math.sin((a * Math.PI) / 180) * 72} cy={100 - Math.cos((a * Math.PI) / 180) * 72} />
        ))}
        <image href="/images/tekron-emblem-core.png" x="32" y="32" width="136" height="136" />
        <g clipPath="url(#emb-disc)"><rect className="emb-sheen" x="-40" y="-40" width="280" height="280" fill="url(#emb-sheen)" /></g>
        <g className="emb-clock">
          {/* each hand: a black halo under a white blade, so it reads over the halftone triangle */}
          {([['h', 34, 6.4], ['m', 54, 4.2]] as const).map(([k, len, w]) => (
            <g key={k} ref={add} data-hand={k} className="hand" style={{ transformOrigin: `${P.x}px ${P.y}px` }}>
              <line className="halo" x1={P.x} y1={P.y + 6} x2={P.x} y2={P.y - len} strokeWidth={w + 3.5} />
              <line x1={P.x} y1={P.y + 6} x2={P.x} y2={P.y - len} strokeWidth={w} />
            </g>
          ))}
          <g ref={add} data-hand="s" className="hand" style={{ transformOrigin: `${P.x}px ${P.y}px` }}>
            <line className="halo" x1={P.x} y1={P.y + 14} x2={P.x} y2={P.y - 64} strokeWidth="3.6" />
            <line x1={P.x} y1={P.y + 14} x2={P.x} y2={P.y - 64} strokeWidth="1.4" />
            <circle cx={P.x} cy={P.y - 64} r="2.4" className="tip" />
          </g>
          <circle cx={P.x} cy={P.y} r="5" className="cap" strokeWidth="2.2" />
        </g>
      </svg>
      <div className="relative">
        <h1 className="lockup-title">
          <img src="/images/tekron-wordmark.png" alt="Tekron 3.0" width={520} height={78} />
          <svg viewBox="0 0 520 78" aria-hidden focusable="false">
            <g ref={add} data-hand="m" className="hand" style={{ transformOrigin: `${W.x}px ${W.y}px` }}><line x1={W.x} y1={W.y} x2={W.x} y2={W.y - 12.5} strokeWidth="2.6" strokeLinecap="round" /></g>
            <g ref={add} data-hand="h" className="hand" style={{ transformOrigin: `${W.x}px ${W.y}px` }}><line x1={W.x} y1={W.y} x2={W.x} y2={W.y - 8.5} strokeWidth="4" strokeLinecap="round" /></g>
          </svg>
        </h1>
        <p className="lockup-sub">A JOURNEY THROUGH TIME</p>
        <svg className="lockup-trace" width="220" height="30" viewBox="0 0 220 30" aria-hidden focusable="false">
          <path d="M0 8 H80 L96 24 H214" />
          <circle cx="216" cy="24" r="2" />
        </svg>
      </div>
    </div>
  )
}
