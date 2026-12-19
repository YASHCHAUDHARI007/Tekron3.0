import { useEffect, useMemo, useRef, useState } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import Avatar from '../three/avatar/Avatar'
import { useGame } from '../store/useGame'

const glowVert = /* glsl */ `
varying vec2 vUv;
void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
`
const glowFrag = /* glsl */ `
uniform vec3 uColor;
varying vec2 vUv;
void main() {
  float d = distance(vUv, vec2(0.5)) * 2.0;
  float a = pow(clamp(1.0 - d, 0.0, 1.0), 2.2) * 0.8;
  gl_FragColor = vec4(uColor * a, a);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`
const dustVert = /* glsl */ `
uniform float uTime;
uniform float uScale;
attribute float aSeed;
void main() {
  vec3 p = position;
  float a = uTime * (0.08 + aSeed * 0.1) + aSeed * 6.2831;
  float c = cos(a), s = sin(a);
  p.xz = mat2(c, -s, s, c) * p.xz;
  p.y = mod(p.y + uTime * (0.12 + aSeed * 0.2), 4.0) - 0.3;
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  gl_PointSize = (0.05 + aSeed * 0.07) * (uScale / -mv.z);
  gl_Position = projectionMatrix * mv;
}
`
const dustFrag = /* glsl */ `
uniform vec3 uColor;
void main() {
  float d = distance(gl_PointCoord, vec2(0.5));
  float a = smoothstep(0.5, 0.0, d) * 0.7;
  gl_FragColor = vec4(uColor, a);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`

const DUST = 110
const tmp = new THREE.Color()

const TAU = Math.PI * 2

export default function AvatarSelect() {
  const draftAvatar = useGame((s) => s.draftAvatar)
  const draftAccent = useGame((s) => s.draftAccent)
  const { camera, gl, size } = useThree()

  const rig = useRef<THREE.Group>(null)
  const pedestal = useRef<THREE.Group>(null)
  const slot = useRef<THREE.Group>(null)
  const drag = useRef({ down: false, x: 0, vel: 0, offset: 0 })
  const pop = useRef({ scale: 1, target: 1 })
  const [shown, setShown] = useState(draftAvatar)

  // swap: shrink the old one out, then mount the new one and spring it in
  useEffect(() => {
    if (shown === draftAvatar) return
    pop.current.target = 0
    const t = setTimeout(() => {
      setShown(draftAvatar)
      pop.current.target = 1
    }, 240)
    return () => clearTimeout(t)
  }, [draftAvatar, shown])

  useEffect(() => {
    const cam = camera as THREE.PerspectiveCamera
    cam.fov = 45
    cam.position.set(0, 1.7, 5.6)
    cam.lookAt(0, 1, 0)
    cam.updateProjectionMatrix()
  }, [camera])

  // drag the canvas to spin the pedestal; on release it glides back to face the player
  useEffect(() => {
    const el = gl.domElement
    const d = drag.current
    const prevTouch = el.style.touchAction
    el.style.touchAction = 'pan-y'
    const down = (e: PointerEvent) => {
      d.down = true
      d.x = e.clientX
    }
    const move = (e: PointerEvent) => {
      if (!d.down) return
      d.vel = (e.clientX - d.x) * 0.012
      d.x = e.clientX
      d.offset += d.vel
    }
    const up = () => {
      d.down = false
    }
    el.addEventListener('pointerdown', down)
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
    window.addEventListener('pointercancel', up)
    return () => {
      el.style.touchAction = prevTouch
      el.removeEventListener('pointerdown', down)
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
      window.removeEventListener('pointercancel', up)
    }
  }, [gl])

  const glow = useMemo(() => ({ uColor: { value: new THREE.Color(draftAccent) } }), []) // eslint-disable-line react-hooks/exhaustive-deps
  const dust = useMemo(() => ({ uTime: { value: 0 }, uScale: { value: 1000 }, uColor: { value: new THREE.Color('#f2c14e') } }), [])
  const dustGeo = useMemo(() => {
    const pos = new Float32Array(DUST * 3)
    const seed = new Float32Array(DUST)
    // deterministic scatter (golden-ratio sequences) keeps render pure
    for (let i = 0; i < DUST; i++) {
      const a = ((i * 0.618034) % 1) * Math.PI * 2
      const r = 1.5 + ((i * 0.7548776) % 1) * 1.6
      pos.set([Math.cos(a) * r, ((i * 0.5698403) % 1) * 4, Math.sin(a) * r], i * 3)
      seed[i] = (i * 0.3247179) % 1
    }
    return { pos, seed }
  }, [])

  useFrame((state, delta) => {
    const mobile = size.width < 768
    const r = rig.current
    if (r) {
      r.position.x = THREE.MathUtils.damp(r.position.x, mobile ? 0 : 1.3, 4, delta)
      r.position.y = THREE.MathUtils.damp(r.position.y, mobile ? 0.9 : -0.3, 4, delta)
      const s = THREE.MathUtils.damp(r.scale.x, mobile ? 0.8 : 1, 4, delta)
      r.scale.setScalar(s)
    }
    const d = drag.current
    if (!d.down) {
      d.vel = THREE.MathUtils.damp(d.vel, 0, 4, delta)
      d.offset += d.vel
      // settle on the nearest full turn so the avatar ends up facing the camera again
      d.offset = THREE.MathUtils.damp(d.offset, Math.round(d.offset / TAU) * TAU, 1.6, delta)
    }
    if (pedestal.current && r) {
      const faceCamera = Math.atan2(state.camera.position.x - r.position.x, state.camera.position.z)
      pedestal.current.rotation.y = faceCamera + Math.sin(state.clock.elapsedTime * 0.5) * 0.35 + d.offset
    }
    const p = pop.current
    p.scale = THREE.MathUtils.damp(p.scale, p.target, 9, delta)
    if (slot.current) {
      slot.current.scale.setScalar(Math.max(p.scale, 0.001))
      slot.current.rotation.y = (1 - p.scale) * Math.PI * 1.5
      slot.current.position.y = 0.14 - (1 - p.scale) * 0.4
    }
    glow.uColor.value.lerp(tmp.set(useGame.getState().draftAccent), 1 - Math.exp(-5 * delta))
    dust.uTime.value = state.clock.elapsedTime
  })

  return (
    <>
      <color attach="background" args={['#0b0e2b']} />
      <fog attach="fog" args={['#0b0e2b', 9, 24]} />
      <hemisphereLight args={['#b9b4ff', '#10133a', 1.1]} />
      <directionalLight position={[3, 6, 5]} intensity={2.4} color="#fff4de" />

      <group ref={rig}>
        <mesh position={[0, -0.02, 0]} rotation={[-Math.PI / 2, 0, 0]} renderOrder={1}>
          <circleGeometry args={[3.2, 40]} />
          <shaderMaterial
            uniforms={glow}
            vertexShader={glowVert}
            fragmentShader={glowFrag}
            transparent
            depthWrite={false}
            blending={THREE.AdditiveBlending}
          />
        </mesh>

        <group ref={pedestal}>
          <mesh position={[0, -0.05, 0]}>
            <cylinderGeometry args={[1.2, 1.3, 0.3, 40]} />
            <meshStandardMaterial color="#1a1f55" roughness={0.5} metalness={0.2} />
          </mesh>
          <mesh position={[0, 0.101, 0]}>
            <cylinderGeometry args={[1.12, 1.12, 0.02, 40]} />
            <meshStandardMaterial color="#10133a" roughness={0.9} />
          </mesh>
          <mesh position={[0, 0.1, 0]} rotation={[Math.PI / 2, 0, 0]}>
            <torusGeometry args={[1.2, 0.025, 6, 64]} />
            <meshStandardMaterial color="#f2c14e" emissive="#f2c14e" emissiveIntensity={1.6} toneMapped={false} />
          </mesh>
          <group ref={slot} position={[0, 0.14, 0]}>
            <Avatar id={shown} accent={draftAccent} />
          </group>
        </group>

        <points frustumCulled={false} position={[0, 0, 0]}>
          <bufferGeometry>
            <bufferAttribute attach="attributes-position" args={[dustGeo.pos, 3]} />
            <bufferAttribute attach="attributes-aSeed" args={[dustGeo.seed, 1]} />
          </bufferGeometry>
          <shaderMaterial
            uniforms={dust}
            vertexShader={dustVert}
            fragmentShader={dustFrag}
            transparent
            depthWrite={false}
            blending={THREE.AdditiveBlending}
          />
        </points>
      </group>
    </>
  )
}
