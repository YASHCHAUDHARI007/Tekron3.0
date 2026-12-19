import { Suspense, lazy, useEffect } from 'react'
import { hasSeen, skip } from './lab/cinematic'
import Dock from './ui/Dock'
import DrawerHost from './ui/Drawer'
import Nodes from './ui/Nodes'
import Hud from './ui/Hud'
import Stage from './ui/Stage'
import { useGame } from './store/useGame'

const Lab = lazy(() => import('./lab/Lab'))

export default function App() {
  const phase = useGame((s) => s.phase)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const p = useGame.getState().phase
      if (e.key === 'Escape' && (p === 'warp' || p === 'clock' || p === 'portal') && hasSeen()) skip()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])
  return (
    <main className="fixed inset-0 overflow-hidden bg-ink">
      <div className="absolute inset-0">
        <Suspense fallback={null}>
          <Lab frameloop={phase === 'door' ? 'never' : 'always'} />
        </Suspense>
      </div>
      <div className="vignette pointer-events-none absolute inset-0" />
      <Nodes />
      <Dock />
      <Stage />
      <DrawerHost />
      <Hud />
    </main>
  )
}
