import { Suspense, lazy, useEffect } from 'react'
import { skip } from './lab/cinematic'
import Chitrangda from './chitrangda/Chitrangda'
import DrawerHost from './ui/Drawer'
import EraSelect from './ui/EraSelect'
import Hud from './ui/Hud'
import Navigation from './ui/Navigation'
import Arrival from './ui/Arrival'
import Preloader from './ui/Preloader'
import Profile from './ui/Profile'
import { useApp } from './store/useApp'

const Lab = lazy(() => import('./lab/Lab'))

export default function App() {
  const phase = useApp((s) => s.phase)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape' && useApp.getState().phase === 'warp') skip() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])
  return (
    <main className="fixed inset-0 overflow-hidden bg-ink">
      <div className="absolute inset-0">
        <Suspense fallback={null}>
          <Lab frameloop={phase === 'arrival' ? 'never' : 'always'} />
        </Suspense>
      </div>
      <div className="vignette pointer-events-none absolute inset-0" />
      <Navigation />
      <EraSelect />
      <Arrival />
      <DrawerHost />
      <Profile />
      <Chitrangda />
      <Hud />
      <Preloader />
    </main>
  )
}
