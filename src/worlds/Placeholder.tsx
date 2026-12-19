import { useGame } from '../store/useGame'
import { ERAS } from './eras'

/** Era under construction: keeps the player from getting stuck until the world is built. */
export default function Placeholder() {
  const era = useGame((s) => s.era)
  const go = useGame((s) => s.go)
  const e = ERAS[era ?? 'retro']
  return (
    <div className="absolute inset-0 grid place-items-center p-6 text-center" style={{ background: e.colors.bg, color: e.colors.text }}>
      <div>
        <h1 className={`${e.font} text-4xl`} style={{ color: e.colors.main }}>
          {e.name}
        </h1>
        <p className={`${e.bodyFont} mt-3 text-lg`}>This era is still under construction.</p>
        <button
          onClick={() => go('cockpit')}
          className="mt-6 min-h-11 rounded-full border-2 px-7 font-display text-lg font-bold outline-none focus-visible:ring-2 focus-visible:ring-signal"
          style={{ borderColor: e.colors.main, color: e.colors.main }}
        >
          Return to time machine
        </button>
      </div>
    </div>
  )
}
