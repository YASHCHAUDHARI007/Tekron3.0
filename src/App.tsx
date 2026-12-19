import { Suspense, lazy, useEffect } from 'react'
import WarpCanvas from './engine/WarpCanvas'
import { useGame } from './store/useGame'
import AuthScreen from './ui/AuthScreen'
import AvatarPanel from './ui/AvatarPanel'
import PhaseNav from './ui/PhaseNav'

const Hub = lazy(() => import('./scenes/hub/Hub'))

export default function App() {
  const view = useGame((s) => s.view)
  const boot = useGame((s) => s.boot)
  useEffect(() => {
    boot()
  }, [boot])

  return (
    <main className="fixed inset-0 overflow-hidden bg-ink">
      {(view === 'boot' || view === 'auth' || view === 'avatar') && (
        <div className="absolute inset-0">
          <WarpCanvas />
        </div>
      )}
      <Suspense fallback={null}>{view === 'hub' && <Hub />}</Suspense>
      {view === 'auth' && <AuthScreen />}
      {view === 'avatar' && <AvatarPanel />}
      {(view === 'hub' || view === 'cockpit' || view === 'world') && <PhaseNav />}
    </main>
  )
}
