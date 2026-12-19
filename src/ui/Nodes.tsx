import { zoom } from '../lab/cinematic'
import { useGame, type Drawer } from '../store/useGame'
import { STATIONS, StationDefs } from './stations'

// Positions are screen fractions (-1..1 from centre); the hub camera is static so they stay anchored to the bay.
// land = landscape (columns either side of the bay), port = portrait (compact grid above the dialogue).
type Node = { id: 'EVENTS' | Drawer; land: [number, number]; port: [number, number] }
const NODES: Node[] = [
  { id: 'EVENTS', land: [0, 0.68], port: [0, 0.76] },
  { id: 'COMPETITIONS', land: [-0.85, 0.58], port: [-0.62, 0.47] },
  { id: 'SPONSORS', land: [0.85, 0.58], port: [0.62, 0.47] },
  { id: 'GALLERY', land: [-0.85, 0.0], port: [-0.62, 0.12] },
  { id: 'CONTACT', land: [0.85, 0.0], port: [0.62, 0.12] },
  { id: 'ABOUT', land: [-0.85, -0.58], port: [-0.62, -0.24] },
  { id: 'HOSPITALITY', land: [0.85, -0.58], port: [0.62, -0.24] },
]

export default function Nodes() {
  const visible = useGame((s) => s.phase === 'hub')
  return (
    <nav aria-label="Time Lab modules" inert={!visible} className="pointer-events-none fixed inset-0 z-20 transition-opacity duration-500" style={{ opacity: visible ? 1 : 0 }}>
      <StationDefs />
      {NODES.map((n, i) => {
        const primary = n.id === 'EVENTS'
        const Art = STATIONS[n.id]
        const style = (pos: [number, number]) => ({ left: `${50 + pos[0] * 50}%`, top: `${50 - pos[1] * 50}%` })
        return (
          <div key={n.id} className="node-pos pointer-events-auto absolute" style={{ ...style(n.land), '--pl': style(n.port).left, '--pt': style(n.port).top } as React.CSSProperties}>
            <button
              type="button"
              className={`node ${primary ? 'node-primary' : ''}`}
              style={{ '--d': `${-i * 0.9}s` } as React.CSSProperties}
              onClick={() => {
                const g = useGame.getState()
                if (primary) { zoom(1); g.set({ phase: 'era', line: 'era' }) }
                else g.set({ drawer: n.id as Drawer })
              }}
            >
              <span className="node-art" aria-hidden>
                <svg viewBox="8 8 104 104" focusable="false">
                  <ellipse className="node-under" cx="60" cy="99" rx="48" ry="15" />
                  <g className="node-bob"><Art /></g>
                </svg>
              </span>
              <span className="node-stem" aria-hidden />
              <span className="node-pill">
                <span className="node-label">{n.id}</span>
                {primary && <span className="node-sub">Board the Milano</span>}
              </span>
            </button>
          </div>
        )
      })}
    </nav>
  )
}
