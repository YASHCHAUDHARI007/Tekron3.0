import { useGLTF } from '@react-three/drei'
import { useFrame } from '@react-three/fiber'
import { Component, useLayoutEffect, useMemo, useRef, type ReactNode } from 'react'
import * as THREE from 'three'
import { useGame } from '../store/useGame'
import { rig } from './rig'

const URL = '/models/milano.glb'
const SIZE = 6.5 // largest dimension in scene units (the wingspan)
const CYAN = new THREE.Color('#2fd4ff')
const ORANGE = new THREE.Color('#ff7a1f')
const WHITE = new THREE.Color('#cfeaff')

// Emissive parts by mesh-name fragment: [fragment, colour]. Nose is local -Z, tail +Z.
const GLOW: [string, THREE.Color][] = [
  ['engineCores', CYAN], ['rearEngines1', ORANGE], ['rearEngines2', ORANGE], ['rearEngines3', ORANGE],
  ['aftRocketExhaust', ORANGE], ['aftExhaust', ORANGE], ['wingLights', CYAN], ['frontLights', WHITE],
]
const GLASS = ['cockpitGlass', 'frontLightsGlass', 'aftWindowGlass']

// Exhaust origins in the model's own unit (raw * 0.01), rear of the nacelles and aft engines.
const EMITTERS: [number, number, number][] = [
  [0, 3.9, 10.7], [0, -0.1, 7.4], [4, -0.5, 9.6], [-4, -0.5, 9.6],
  [7.5, 0, 7.3], [-7.5, 0, 7.3], [14.5, 0, 7.2], [-14.5, 0, 7.2],
]

export class ShipBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() {
    return { failed: true }
  }
  componentDidCatch(err: unknown) {
    console.error('Milano model failed to load from /models/milano.glb', err)
    useGame.getState().set({ shipError: true })
  }
  render() {
    return this.state.failed ? null : this.props.children
  }
}

type Glow = { m: THREE.MeshStandardMaterial; c: THREE.Color; k: number }

function useShip() {
  const { scene } = useGLTF(URL)
  return useMemo(() => {
    const root = scene.clone(true)
    const box = new THREE.Box3().setFromObject(root)
    const size = box.getSize(new THREE.Vector3())
    const center = box.getCenter(new THREE.Vector3())
    const scale = SIZE / Math.max(size.x, size.y, size.z)
    const glows: Glow[] = []
    const owned: THREE.Material[] = []
    root.traverse((o) => {
      const mesh = o as THREE.Mesh
      if (!mesh.isMesh) return
      const mat = (mesh.material as THREE.MeshStandardMaterial).clone()
      owned.push(mat)
      mesh.material = mat
      mat.envMapIntensity = 1.3
      const glass = GLASS.some((n) => mesh.name.includes(n))
      const hit = GLOW.find(([n]) => mesh.name.includes(n))
      if (glass) {
        mat.roughness = 0.06
        mat.metalness = 0.4
        mat.transparent = true
        mat.opacity = 0.72
        mat.color.set('#7fd8ff')
        mat.envMapIntensity = 3
      } else {
        mat.roughness = 0.5
        mat.metalness = 0.4
        mat.color.multiplyScalar(1.25)
      }
      if (hit) {
        mat.emissive.copy(hit[1])
        mat.emissiveMap = null
        glows.push({ m: mat, c: hit[1], k: hit[0].startsWith('front') || hit[0] === 'wingLights' ? 0.6 : 1 })
      }
    })
    const emitters = new Float32Array(EMITTERS.length * 3)
    EMITTERS.forEach((p, i) => {
      emitters[i * 3] = (p[0] - center.x) * scale
      emitters[i * 3 + 1] = (p[1] - center.y) * scale
      emitters[i * 3 + 2] = (p[2] - center.z) * scale
    })
    return { root, center, scale, glows, owned, emitters, size: size.multiplyScalar(scale) }
  }, [scene])
}

const streakVert = /* glsl */ `
uniform float uTime, uBurst, uPx;
attribute vec3 aAnchor; attribute vec3 aRnd; attribute vec2 aCorner;
varying float vT; varying float vA; varying float vMix;
void main(){
  float life = fract(aRnd.x + uTime * (0.7 + aRnd.y * 0.8));
  float alive = step(aRnd.z, uBurst);
  float travel = 2.2 + 16.0 * uBurst;
  float len = (0.35 + aRnd.y * 2.2) * (0.3 + uBurst * 3.0);
  vec3 dir = normalize(vec3((aRnd.y - 0.5) * 0.18, (aRnd.x - 0.5) * 0.12, 1.0));
  float d = life * travel;
  vec3 head = aAnchor + dir * d;
  vec3 tail = aAnchor + dir * max(0.0, d - len);
  vec3 p = mix(tail, head, aCorner.y);
  float w = (0.018 + aRnd.y * 0.03) * (0.5 + uBurst);
  p.x += aCorner.x * w; p.y += aCorner.x * w * 0.5;
  vT = life; vMix = aRnd.y; vA = alive * (1.0 - life) * (0.35 + 0.65 * aCorner.y);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
}`
const streakFrag = /* glsl */ `
varying float vT; varying float vA; varying float vMix;
void main(){ vec3 c = mix(vec3(1.0, 0.55, 0.15), vec3(0.2, 0.85, 1.0), step(0.5, vMix)); c = mix(vec3(1.0, 0.9, 0.7), c, smoothstep(0.0, 0.25, vT));
  gl_FragColor = vec4(c * vA * 2.0, vA); }`

function Streaks({ emitters }: { emitters: Float32Array }) {
  const per = 36
  const n = (emitters.length / 3) * per
  const [geo, mat] = useMemo(() => {
    const g = new THREE.BufferGeometry()
    const pos = new Float32Array(n * 4 * 3)
    const anchor = new Float32Array(n * 4 * 3)
    const rnd = new Float32Array(n * 4 * 3)
    const corner = new Float32Array(n * 4 * 2)
    const idx = new Uint32Array(n * 6)
    for (let i = 0; i < n; i++) {
      const e = Math.floor(i / per)
      const r = [Math.random(), Math.random(), Math.random()]
      for (let v = 0; v < 4; v++) {
        const k = i * 4 + v
        anchor.set([emitters[e * 3], emitters[e * 3 + 1], emitters[e * 3 + 2]], k * 3)
        rnd.set(r, k * 3)
        corner.set([v % 2 ? 1 : -1, v < 2 ? 0 : 1], k * 2)
      }
      idx.set([i * 4, i * 4 + 1, i * 4 + 2, i * 4 + 1, i * 4 + 3, i * 4 + 2], i * 6)
    }
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3))
    g.setAttribute('aAnchor', new THREE.BufferAttribute(anchor, 3))
    g.setAttribute('aRnd', new THREE.BufferAttribute(rnd, 3))
    g.setAttribute('aCorner', new THREE.BufferAttribute(corner, 2))
    g.setIndex(new THREE.BufferAttribute(idx, 1))
    const m = new THREE.ShaderMaterial({
      vertexShader: streakVert, fragmentShader: streakFrag, transparent: true, depthWrite: false,
      blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { uTime: { value: 0 }, uBurst: { value: 0 }, uPx: { value: 1 } },
    })
    return [g, m] as const
  }, [emitters, n])
  useFrame((s) => {
    mat.uniforms.uTime.value = s.clock.elapsedTime
    mat.uniforms.uBurst.value = rig.burst
  })
  useLayoutEffect(() => () => { geo.dispose(); mat.dispose() }, [geo, mat])
  return <mesh geometry={geo} material={mat} frustumCulled={false} />
}

function Milano() {
  const ship = useShip()
  const g = useRef<THREE.Group>(null)
  const light = useRef<THREE.PointLight>(null)
  useLayoutEffect(() => () => ship.owned.forEach((m) => m.dispose()), [ship])
  useFrame((s) => {
    const t = s.clock.elapsedTime
    const o = g.current!
    const jitter = rig.shake * 0.06
    o.position.set(
      (Math.random() - 0.5) * jitter,
      1.55 + Math.sin(t * 0.9) * 0.14 + (Math.random() - 0.5) * jitter,
      (Math.random() - 0.5) * jitter,
    )
    o.rotation.set(Math.sin(t * 0.6) * 0.025 + rig.warp * Math.sin(t * 2.3) * 0.05, rig.yaw + Math.sin(t * 0.35) * 0.03, Math.sin(t * 0.7) * 0.02 + rig.bank + rig.warp * Math.sin(t * 1.4) * 0.22, 'YXZ')
    const breath = 0.75 + 0.25 * Math.sin(t * 2.1)
    for (const gl of ship.glows) {
      gl.m.emissiveIntensity = gl.k * breath * rig.glow * 1.1
      gl.m.emissive.copy(gl.c).lerp(ORANGE, Math.min(1, Math.max(0, (rig.glow - 1.5) / 3)) * 0.6)
    }
    light.current!.intensity = 6 * rig.glow * breath
  })
  return (
    <group ref={g}>
      <group scale={ship.scale}>
        <primitive object={ship.root} position={[-ship.center.x, -ship.center.y, -ship.center.z]} />
      </group>
      <Streaks emitters={ship.emitters} />
      <pointLight ref={light} position={[0, 0.4, ship.size.z * 0.62]} color="#ff8a3a" distance={14} decay={2} />
    </group>
  )
}

export default function Ship() {
  return (
    <ShipBoundary>
      <Milano />
    </ShipBoundary>
  )
}

useGLTF.preload(URL)
