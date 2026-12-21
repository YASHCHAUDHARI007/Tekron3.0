import { useGLTF } from '@react-three/drei'
import { useFrame } from '@react-three/fiber'
import { useLayoutEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { rig } from './rig'

const URL = '/models/lab_chamber.glb'

// Procedural brushed-metal micro streaks, shared as roughness and bump map.
function canvasTex(w: number, h: number, draw: (c: CanvasRenderingContext2D) => void, repeat: [number, number]) {
  const cv = document.createElement('canvas')
  cv.width = w
  cv.height = h
  draw(cv.getContext('2d')!)
  const t = new THREE.CanvasTexture(cv)
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.repeat.set(...repeat)
  t.anisotropy = 8
  return t
}
const brushed = () => canvasTex(512, 512, (c) => {
  c.fillStyle = '#8a8a8a'
  c.fillRect(0, 0, 512, 512)
  for (let i = 0; i < 2600; i++) {
    const y = Math.random() * 512
    c.fillStyle = `rgba(${Math.random() < 0.5 ? '255,255,255' : '0,0,0'},${0.04 + Math.random() * 0.08})`
    c.fillRect(Math.random() * 512 - 128, y, 60 + Math.random() * 320, 1)
  }
}, [1, 1])
type Lit = { m: THREE.MeshBasicMaterial; base: number; kind: 'hall' | 'runway' | 'pad' }

function useLab() {
  const { scene } = useGLTF(URL)
  return useMemo(() => {
    const root = scene.clone(true)
    const tex = brushed()
    const std = (color: string, metalness: number, roughness: number, bump = 0.004) =>
      new THREE.MeshStandardMaterial({ color, metalness, roughness, roughnessMap: tex, bumpMap: tex, bumpScale: bump, envMapIntensity: 1.1 })
    const mats = {
      wall_: std('#0a0b0e', 0.9, 0.5),
      rib_: std('#16191f', 0.92, 0.38),
      trim_: std('#8c93a0', 1, 0.24, 0.001),
      // lower roughness than the walls so the overhead strips streak across the deck (a reflector pass costs a full re-render)
      deck_: std('#0b0c10', 0.85, 0.42, 0.002),
      pad_: std('#121419', 0.9, 0.34),
    }
    const lit: Lit[] = []
    root.traverse((o) => {
      const mesh = o as THREE.Mesh
      if (!mesh.isMesh) return
      const n = mesh.name.toLowerCase() + ' ' + (mesh.parent?.name.toLowerCase() ?? '')
      if (n.includes('light_')) {
        const kind = n.includes('runway') ? 'runway' : n.includes('pad') ? 'pad' : 'hall'
        const m = new THREE.MeshBasicMaterial({ color: '#ffffff', fog: false })
        lit.push({ m, base: kind === 'hall' ? 5 : 2.2, kind })
        mesh.material = m
        return
      }
      const key = (Object.keys(mats) as (keyof typeof mats)[]).find((p) => n.includes(p)) ?? 'wall_'
      mesh.material = mats[key]
    })
    return { root, lit, owned: [...Object.values(mats), ...lit.map((l) => l.m)], tex }
  }, [scene])
}

// Ambient air particulates drifting through the overhead beams.
function Dust() {
  const n = 520
  const [geo, mat] = useMemo(() => {
    const p = new Float32Array(n * 3)
    for (let i = 0; i < n; i++) p.set([(Math.random() - 0.5) * 26, Math.random() * 11, 14 - Math.random() * 44], i * 3)
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(p, 3))
    const m = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      uniforms: { uTime: { value: 0 }, uPx: { value: 1 } },
      vertexShader: /* glsl */ `uniform float uTime, uPx; varying float vA;
        void main(){ vec3 p = position; float s = fract(sin(dot(p.xz, vec2(12.9, 78.2))) * 437.5);
          p.y = mod(p.y + uTime * (0.05 + s * 0.08), 11.0); p.x += sin(uTime * 0.2 + s * 30.0) * 0.6;
          vec4 mv = modelViewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * mv;
          gl_PointSize = uPx * (1.2 + s * 2.2) * (18.0 / -mv.z); vA = 0.18 + 0.4 * s; }`,
      fragmentShader: /* glsl */ `varying float vA; void main(){ float d = length(gl_PointCoord - 0.5); gl_FragColor = vec4(vec3(0.9, 0.93, 1.0), vA * smoothstep(0.5, 0.0, d)); }`,
    })
    return [g, m] as const
  }, [])
  useFrame((s) => { mat.uniforms.uTime.value = s.clock.elapsedTime; mat.uniforms.uPx.value = s.gl.getPixelRatio() })
  useLayoutEffect(() => () => { geo.dispose(); mat.dispose() }, [geo, mat])
  return <points geometry={geo} material={mat} frustumCulled={false} />
}

export default function Hangar() {
  const lab = useLab()
  const g = useRef<THREE.Group>(null)
  useLayoutEffect(() => () => { lab.owned.forEach((m) => m.dispose()); lab.tex.dispose() }, [lab])
  useFrame((s) => {
    g.current!.visible = rig.warp < 0.5
    const t = s.clock.elapsedTime
    for (const l of lab.lit) {
      // hall strips dim for ignition; runway and pad strips wake with the portal and chase toward it
      const k = l.kind === 'hall' ? 1 - 0.65 * rig.dim : 0.35 + rig.portal * (1.4 + 0.6 * Math.sin(t * 9))
      l.m.color.setScalar(l.base * k)
    }
  })
  return (
    <group ref={g}>
      <primitive object={lab.root} />
      <Dust />
    </group>
  )
}

useGLTF.preload(URL)
