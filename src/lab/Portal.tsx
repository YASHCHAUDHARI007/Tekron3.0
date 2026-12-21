import { useGLTF } from '@react-three/drei'
import { useFrame } from '@react-three/fiber'
import { useLayoutEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { rig } from './rig'

const URL = '/models/black_portal.glb'
export const PORTAL_POS: [number, number, number] = [0, 6, -31.5]
const APERTURE = 3.02 // just inside the iris blades

// Event horizon: dark-matter vortex with silver-white accretion filaments; dormant it is a slow black swirl.
const horizonFrag = /* glsl */ `
uniform float uTime, uOpen; varying vec2 vUv;
float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
float fbm(vec2 p){ float v = 0.0, a = 0.5; for (int i = 0; i < 5; i++){ v += a * noise(p); p *= 2.03; a *= 0.5; } return v; }
void main(){
  vec2 p = vUv * 2.0 - 1.0; float r = length(p); if (r > 1.0) discard;
  float a = atan(p.y, p.x);
  float spin = uTime * (0.15 + uOpen * 1.6);
  float tw = a + 2.4 / (r + 0.25) - spin;          // gravitational twist, tighter near the core
  vec2 q = vec2(cos(tw), sin(tw)) * (2.0 + 4.0 * r) + vec2(0.0, -log(r + 0.02) * 2.0 - uTime * (0.2 + uOpen));
  float f = fbm(q);
  float fil = pow(smoothstep(0.55, 0.9, fbm(q * 1.7 + f * 2.0)), 3.0);
  float disk = smoothstep(0.55, 0.92, r) * smoothstep(1.0, 0.9, r);
  float core = smoothstep(0.32, 0.0, r);
  vec3 col = vec3(0.004, 0.005, 0.008) + vec3(0.05, 0.055, 0.07) * f * 0.6;
  col += vec3(0.92, 0.95, 1.0) * fil * (0.12 + uOpen * 3.2) * (0.35 + disk);
  col += vec3(1.0) * disk * pow(f, 3.0) * uOpen * 2.4;
  col += vec3(0.85, 0.9, 1.0) * smoothstep(0.04, 0.0, abs(r - 0.97)) * (0.1 + uOpen * 4.0);
  col *= 1.0 - core * 0.97;
  gl_FragColor = vec4(col, 1.0);
}`

export default function Portal() {
  const { scene } = useGLTF(URL)
  const horizon = useRef<THREE.ShaderMaterial>(null)
  const parts = useMemo(() => {
    const root = scene.clone(true)
    const black = new THREE.MeshPhysicalMaterial({ color: '#060709', metalness: 0.96, roughness: 0.22, clearcoat: 0.4, clearcoatRoughness: 0.2, envMapIntensity: 1.4 })
    const housing = new THREE.MeshPhysicalMaterial({ color: '#0b0c10', metalness: 0.92, roughness: 0.36, clearcoat: 0.2, envMapIntensity: 1.2 })
    const edge = new THREE.MeshBasicMaterial({ color: '#ffffff', fog: false })
    const by = (n: string) => root.getObjectByName(n)
    root.traverse((o) => {
      const m = o as THREE.Mesh
      if (!m.isMesh) return
      let n = '', p: THREE.Object3D | null = m
      while (p) { n += p.name + ' '; p = p.parent } // names may sit on the mesh or its parent node
      m.material = n.includes('edge_glow') ? edge : n.includes('outer_housing') ? housing : black
    })
    return {
      root, edge, owned: [black, housing, edge],
      rings: [by('portal_ring_outer'), by('portal_ring_mid'), by('portal_ring_inner')],
      blades: by('portal_aperture_blades'),
    }
  }, [scene])
  useLayoutEffect(() => () => parts.owned.forEach((m) => m.dispose()), [parts])
  const g = useRef<THREE.Group>(null)
  const spin = useRef(0)
  const disc = useRef<THREE.Mesh>(null)
  useFrame((s, dt) => {
    g.current!.visible = rig.warp < 0.5
    const p = rig.portal
    spin.current += dt * (0.04 + p * p * 2.6)
    const [o, m, i] = parts.rings
    if (o) o.rotation.z = spin.current
    if (m) m.rotation.z = -spin.current * 1.35
    if (i) i.rotation.z = spin.current * 1.8
    if (parts.blades) {
      parts.blades.rotation.z = p * 0.5
      parts.blades.scale.setScalar(1 + p * 0.14) // blades retract outward as the aperture opens
    }
    disc.current!.scale.setScalar(1 + p * 0.14)
    parts.edge.color.setScalar(0.25 + p * 7)
    horizon.current!.uniforms.uTime.value = s.clock.elapsedTime
    horizon.current!.uniforms.uOpen.value = p
  })
  return (
    <group ref={g} position={PORTAL_POS}>
      <primitive object={parts.root} />
      <mesh ref={disc} position-z={-0.05}>
        <circleGeometry args={[APERTURE, 96]} />
        <shaderMaterial
          ref={horizon}
          uniforms={{ uTime: { value: 0 }, uOpen: { value: 0 } }}
          vertexShader="varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }"
          fragmentShader={horizonFrag}
        />
      </mesh>
    </group>
  )
}

useGLTF.preload(URL)
