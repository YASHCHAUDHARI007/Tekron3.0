import { Environment, Lightformer, PerformanceMonitor } from '@react-three/drei'
import { Canvas, useFrame } from '@react-three/fiber'
import { Suspense, useState } from 'react'
import * as THREE from 'three'
import Hangar from './Hangar'
import { rig } from './rig'
import Ship from './Ship'
import Tunnel from './Tunnel'

const TAN = Math.tan((38 * Math.PI) / 360)
// Distance at which the ship's wingspan takes `frac` of the viewport width.
const fit = (aspect: number, frac: number) => 6.5 / (frac * 2 * TAN * aspect)

function CameraRig() {
  useFrame((s) => {
    const cam = s.camera as THREE.PerspectiveCamera
    const aspect = s.size.width / s.size.height
    const t = s.clock.elapsedTime
    const e = rig.zoom
    const hub = Math.max(11.5, fit(aspect, 0.78))
    const hero = Math.max(7, fit(aspect, 0.8))
    const d = hub + (hero - hub) * e
    const portrait = aspect < 1
    const dx = (portrait ? 0 : 0.28 * e) + Math.sin(t * 0.15) * 0.35 * (1 - e)
    const ly = 1.5 - (portrait ? 4.2 : 1.1) * e
    // behind the ship, looking down the tunnel
    const c = rig.chase
    const px = dx * d * (1 - c)
    const py = ly + (0.09 + 0.05 * e) * d * (1 - c) + 1.0 * c
    const pz = d + (10.5 - d) * c
    const shake = rig.shake * 0.1
    cam.position.set(px + (Math.random() - 0.5) * shake, py + (Math.random() - 0.5) * shake, pz)
    cam.lookAt(0, ly, -9 * c)
    const fov = 38 + c * 12 + rig.speed * 2
    if (cam.fov !== fov) {
      cam.fov = fov
      cam.updateProjectionMatrix()
    }
  })
  return null
}

export default function Lab({ frameloop }: { frameloop: "always" | "never" }) {
  const [dpr, setDpr] = useState(2)
  return (
    <Canvas
      frameloop={frameloop}
      dpr={[1, dpr]}
      camera={{ fov: 38, near: 0.1, far: 260, position: [0, 3, 14.5] }}
      gl={{ antialias: true, powerPreference: 'high-performance' }}
      onCreated={({ gl }) => {
        gl.toneMappingExposure = 1.15
      }}
    >
      <PerformanceMonitor onDecline={() => setDpr(1.25)} onIncline={() => setDpr(2)} />
      <color attach="background" args={['#04061c']} />
      <fogExp2 attach="fog" args={['#050824', 0.018]} />
      <hemisphereLight args={['#7f9cff', '#2a1440', 1.1]} />
      <directionalLight position={[7, 9, 10]} intensity={3.4} color="#ffb877" />
      <directionalLight position={[-9, 5, -8]} intensity={3.2} color="#4dd7ff" />
      <pointLight position={[0, 0.3, 0]} intensity={30} distance={14} color="#2fb8ff" decay={2} />
      <Suspense fallback={null}>
        <Environment resolution={128} frames={1}>
          <Lightformer form="rect" intensity={3} color="#ffb070" position={[6, 6, 8]} scale={[10, 4, 1]} />
          <Lightformer form="rect" intensity={3} color="#4dd7ff" position={[-8, 4, -6]} scale={[12, 3, 1]} />
          <Lightformer form="ring" intensity={2} color="#ffffff" position={[0, 9, 0]} scale={8} rotation-x={Math.PI / 2} />
          <Lightformer form="rect" intensity={1.2} color="#2a54ff" position={[0, -3, 4]} scale={[14, 2, 1]} />
        </Environment>
        <Ship />
      </Suspense>
      <Hangar />
      <Tunnel />
      <CameraRig />
    </Canvas>
  )
}
