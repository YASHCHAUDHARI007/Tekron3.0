import { api } from '../lib/api'
import { useGame } from '../store/useGame'

// Phase-1 scaffolding to walk the state machine; replaced by the HUD and in-world interactions.
export default function PhaseNav() {
  const { view, user, go, travel, signOut, setUser } = useGame()
  const btn = 'rounded-full border border-white/20 bg-black/40 px-4 py-2 text-sm backdrop-blur hover:bg-white/10'
  return (
    <div className="fixed inset-x-0 bottom-6 flex flex-wrap justify-center gap-2">
      <span className="self-center px-2 text-sm text-white/60">
        {user?.name} · {view}
      </span>
      {view === 'avatar' && (
        <button className={btn} onClick={async () => {
          setUser(await api.setAvatar('nova', '#7c5cff'))
          go('hub')
        }}>
          Confirm avatar
        </button>
      )}
      {view === 'hub' && (
        <button className={btn} onClick={() => go('cockpit')}>
          Enter time machine
        </button>
      )}
      {view === 'cockpit' &&
        (['retro', 'arabian', 'future'] as const).map((e) => (
          <button key={e} className={btn} onClick={() => travel(e)}>
            Travel → {e}
          </button>
        ))}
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
