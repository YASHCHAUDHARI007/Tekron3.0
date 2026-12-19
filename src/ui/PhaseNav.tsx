import { useGame } from '../store/useGame'

// Temporary world-view nav until the world HUD lands in Phase 4.
export default function PhaseNav() {
  const { view, user, go, signOut } = useGame()
  const btn = 'rounded-full border border-white/20 bg-black/40 px-4 py-2 text-sm backdrop-blur hover:bg-white/10'
  return (
    <div className="fixed inset-x-0 bottom-6 flex flex-wrap justify-center gap-2">
      <span className="self-center px-2 text-sm text-white/60">
        {user?.name} · {view}
      </span>
      {view === 'world' && (
        <button className={btn} onClick={() => go('cockpit')}>
          Return to time machine
        </button>
      )}
      <button className={btn} onClick={signOut}>
        Sign out
      </button>
    </div>
  )
}
