import { Canvas } from '@react-three/fiber'
import { AdaptiveEvents, Preload } from '@react-three/drei'
import { Suspense, lazy } from 'react'
import { useGame } from '../store/useGame'

// Each scene is its own chunk; unmounting it lets fiber dispose its geometries/materials.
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
  return (
    <Canvas
      className="!fixed inset-0"
      dpr={quality === 'high' ? [1, 1.5] : [1, 1]}
      gl={{ antialias: quality === 'high', powerPreference: 'high-performance' }}
      camera={{ fov: 50, near: 0.1, far: 600, position: [0, 3, 10] }}
    >
      <Suspense fallback={null}>
        <Scene />
        <Preload all />
      </Suspense>
      <AdaptiveEvents />
    </Canvas>
  )
}
