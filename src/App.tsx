import { Suspense, lazy, useEffect } from 'react'
import WarpCanvas from './engine/WarpCanvas'
import { useGame } from './store/useGame'
import AuthScreen from './ui/AuthScreen'
import AvatarPicker from './ui/AvatarPicker'
import PhaseNav from './ui/PhaseNav'

const Hub = lazy(() => import('./scenes/hub/Hub'))
const Cockpit = lazy(() => import('./scenes/cockpit/Cockpit'))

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
      </Suspense>
      {view === 'auth' && <AuthScreen />}
      {view === 'avatar' && <AvatarPicker />}
      {view === 'world' && <PhaseNav />}
    </main>
  )
}
