import { useEffect } from 'react'
import { useGame } from './store/useGame'
import Stage from './three/Stage'
import AuthScreen from './ui/AuthScreen'
import PhaseNav from './ui/PhaseNav'

export default function App() {
  const view = useGame((s) => s.view)
  const boot = useGame((s) => s.boot)
  useEffect(() => {
    boot()
  }, [boot])

  return (
    <main className="fixed inset-0 overflow-hidden">
      <Stage />
      {view === 'auth' && <AuthScreen />}
      {view !== 'boot' && view !== 'auth' && <PhaseNav />}
    </main>
  )
}
