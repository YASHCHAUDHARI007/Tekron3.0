import { Canvas } from '@react-three/fiber'
import { AdaptiveEvents, PerformanceMonitor, Preload } from '@react-three/drei'
import { Suspense, lazy, useState } from 'react'
import { useGame } from '../store/useGame'

// Each scene is its own chunk; unmounting it lets fiber dispose its geometries/materials.
const AuthBackdrop = lazy(() => import('../scenes/AuthBackdrop'))
const AvatarSelect = lazy(() => import('../scenes/AvatarSelect'))
const Hub = lazy(() => import('../scenes/Hub'))
const Cockpit = lazy(() => import('../scenes/Cockpit'))
const Arabian = lazy(() => import('../scenes/worlds/Arabian'))
const Retro = lazy(() => import('../scenes/worlds/Retro'))
const Future = lazy(() => import('../scenes/worlds/Future'))

const worlds = { arabian: Arabian, retro: Retro, future: Future }

function Scene() {
  const view = useGame((s) => s.view)
  const era = useGame((s) => s.era)
  if (view === 'auth' || view === 'boot') return <AuthBackdrop />
  if (view === 'avatar') return <AvatarSelect />
  if (view === 'hub') return <Hub />
  if (view === 'cockpit') return <Cockpit />
  if (view === 'world' && era) {
    const World = worlds[era]
    return <World />
  }
  return null
}

export default function Stage() {
  const quality = useGame((s) => s.quality)
  // PerformanceMonitor only reports; the dpr prop must come from React state or the Canvas re-applies it.
  const [struggling, setStruggling] = useState(false)
  const dpr: number | [number, number] = quality === 'balanced' || struggling ? 1 : [1, 1.5]

  return (
    <Canvas
      className="!fixed inset-0"
      dpr={dpr}
      // antialias is fixed at context creation; the HUD toggle changes dpr live
      gl={{ antialias: quality === 'high', powerPreference: 'high-performance', stencil: false }}
      camera={{ fov: 50, near: 0.1, far: 600, position: [0, 3, 10] }}
    >
      <PerformanceMonitor
        flipflops={3}
        onDecline={() => setStruggling(true)}
        onIncline={() => setStruggling(false)}
        onFallback={() => setStruggling(true)}
      />
      <Suspense fallback={null}>
        <Scene />
        {/* compiles every material once on mount so a scene's first frames don't stall on shader builds */}
        <Preload all />
      </Suspense>
      <AdaptiveEvents />
    </Canvas>
  )
}
