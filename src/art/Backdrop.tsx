import { useMemo } from 'react'

// Atmospheric 2027 dusk behind the host: gradient sky, three skyline layers with lit windows, haze, a floor glow.
function rng(seed: number) {
  let s = seed
  return () => (s = (s * 16807) % 2147483647) / 2147483647
}

function Skyline({ seed, base, h, col, win, density }: { seed: number; base: number; h: number; col: string; win: string; density: number }) {
  const shapes = useMemo(() => {
    const r = rng(seed)
    const out: { x: number; w: number; y: number; ant: boolean; lights: [number, number][] }[] = []
    let x = -20
    while (x < 1500) {
      const w = 28 + r() * 70
      const bh = h * (0.25 + r() * 0.75)
      const lights: [number, number][] = []
      for (let wy = base - bh + 8; wy < base - 6; wy += 11) for (let wx = x + 5; wx < x + w - 6; wx += 9) if (r() < density) lights.push([wx, wy])
      out.push({ x, w, y: base - bh, ant: r() < 0.14, lights })
      x += w + r() * 6
    }
    return out
  }, [seed, base, h, density])
  return (
    <g>
      {shapes.map((b, i) => (
        <g key={i}>
          <rect x={b.x} y={b.y} width={b.w} height={base - b.y + 2} fill={col} />
          {b.ant && <rect x={b.x + b.w / 2 - 1} y={b.y - 26} width="2" height="26" fill={col} />}
          {b.lights.map(([wx, wy], j) => (
            <rect key={j} x={wx} y={wy} width="4" height="5" fill={win} opacity={0.35 + ((i * 7 + j * 3) % 5) * 0.14} />
          ))}
        </g>
      ))}
    </g>
  )
}

export default function Backdrop() {
  return (
    <div className="absolute inset-0 overflow-hidden bg-ink" aria-hidden="true">
      <div className="absolute inset-0" style={{ background: 'linear-gradient(180deg,#070a2a 0%,#141a5c 30%,#4a2f86 58%,#c4577a 78%,#ffa56a 92%,#ffd08a 100%)' }} />
      <div className="absolute left-[58%] top-[56%] h-[60vmax] w-[60vmax] -translate-x-1/2 -translate-y-1/2 rounded-full" style={{ background: 'radial-gradient(circle,rgba(255,200,130,.55),rgba(255,150,110,.2) 35%,transparent 65%)' }} />
      <div className="absolute inset-x-0 top-0 h-1/2" style={{ background: 'radial-gradient(1.2px 1.2px at 12% 22%,#fff 50%,transparent),radial-gradient(1px 1px at 33% 12%,#fff 50%,transparent),radial-gradient(1.4px 1.4px at 61% 18%,#fff 50%,transparent),radial-gradient(1px 1px at 78% 8%,#fff 50%,transparent),radial-gradient(1.2px 1.2px at 90% 26%,#fff 50%,transparent),radial-gradient(1px 1px at 47% 30%,#fff 50%,transparent)', opacity: 0.7 }} />
      <svg className="absolute inset-x-0 bottom-0 h-[62%] w-full" viewBox="0 0 1440 520" preserveAspectRatio="xMidYMax slice">
        <g className="bd-drift-slow"><Skyline seed={11} base={400} h={250} col="#4a3a86" win="#ffd9a0" density={0.12} /></g>
        <rect x="0" y="260" width="1440" height="260" fill="url(#bd-haze)" />
        <defs>
          <linearGradient id="bd-haze" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#ff9a7a" stopOpacity="0" />
            <stop offset="0.6" stopColor="#ff9a7a" stopOpacity=".35" />
            <stop offset="1" stopColor="#ffb98a" stopOpacity=".15" />
          </linearGradient>
        </defs>
        <g className="bd-drift"><Skyline seed={29} base={450} h={320} col="#2a2268" win="#ffc27a" density={0.2} /></g>
        <Skyline seed={53} base={520} h={300} col="#10133a" win="#5ce1ff" density={0.16} />
      </svg>
      <span className="bd-drone absolute left-[18%] top-[34%] h-1.5 w-1.5 rounded-full bg-signal" />
      <span className="bd-drone absolute left-[72%] top-[26%] h-1.5 w-1.5 rounded-full bg-brass" style={{ animationDelay: '1.4s' }} />
      <div className="absolute inset-x-0 bottom-0 h-1/3" style={{ background: 'linear-gradient(180deg,transparent,rgba(16,19,58,.85))' }} />
    </div>
  )
}
