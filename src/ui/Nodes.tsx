import { zoom } from '../lab/cinematic'
import { useGame, type Drawer } from '../store/useGame'
import Reticle from './Reticle'

const LEFT: Drawer[] = ['COMPETITIONS', 'GALLERY', 'ABOUT']
const RIGHT: Drawer[] = ['SPONSORS', 'CONTACT', 'HOSPITALITY']

// Left rail reads [reticle][label][index]; the right rail mirrors it.
function Plate({ id, n, side }: { id: Drawer; n: number; side: 'l' | 'r' }) {
  return (
    <li>
      <button type="button" className={`plate plate-${side}`} onClick={() => useGame.getState().set({ drawer: id })}>
        <Reticle />
        <span className="plate-label">{id}</span>
        <span className="plate-index" aria-hidden>{String(n).padStart(2, '0')}</span>
      </button>
    </li>
  )
}

export default function Nodes() {
  const visible = useGame((s) => s.phase === 'hub')
  const rail = 'pointer-events-auto absolute top-1/2 flex -translate-y-1/2 flex-col gap-3 max-sm:top-28 max-sm:translate-y-0 max-sm:gap-2'
  return (
    <nav aria-label="Time Lab modules" inert={!visible} className="pointer-events-none fixed inset-0 z-20 transition-opacity duration-500" style={{ opacity: visible ? 1 : 0 }}>
      <ul className={`${rail} left-3 sm:left-7`}>
        {LEFT.map((id, i) => <Plate key={id} id={id} n={i + 1} side="l" />)}
      </ul>
      <ul className={`${rail} right-3 sm:right-7`}>
        {RIGHT.map((id, i) => <Plate key={id} id={id} n={i + 4} side="r" />)}
      </ul>
      <div className="pointer-events-auto absolute bottom-8 left-1/2 -translate-x-1/2 max-sm:bottom-24">
        <button type="button" className="launch" onClick={() => { zoom(1); useGame.getState().set({ phase: 'era', chat: false }) }}>
          <span className="tick tick-tl" aria-hidden /><span className="tick tick-tr" aria-hidden />
          <span className="tick tick-bl" aria-hidden /><span className="tick tick-br" aria-hidden />
          <Reticle idle />
          <span>
            <span className="launch-title">EVENTS</span>
            <span className="launch-sub">LAUNCH EXPEDITION · CHOOSE ERA</span>
          </span>
        </button>
      </div>
    </nav>
  )
}
