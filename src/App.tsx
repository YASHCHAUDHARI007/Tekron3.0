import { Suspense, lazy, useEffect } from 'react'
import { skip } from './lab/cinematic'
import Chitrangda from './ui/Chitrangda'
import DrawerHost from './ui/Drawer'
import EraSelect from './ui/EraSelect'
import Hud from './ui/Hud'
import Nodes from './ui/Nodes'
import Stage from './ui/Stage'
import { useGame } from './store/useGame'

const Lab = lazy(() => import('./lab/Lab'))

export default function App() {
  const phase = useGame((s) => s.phase)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape' && useGame.getState().phase === 'warp') skip() }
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
      <EraSelect />
      <Stage />
      <DrawerHost />
      <Chitrangda />
      <Hud />
    </main>
  )
}
