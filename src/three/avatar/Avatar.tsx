import { useRef, type ReactNode } from 'react'
import { useFrame, type ThreeElements } from '@react-three/fiber'
import * as THREE from 'three'

export const AVATARS = [
  { id: 'nova', name: 'Nova', role: 'Time pilot', blurb: 'Flies the machine with one hand and drinks cold chai with the other. Never been lost, only early.' },
  { id: 'rook', name: 'Rook', role: 'Engineer', blurb: 'Keeps the gears turning with a wrench and a spare antenna. If it ticks, Rook can fix it.' },
  { id: 'sable', name: 'Sable', role: 'Coder and scholar', blurb: 'Reads every era like documentation. Carries a holo-tablet and a very long coat.' },
  { id: 'pip', name: 'Pip', role: 'Hover bot', blurb: 'Small, round and always floating. Beeps once for yes, twice for let us go.' },
] as const

export const ACCENTS = ['#f2c14e', '#5ce1ff', '#ff7a6b', '#6ff0b0', '#a98bff', '#ff8fb8'] as const

type Props = Omit<ThreeElements['group'], 'id'> & { id: string; accent: string; moving?: number }

function Glow({ color, intensity = 1.8 }: { color: string; intensity?: number }) {
  return <meshStandardMaterial color={color} emissive={color} emissiveIntensity={intensity} toneMapped={false} />
}
function Solid({ color, rough = 0.7 }: { color: string; rough?: number }) {
  return <meshStandardMaterial color={color} roughness={rough} flatShading />
}

// Walk-cycle driver shared by the humanoids. Everything is ref mutation inside useFrame.
function useRig(moving: number) {
  const refs = {
    body: useRef<THREE.Group>(null),
    torso: useRef<THREE.Group>(null),
    armL: useRef<THREE.Group>(null),
    armR: useRef<THREE.Group>(null),
    legL: useRef<THREE.Group>(null),
    legR: useRef<THREE.Group>(null),
  }
  const st = useRef({ blend: 0, phase: 0 })
  useFrame((state, delta) => {
    const s = st.current
    const t = state.clock.elapsedTime
    s.blend = THREE.MathUtils.damp(s.blend, moving, 6, delta)
    s.phase += delta * (5 + 4 * s.blend) * s.blend
    const sw = Math.sin(s.phase) * 0.8 * s.blend
    const breath = Math.sin(t * 1.8)
    const r = refs
    if (r.body.current) r.body.current.position.y = Math.abs(Math.cos(s.phase)) * 0.06 * s.blend
    if (r.torso.current) {
      r.torso.current.scale.set(1 + breath * 0.012, 1 + breath * 0.02, 1 + breath * 0.012)
      r.torso.current.rotation.y = sw * 0.15
    }
    const idle = Math.sin(t * 1.2) * 0.04 * (1 - s.blend)
    if (r.armL.current) {
      r.armL.current.rotation.x = -sw * 0.9
      r.armL.current.rotation.z = 0.08 + idle
    }
    if (r.armR.current) {
      r.armR.current.rotation.x = sw * 0.9
      r.armR.current.rotation.z = -0.08 - idle
    }
    if (r.legL.current) r.legL.current.rotation.x = sw
    if (r.legR.current) r.legR.current.rotation.x = -sw
  })
  return refs
}

type HumanoidProps = {
  rig: ReturnType<typeof useRig>
  suit: string
  boots: string
  skin?: string
  width?: number
  head: ReactNode
  torso?: ReactNode
  arm?: ReactNode
  legs?: boolean
}

function Humanoid({ rig, suit, boots, skin = '#e8b894', width = 1, head, torso, arm, legs = true }: HumanoidProps) {
  const w = width
  return (
    <group ref={rig.body}>
      <group ref={rig.torso} position={[0, 1.08, 0]}>
        <mesh>
          <capsuleGeometry args={[0.21 * w, 0.4, 4, 10]} />
          <Solid color={suit} />
        </mesh>
        {torso}
      </group>
      {legs && (
        <>
          {([-1, 1] as const).map((s) => (
            <group key={s} ref={s < 0 ? rig.legL : rig.legR} position={[0.12 * w * s, 0.78, 0]}>
              <mesh position={[0, -0.33, 0]}>
                <capsuleGeometry args={[0.09 * w, 0.46, 4, 8]} />
                <Solid color={suit} />
              </mesh>
              <mesh position={[0, -0.7, 0.04]}>
                <boxGeometry args={[0.17 * w, 0.1, 0.27]} />
                <Solid color={boots} />
              </mesh>
            </group>
          ))}
        </>
      )}
      {([-1, 1] as const).map((s) => (
        <group key={s} ref={s < 0 ? rig.armL : rig.armR} position={[0.31 * w * s, 1.3, 0]}>
          <mesh position={[0, -0.22, 0]}>
            <capsuleGeometry args={[0.065, 0.34, 4, 8]} />
            <Solid color={suit} />
          </mesh>
          <mesh position={[0, -0.47, 0]}>
            <sphereGeometry args={[0.07, 8, 6]} />
            <Solid color={skin} />
          </mesh>
          {arm}
        </group>
      ))}
      <group position={[0, 1.55, 0]}>{head}</group>
    </group>
  )
}

function Nova({ accent, moving }: { accent: string; moving: number }) {
  const rig = useRig(moving)
  return (
    <Humanoid
      rig={rig}
      suit="#d9e1ff"
      boots="#2a3070"
      head={
        <>
          <mesh scale={[1, 1.05, 1]}>
            <sphereGeometry args={[0.25, 16, 12]} />
            <Solid color="#eef1ff" rough={0.35} />
          </mesh>
          <mesh position={[0, 0.01, 0.13]} scale={[1, 0.62, 0.6]}>
            <sphereGeometry args={[0.2, 14, 10]} />
            <Glow color={accent} />
          </mesh>
        </>
      }
      torso={
        <>
          <mesh position={[0, -0.08, 0]} rotation={[Math.PI / 2, 0, 0]}>
            <torusGeometry args={[0.21, 0.035, 6, 14]} />
            <Solid color="#2a3070" />
          </mesh>
          <mesh position={[0, 0.06, 0.2]}>
            <boxGeometry args={[0.14, 0.14, 0.04]} />
            <Glow color={accent} intensity={1.2} />
          </mesh>
        </>
      }
      arm={
        <mesh position={[0, 0.0, 0]} scale={[1.2, 0.8, 1.2]}>
          <sphereGeometry args={[0.13, 10, 8]} />
          <Solid color="#2a3070" />
        </mesh>
      }
    />
  )
}

function Rook({ accent, moving }: { accent: string; moving: number }) {
  const rig = useRig(moving)
  return (
    <Humanoid
      rig={rig}
      suit="#8a5a34"
      boots="#2b2118"
      width={1.18}
      head={
        <>
          <mesh>
            <sphereGeometry args={[0.23, 14, 10]} />
            <Solid color="#d9a47c" />
          </mesh>
          <mesh position={[0, 0.1, -0.02]} scale={[1, 0.7, 1]}>
            <sphereGeometry args={[0.245, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2]} />
            <Solid color="#3a2a20" />
          </mesh>
          {([-1, 1] as const).map((s) => (
            <group key={s} position={[0.1 * s, 0.07, 0.19]}>
              <mesh rotation={[Math.PI / 2, 0, 0]}>
                <torusGeometry args={[0.07, 0.025, 6, 12]} />
                <meshStandardMaterial color="#f2c14e" metalness={0.8} roughness={0.3} />
              </mesh>
              <mesh position={[0, 0, 0.005]} rotation={[Math.PI / 2, 0, 0]}>
                <cylinderGeometry args={[0.055, 0.055, 0.03, 10]} />
                <Glow color={accent} intensity={1.4} />
              </mesh>
            </group>
          ))}
          <mesh position={[0, 0.07, 0]} rotation={[Math.PI / 2, 0, 0]}>
            <torusGeometry args={[0.235, 0.015, 4, 16]} />
            <Solid color="#2b2118" />
          </mesh>
        </>
      }
      torso={
        <>
          <mesh position={[0, 0.02, -0.26]}>
            <boxGeometry args={[0.36, 0.46, 0.18]} />
            <Solid color="#4c5a7a" />
          </mesh>
          <mesh position={[0.1, 0.4, -0.26]}>
            <cylinderGeometry args={[0.012, 0.012, 0.4, 5]} />
            <Solid color="#c9c9d6" />
          </mesh>
          <mesh position={[0.1, 0.62, -0.26]}>
            <sphereGeometry args={[0.04, 8, 6]} />
            <Glow color={accent} />
          </mesh>
          <mesh position={[0, 0.0, 0.2]}>
            <boxGeometry args={[0.26, 0.2, 0.05]} />
            <Solid color="#b8742e" />
          </mesh>
        </>
      }
    />
  )
}

function Sable({ accent, moving }: { accent: string; moving: number }) {
  const rig = useRig(moving)
  const tablet = useRef<THREE.Group>(null)
  useFrame((state) => {
    const t = state.clock.elapsedTime
    if (!tablet.current) return
    tablet.current.position.y = 1.15 + Math.sin(t * 2) * 0.05
    tablet.current.rotation.y = -0.5 + Math.sin(t * 0.9) * 0.2
  })
  return (
    <>
      <Humanoid
        rig={rig}
        suit="#3b2f6e"
        boots="#1d1840"
        head={
          <>
            <mesh>
              <sphereGeometry args={[0.2, 14, 10]} />
              <Solid color="#c99572" />
            </mesh>
            <mesh position={[0, 0.03, -0.04]} scale={[1.15, 1.1, 1.1]}>
              <sphereGeometry args={[0.22, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.62]} />
              <Solid color="#2b2258" />
            </mesh>
            <mesh position={[0, -0.12, -0.1]} rotation={[0.3, 0, 0]}>
              <coneGeometry args={[0.16, 0.3, 8]} />
              <Solid color="#2b2258" />
            </mesh>
          </>
        }
        torso={
          <>
            <mesh position={[0, -0.55, 0]}>
              <coneGeometry args={[0.47, 0.95, 12, 1, true]} />
              <meshStandardMaterial color="#2b2258" roughness={0.8} flatShading side={THREE.DoubleSide} />
            </mesh>
            <mesh position={[0, -1.0, 0]} rotation={[Math.PI / 2, 0, 0]}>
              <torusGeometry args={[0.46, 0.022, 5, 24]} />
              <Glow color={accent} intensity={1.3} />
            </mesh>
          </>
        }
      />
      <group ref={tablet} position={[0.58, 1.15, 0.22]}>
        <mesh>
          <boxGeometry args={[0.3, 0.2, 0.02]} />
          <Solid color="#1d1840" />
        </mesh>
        <mesh position={[0, 0, 0.012]}>
          <planeGeometry args={[0.26, 0.16]} />
          <Glow color={accent} intensity={1.1} />
        </mesh>
      </group>
    </>
  )
}

function Pip({ accent, moving }: { accent: string; moving: number }) {
  const body = useRef<THREE.Group>(null)
  const ring = useRef<THREE.Mesh>(null)
  const armL = useRef<THREE.Group>(null)
  const armR = useRef<THREE.Group>(null)
  const st = useRef({ blend: 0 })
  useFrame((state, delta) => {
    const t = state.clock.elapsedTime
    const s = st.current
    s.blend = THREE.MathUtils.damp(s.blend, moving, 6, delta)
    if (body.current) {
      body.current.position.y = 0.35 + Math.sin(t * 2.2) * 0.05
      body.current.rotation.x = s.blend * 0.25
      body.current.rotation.z = Math.sin(t * 1.4) * 0.05 + Math.sin(t * 7) * 0.03 * s.blend
    }
    if (ring.current) ring.current.rotation.z = t * 3
    const flap = Math.sin(t * 2.2) * 0.15 + Math.sin(t * 9) * 0.25 * s.blend
    if (armL.current) armL.current.rotation.z = 0.5 + flap
    if (armR.current) armR.current.rotation.z = -0.5 - flap
  })
  return (
    <group ref={body}>
      <mesh position={[0, 0.5, 0]}>
        <sphereGeometry args={[0.38, 18, 14]} />
        <Solid color="#dfe4ff" rough={0.4} />
      </mesh>
      <mesh position={[0, 0.54, 0.3]} scale={[1, 0.8, 0.5]}>
        <sphereGeometry args={[0.24, 14, 10]} />
        <Solid color="#14183f" rough={0.2} />
      </mesh>
      <mesh position={[0, 0.54, 0.38]} scale={[0.7, 0.7, 0.2]}>
        <sphereGeometry args={[0.14, 12, 8]} />
        <Glow color={accent} />
      </mesh>
      <mesh ref={ring} position={[0, 0.08, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[0.22, 0.04, 6, 18]} />
        <Glow color={accent} intensity={2.2} />
      </mesh>
      <mesh position={[0, 0.9, 0]}>
        <cylinderGeometry args={[0.012, 0.012, 0.2, 5]} />
        <Solid color="#a7a6d6" />
      </mesh>
      <mesh position={[0, 1.02, 0]}>
        <sphereGeometry args={[0.04, 8, 6]} />
        <Glow color={accent} />
      </mesh>
      {([-1, 1] as const).map((s) => (
        <group key={s} ref={s < 0 ? armL : armR} position={[0.37 * s, 0.5, 0]}>
          <mesh position={[0.1 * s, -0.04, 0]} rotation={[0, 0, Math.PI / 2]}>
            <capsuleGeometry args={[0.05, 0.14, 4, 6]} />
            <Solid color="#a7a6d6" />
          </mesh>
        </group>
      ))}
    </group>
  )
}

export default function Avatar({ id, accent, moving = 0, ...rest }: Props) {
  return (
    <group {...rest}>
      {id === 'rook' ? <Rook accent={accent} moving={moving} />
        : id === 'sable' ? <Sable accent={accent} moving={moving} />
        : id === 'pip' ? <Pip accent={accent} moving={moving} />
        : <Nova accent={accent} moving={moving} />}
    </group>
  )
}
