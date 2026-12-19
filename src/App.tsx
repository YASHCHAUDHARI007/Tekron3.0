import { Suspense, lazy, useEffect } from 'react'
import { useGame } from './store/useGame'
import Backdrop from './art/Backdrop'
import Host from './scenes/Host'

const Machine = lazy(() => import('./scenes/machine/Machine'))
const EraPage = lazy(() => import('./scenes/EraPage'))

export default function App() {
  const view = useGame((s) => s.view)
  const sound = useGame((s) => s.sound)
  useEffect(() => {
    void useGame.getState().boot()
  }, [])

  return (
    <main className="fixed inset-0 overflow-hidden bg-ink">
      {view === 'boot' && <Backdrop />}
      {view === 'host' && <Host />}
      <Suspense fallback={<div className="absolute inset-0 bg-ink" />}>
        {view === 'machine' && <Machine />}
        {view === 'era' && <EraPage />}
      </Suspense>
      <button
        type="button"
        aria-pressed={sound}
        onClick={() => useGame.getState().toggleSound()}
        className="fixed right-3 top-3 z-40 min-h-11 cursor-pointer border-2 border-mute/50 bg-ink/70 px-3 text-sm text-paper hover:border-signal"
      >
        Sound {sound ? 'on' : 'off'}
      </button>
      {import.meta.env.VITE_DEMO_MODE === 'true' && (
        <p className="pointer-events-none fixed bottom-1 left-1/2 z-50 -translate-x-1/2 rounded-full border border-brass/50 bg-ink/85 px-3 py-1 text-xs text-paper">
          Preview build: not connected to the Tekron server
        </p>
      )}
    </main>
  )
}
