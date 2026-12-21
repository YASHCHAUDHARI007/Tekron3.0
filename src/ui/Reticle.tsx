// The logo's chronometer dial as a small HUD reticle: 60 ticks, every fifth long, four bright pips.
const TICKS = Array.from({ length: 60 }, (_, i) => i)

export default function Reticle({ idle = false }: { idle?: boolean }) {
  return (
    <svg className="reticle" viewBox="0 0 40 40" aria-hidden focusable="false">
      <g className="dial">
        <g className={idle ? 'dial-idle' : undefined}>
          {TICKS.map((i) => {
            const a = (i / 60) * Math.PI * 2
            const r0 = i % 5 ? 17 : 15
            return <line key={i} x1={20 + Math.sin(a) * r0} y1={20 - Math.cos(a) * r0} x2={20 + Math.sin(a) * 19} y2={20 - Math.cos(a) * 19} strokeWidth={i % 5 ? 0.8 : 1.6} opacity={i % 5 ? 0.6 : 1} />
          })}
        </g>
        {[0, 1, 2, 3].map((i) => <circle key={i} className="pip" cx={20 + Math.sin(i * Math.PI / 2) * 12} cy={20 - Math.cos(i * Math.PI / 2) * 12} r={1.4} />)}
      </g>
      <circle cx="20" cy="20" r="10" strokeWidth="1.1" opacity="0.8" />
      <circle className="pip" cx="20" cy="20" r="2.2" />
    </svg>
  )
}
