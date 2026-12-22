import { zoom } from '../lab/cinematic'
import { Link } from 'react-router-dom'
import { MODULES, type Module } from '../pages/modules'
import { useApp } from '../store/useApp'
import Reticle from './Reticle'

const LEFT = MODULES.slice(0, 3)
const RIGHT = MODULES.slice(3)

// Left rail reads [reticle][label][index]; the right rail mirrors it.
function Plate({ m, side }: { m: Module; side: 'l' | 'r' }) {
  return (
    <li>
      <Link to={m.path} className={`plate plate-${side}`}>
        <Reticle />
        <span className="plate-text">
          <span className="plate-label">{m.label.toUpperCase()}</span>
          <span className="plate-sub">{m.sub}</span>
        </span>
        <span className="plate-index" aria-hidden>{m.n}</span>
      </Link>
    </li>
  )
}

export default function Navigation() {
  const visible = useApp((s) => s.phase === 'hub')
  const chat = useApp((s) => s.chat) // Chitrangda stands where the right rail is
  const rail = 'rail pointer-events-auto absolute flex flex-col max-sm:gap-2'
  return (
    <nav aria-label="Time Lab modules" data-chat={chat || undefined} inert={!visible} className="pointer-events-none fixed inset-0 z-20 transition-opacity duration-[350ms]" style={{ opacity: visible ? 1 : 0 }}>
      <ul className={`${rail} rail-l`}>
        {LEFT.map((m) => <Plate key={m.path} m={m} side="l" />)}
      </ul>
      <ul className={`${rail} rail-r transition-opacity duration-300`} inert={chat} style={{ opacity: chat ? 0 : 1, pointerEvents: chat ? 'none' : undefined }}>
        {RIGHT.map((m) => <Plate key={m.path} m={m} side="r" />)}
      </ul>
      <div className="pointer-events-auto absolute bottom-8 left-1/2 -translate-x-1/2 max-sm:bottom-24">
        <button type="button" className="launch" onClick={() => { zoom(1); useApp.getState().set({ phase: 'era', chat: false }) }}>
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
