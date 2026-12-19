import { useFrame } from '@react-three/fiber'
import { useRef } from 'react'
import type { Mesh } from 'three'

// Phase-1 stand-in so every view renders; each scene replaces it in later phases.
export default function Placeholder({ bg, color }: { bg: string; color: string }) {
  const ref = useRef<Mesh>(null)
  useFrame((_, d) => {
    if (ref.current) ref.current.rotation.y += d * 0.6
  })
  return (
    <>
      <color attach="background" args={[bg]} />
      <ambientLight intensity={0.5} />
      <directionalLight position={[4, 6, 3]} intensity={2} />
      <mesh ref={ref} position={[0, 1, 0]}>
        <icosahedronGeometry args={[1.4, 1]} />
        <meshStandardMaterial color={color} flatShading />
      </mesh>
    </>
  )
}
