import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import ChronoTunnel from '../three/shaders/ChronoTunnel'

export default function AuthBackdrop() {
  useFrame((state, delta) => {
    const cam = state.camera
    cam.position.x = THREE.MathUtils.damp(cam.position.x, state.pointer.x * 0.6, 2.5, delta)
    cam.position.y = THREE.MathUtils.damp(cam.position.y, state.pointer.y * 0.4, 2.5, delta)
    cam.position.z = THREE.MathUtils.damp(cam.position.z, 0, 4, delta)
    cam.lookAt(cam.position.x * 0.2, cam.position.y * 0.2, -20)
  })
  return (
    <>
      <color attach="background" args={['#10133a']} />
      <ChronoTunnel colorA="#1a1f55" colorB="#f2c14e" speed={0.15} intensity={0.55} />
    </>
  )
}
