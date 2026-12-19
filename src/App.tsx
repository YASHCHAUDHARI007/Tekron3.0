import { Suspense, lazy, useEffect } from 'react'
import WarpCanvas from './engine/WarpCanvas'
import { useGame } from './store/useGame'
import AuthScreen from './ui/AuthScreen'
import AvatarPicker from './ui/AvatarPicker'

const Hub = lazy(() => import('./scenes/hub/Hub'))
const Cockpit = lazy(() => import('./scenes/cockpit/Cockpit'))
// shortcut: every era shows the under-construction screen until its world is built (Phase 4+)
const WorldScene = lazy(() => import('./worlds/Placeholder'))

export default function App() {
  const view = useGame((s) => s.view)
  const boot = useGame((s) => s.boot)
  const accent = useGame((s) => s.draftAccent)
  useEffect(() => {
    boot()
  }, [boot])

  return (
    <main className="fixed inset-0 overflow-hidden bg-ink">
      {(view === 'boot' || view === 'auth' || view === 'avatar') && (
        <div className="absolute inset-0">
          <WarpCanvas {...(view === 'avatar' ? { glow: accent, speed: 0.1 } : {})} />
        </div>
      )}
      <Suspense fallback={null}>
        {view === 'hub' && <Hub />}
        {view === 'cockpit' && <Cockpit />}
        {view === 'world' && <WorldScene />}
      </Suspense>
      {view === 'auth' && <AuthScreen />}
      {view === 'avatar' && <AvatarPicker />}
      {import.meta.env.VITE_DEMO_MODE === 'true' && view !== 'auth' && (
        <p className="pointer-events-none fixed bottom-2 left-1/2 z-50 -translate-x-1/2 rounded-full border border-brass/50 bg-ink/85 px-3 py-1 text-xs text-paper">
          Preview build: not connected to the Tekron server
        </p>
      )}
    </main>
  )
}
