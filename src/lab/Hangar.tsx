import { useFrame } from '@react-three/fiber'
import { useLayoutEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { rig } from './rig'

const CYAN = new THREE.Color('#38d9ff').multiplyScalar(2.2)
const ORANGE = new THREE.Color('#ff7a1f').multiplyScalar(2.4)
const HALF = 15 // hall half-width
const HEIGHT = 11
const STEP = 7
const Z0 = 28
const COUNT = 13 // ribs per side, receding from the camera
const zs = Array.from({ length: COUNT }, (_, i) => Z0 - i * STEP)

const tmp = new THREE.Object3D()
function Instances({ n, fill, children }: { n: number; fill: (i: number, o: THREE.Object3D) => void; children: React.ReactNode }) {
  const ref = useRef<THREE.InstancedMesh>(null)
  useLayoutEffect(() => {
    const m = ref.current!
    for (let i = 0; i < n; i++) {
      tmp.position.set(0, 0, 0)
      tmp.rotation.set(0, 0, 0)
      tmp.scale.set(1, 1, 1)
      fill(i, tmp)
      tmp.updateMatrix()
      m.setMatrixAt(i, tmp.matrix)
    }
    m.instanceMatrix.needsUpdate = true
  }, [n, fill])
  return (
    <instancedMesh ref={ref} args={[undefined, undefined, n]} frustumCulled={false}>
      <boxGeometry />
      {children}
    </instancedMesh>
  )
}

const pillar = (i: number, o: THREE.Object3D) => {
  const side = i % 2 ? 1 : -1
  o.position.set(side * (HALF - 0.4), HEIGHT / 2, zs[i >> 1])
  o.scale.set(1.6, HEIGHT, 1.6)
}
const beam = (i: number, o: THREE.Object3D) => {
  o.position.set(0, HEIGHT, zs[i])
  o.scale.set(HALF * 2, 0.9, 1.4)
}
const beamStrip = (i: number, o: THREE.Object3D) => {
  o.position.set(0, HEIGHT - 0.5, zs[i])
  o.scale.set(HALF * 2 - 3, 0.06, 0.12)
}
const pillarStrip = (i: number, o: THREE.Object3D) => {
  const side = i % 2 ? 1 : -1
  o.position.set(side * (HALF - 1.22), 5.4, zs[i >> 1])
  o.scale.set(0.05, 9.6, 0.12)
}
const floorStrip = (i: number, o: THREE.Object3D) => {
  o.position.set((i ? 1 : -1) * (HALF - 2), 0.04, -22)
  o.scale.set(0.12, 0.04, 100)
}
const wallStrip = (i: number, o: THREE.Object3D) => {
  o.position.set((i ? 1 : -1) * (HALF - 0.6), 3.6, -22)
  o.scale.set(0.06, 0.12, 100)
}

const gridFrag = /* glsl */ `
uniform vec3 uFog; uniform float uTime;
varying vec3 vW;
float line(float v, float w){ float d = abs(fract(v - 0.5) - 0.5) / fwidth(v); return 1.0 - smoothstep(w, w + 1.0, d); }
void main(){
  vec2 p = vW.xz;
  float minor = max(line(p.x, 0.6), line(p.y, 0.6));
  float major = max(line(p.x / 5.0, 1.0), line(p.y / 5.0, 1.0));
  float r = length(p);
  float pad = smoothstep(7.5, 0.0, r);
  float dist = length(vW - cameraPosition);
  float fade = exp(-dist * 0.022);
  float pulse = 0.5 + 0.5 * sin(p.y * 0.25 - uTime * 1.6);
  vec3 base = vec3(0.012, 0.02, 0.07) + vec3(0.02, 0.07, 0.14) * pad;
  vec3 gl = vec3(0.12, 0.7, 1.0) * (minor * 0.16 + major * 0.55) * (0.5 + 0.9 * pulse * smoothstep(0.0, 1.0, abs(p.x) / 14.0 + 0.2));
  gl += vec3(1.0, 0.45, 0.1) * major * pad * 0.5;
  vec3 col = (base + gl) * fade;
  col = mix(uFog, col, fade);
  gl_FragColor = vec4(col, 1.0);
  #include <colorspace_fragment>
}`

function Floor() {
  const uniforms = useMemo(() => ({ uFog: { value: new THREE.Color('#050824') }, uTime: { value: 0 } }), [])
  useFrame((s) => (uniforms.uTime.value = s.clock.elapsedTime))
  return (
    <mesh rotation-x={-Math.PI / 2} position={[0, 0, -22]}>
      <planeGeometry args={[HALF * 2, 100]} />
      <shaderMaterial
        uniforms={uniforms}
        vertexShader={`varying vec3 vW; void main(){ vec4 w = modelMatrix * vec4(position,1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`}
        fragmentShader={gridFrag}
      />
    </mesh>
  )
}

const padFrag = /* glsl */ `
uniform float uTime; varying vec2 vUv;
void main(){
  vec2 p = vUv * 2.0 - 1.0; float r = length(p); float a = atan(p.y, p.x);
  if (r > 1.0) discard;
  float rings = smoothstep(0.02, 0.0, abs(r - 0.96)) + smoothstep(0.015, 0.0, abs(r - 0.72)) * 0.6 + smoothstep(0.012, 0.0, abs(r - 0.46)) * 0.5;
  float seg = step(0.5, fract(a * 24.0 / 6.2831 + uTime * 0.05)) * smoothstep(0.9, 0.78, r) * smoothstep(0.62, 0.74, r);
  float spoke = smoothstep(0.012, 0.0, abs(sin(a * 4.0 + uTime * 0.4)) * r) * smoothstep(0.7, 0.2, r) * 0.0;
  float core = smoothstep(0.55, 0.0, r);
  vec3 cy = vec3(0.1, 0.8, 1.0), or = vec3(1.0, 0.45, 0.08);
  vec3 c = cy * rings * 1.6 + or * seg * 0.7 + cy * core * 0.28 + or * smoothstep(0.2, 0.0, r) * 0.5;
  float al = clamp(rings + seg * 0.7 + core * 0.35 + spoke, 0.0, 1.0);
  gl_FragColor = vec4(c, al);
}`

function Pad() {
  const u = useMemo(() => ({ uTime: { value: 0 } }), [])
  const ticks = useRef<THREE.Group>(null)
  useFrame((s, dt) => {
    u.uTime.value = s.clock.elapsedTime
    ticks.current!.rotation.y += dt * 0.12
  })
  return (
    <group>
      <mesh rotation-x={-Math.PI / 2} position-y={0.03}>
        <circleGeometry args={[6.2, 96]} />
        <shaderMaterial uniforms={u} transparent depthWrite={false} blending={THREE.AdditiveBlending}
          vertexShader={`varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`}
          fragmentShader={padFrag} />
      </mesh>
      <group ref={ticks}>
        <Instances n={48} fill={tickFill}>
          <meshBasicMaterial color={CYAN} toneMapped={false} />
        </Instances>
      </group>
      <mesh rotation-x={-Math.PI / 2} position-y={0.05}>
        <ringGeometry args={[6.25, 6.4, 96]} />
        <meshBasicMaterial color={ORANGE} toneMapped={false} />
      </mesh>
      <Beam />
    </group>
  )
}
const tickFill = (i: number, o: THREE.Object3D) => {
  const a = (i / 48) * Math.PI * 2
  o.position.set(Math.cos(a) * 6.8, 0.05, Math.sin(a) * 6.8)
  o.rotation.y = -a
  o.scale.set(i % 4 ? 0.22 : 0.7, 0.03, 0.06)
}

function Beam() {
  return (
    <mesh position-y={4.2}>
      <cylinderGeometry args={[4.2, 5.6, 8.4, 64, 1, true]} />
      <shaderMaterial transparent depthWrite={false} side={THREE.DoubleSide} blending={THREE.AdditiveBlending}
        vertexShader={`varying float vY; void main(){ vY = position.y / 8.4 + 0.5; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`}
        fragmentShader={`varying float vY; void main(){ float a = pow(1.0 - vY, 2.4) * 0.16; gl_FragColor = vec4(vec3(0.15, 0.65, 1.0) * a * 2.0, a); }`} />
    </mesh>
  )
}

function Dust() {
  const n = 900
  const [geo, mat] = useMemo(() => {
    const g = new THREE.BufferGeometry()
    const p = new Float32Array(n * 3)
    const s = new Float32Array(n)
    for (let i = 0; i < n; i++) {
      p[i * 3] = (Math.random() - 0.5) * 28
      p[i * 3 + 1] = Math.random() * 10
      p[i * 3 + 2] = 16 - Math.random() * 64
      s[i] = Math.random()
    }
    g.setAttribute('position', new THREE.BufferAttribute(p, 3))
    g.setAttribute('aSeed', new THREE.BufferAttribute(s, 1))
    const m = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      uniforms: { uTime: { value: 0 }, uPx: { value: 1 } },
      vertexShader: `uniform float uTime, uPx; attribute float aSeed; varying float vA; varying float vH;
        void main(){ vec3 p = position;
          p.y = mod(p.y + uTime * (0.12 + aSeed * 0.25), 10.0);
          p.x += sin(uTime * 0.3 + aSeed * 40.0) * 0.6; p.z += cos(uTime * 0.25 + aSeed * 30.0) * 0.6;
          vec4 mv = modelViewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * mv;
          gl_PointSize = (1.2 + aSeed * 2.6) * uPx * 14.0 / -mv.z;
          vA = (0.25 + aSeed * 0.75) * smoothstep(0.0, 1.5, p.y) * smoothstep(10.0, 7.0, p.y) * exp(mv.z * 0.02); vH = step(0.7, aSeed); }`,
      fragmentShader: `varying float vA; varying float vH; void main(){ float d = length(gl_PointCoord - 0.5); float a = smoothstep(0.5, 0.0, d) * vA;
          vec3 c = mix(vec3(0.3, 0.8, 1.0), vec3(1.0, 0.55, 0.2), vH); gl_FragColor = vec4(c * a * 1.6, a); }`,
    })
    return [g, m] as const
  }, [])
  useFrame((s) => {
    mat.uniforms.uTime.value = s.clock.elapsedTime
    mat.uniforms.uPx.value = s.gl.getPixelRatio()
  })
  useLayoutEffect(() => () => { geo.dispose(); mat.dispose() }, [geo, mat])
  return <points geometry={geo} material={mat} frustumCulled={false} />
}


// Back wall: a recessed chrono-bay portal. Brushed metal bezel, stepped inner lips, receding tunnel grid, segmented ticks, fake bloom.
const brushed = () => {
  const c = document.createElement('canvas')
  c.width = c.height = 512
  const g = c.getContext('2d')!
  g.fillStyle = '#3a4468'
  g.fillRect(0, 0, 512, 512)
  let seed = 7
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647)
  for (let i = 0; i < 420; i++) {
    const l = 40 + rnd() * 90
    g.strokeStyle = `rgba(${l * 0.8},${l * 0.9},${l * 1.4},${0.25 + rnd() * 0.4})`
    g.lineWidth = 0.6 + rnd() * 1.6
    g.beginPath()
    g.arc(256, 256, 120 + rnd() * 136, 0, 7)
    g.stroke()
  }
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  return t
}

const portalFrag = /* glsl */ `
uniform float uTime; varying vec2 vUv;
float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
void main(){
  vec2 p = vUv * 2.0 - 1.0; float r = length(p); float a = atan(p.y, p.x);
  if (r > 1.0) discard;
  float d = 0.18 / max(r, 0.02);                      // depth along the tunnel
  float ring = abs(fract(d * 1.4 - uTime * 0.18) - 0.5);
  float spoke = abs(fract(a * 14.0 / 6.2831) - 0.5);
  float w = min(fwidth(d) * 1.2, 0.05) + 0.01;
  float grid = smoothstep(0.03 + w, 0.0, 0.5 - ring);
  float sp = smoothstep(0.035, 0.0, 0.5 - spoke);
  float fade = smoothstep(0.05, 0.6, r) * (1.0 - smoothstep(0.7, 1.0, r) * 0.6);
  vec3 col = vec3(0.001, 0.002, 0.009) + vec3(0.004, 0.012, 0.03) * r;
  col += vec3(0.1, 0.55, 0.85) * (grid * 0.22 + sp * 0.14) * fade;
  col += vec3(1.0, 0.5, 0.15) * smoothstep(0.08, 0.0, r) * 0.25;
  vec2 g = vUv * 60.0; vec2 q = floor(g); float st = step(0.97, h(q)) * smoothstep(0.22, 0.0, length(fract(g) - 0.5)); col += st * vec3(0.6, 0.8, 1.0) * (0.25 + 0.5 * h(q + 3.0)) * smoothstep(0.1, 0.5, r);
  col *= 1.0 - smoothstep(0.82, 1.0, r) * 0.7;        // darker toward the lip: it reads as deep
  gl_FragColor = vec4(col, 1.0);
  #include <colorspace_fragment>
}`
const haloFrag = /* glsl */ `
varying vec2 vUv;
void main(){
  vec2 p = vUv * 2.0 - 1.0; float r = length(p); float a = atan(p.y, p.x);
  float rim = exp(-pow((r - 0.68) * 9.0, 2.0));
  float wide = exp(-pow((r - 0.68) * 3.0, 2.0)) * 0.25;
  vec3 c = mix(vec3(0.1, 0.65, 1.0), vec3(1.0, 0.5, 0.12), 0.5 + 0.5 * sin(a * 2.0 + 0.6));
  float al = (rim * 0.55 + wide) * smoothstep(1.0, 0.9, r);
  gl_FragColor = vec4(c * al, al);
}`
const ptick = (i: number, o: THREE.Object3D) => {
  const a = (i / 72) * Math.PI * 2
  const big = i % 6 === 0
  o.position.set(Math.cos(a) * 7.0, Math.sin(a) * 7.0, 0.12)
  o.rotation.z = a
  o.scale.set(big ? 0.95 : 0.5, big ? 0.18 : 0.11, 0.04)
}
const cyanTick = (i: number, o: THREE.Object3D) => ptick(i * 2, o)
const amberTick = (i: number, o: THREE.Object3D) => ptick(i * 2 + 1, o)
const steps: [number, number, number, string][] = [
  [6.4, 5.8, -0.45, '#1a2350'],
  [5.8, 5.3, -0.95, '#0e1538'],
  [5.3, 5.0, -1.4, '#080d26'],
]

function Portal() {
  const tex = useMemo(brushed, [])
  const u = useMemo(() => ({ uTime: { value: 0 } }), [])
  useFrame((s) => { u.uTime.value = s.clock.elapsedTime })
  useLayoutEffect(() => () => tex.dispose(), [tex])
  return (
    <group position={[0, 5.6, -63]}>
      <mesh position-z={-1.9}>
        <planeGeometry args={[24, 24]} />
        <shaderMaterial transparent depthWrite={false} blending={THREE.AdditiveBlending} fog={false}
          vertexShader={`varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`}
          fragmentShader={haloFrag} />
      </mesh>
      <mesh>
        <ringGeometry args={[6.4, 8.0, 96]} />
        <meshStandardMaterial map={tex} color="#7f8fc8" metalness={0.8} roughness={0.35} fog={false} />
      </mesh>
      <mesh position-z={0.04}>
        <ringGeometry args={[7.9, 8.0, 96]} />
        <meshBasicMaterial color="#9fb4ff" toneMapped={false} fog={false} transparent opacity={0.5} />
      </mesh>
      {steps.map(([o, i, z, c]) => (
        <mesh key={z} position-z={z}>
          <ringGeometry args={[i, o, 96]} />
          <meshStandardMaterial color={c} metalness={0.8} roughness={0.4} fog={false} />
        </mesh>
      ))}
      <mesh position-z={-1.5}>
        <circleGeometry args={[5.05, 96]} />
        <shaderMaterial uniforms={u} fog={false}
          vertexShader={`varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`}
          fragmentShader={portalFrag} />
      </mesh>
      <mesh position-z={-1.42}>
        <ringGeometry args={[4.98, 5.06, 96]} />
        <meshBasicMaterial color={CYAN} toneMapped={false} fog={false} />
      </mesh>
      <Instances n={36} fill={cyanTick}>
        <meshBasicMaterial color={CYAN} toneMapped={false} fog={false} transparent blending={THREE.AdditiveBlending} />
      </Instances>
      <Instances n={36} fill={amberTick}>
        <meshBasicMaterial color={ORANGE} toneMapped={false} fog={false} transparent blending={THREE.AdditiveBlending} />
      </Instances>
    </group>
  )
}

export default function Hangar() {
  const g = useRef<THREE.Group>(null)
  useFrame(() => {
    g.current!.position.z = rig.labZ
    g.current!.visible = rig.labZ < 90
  })
  return (
    <group ref={g}>
      <Floor />
      <Pad />
      <Dust />
      {/* walls */}
      {[-1, 1].map((s) => (
        <mesh key={s} position={[s * (HALF + 0.1), HEIGHT / 2, -22]} rotation-y={-s * Math.PI / 2}>
          <planeGeometry args={[100, HEIGHT]} />
          <meshStandardMaterial color="#0a1238" roughness={0.55} metalness={0.7} />
        </mesh>
      ))}
      <mesh position={[0, HEIGHT + 0.6, -22]} rotation-x={Math.PI / 2}>
        <planeGeometry args={[HALF * 2, 100]} />
        <meshStandardMaterial color="#070c2a" roughness={0.6} metalness={0.5} />
      </mesh>
      <Instances n={COUNT * 2} fill={pillar}>
        <meshStandardMaterial color="#111a4c" roughness={0.4} metalness={0.8} />
      </Instances>
      <Instances n={COUNT} fill={beam}>
        <meshStandardMaterial color="#0d1544" roughness={0.45} metalness={0.8} />
      </Instances>
      <Instances n={COUNT} fill={beamStrip}>
        <meshBasicMaterial color={ORANGE} toneMapped={false} />
      </Instances>
      <Instances n={COUNT * 2} fill={pillarStrip}>
        <meshBasicMaterial color={CYAN} toneMapped={false} />
      </Instances>
      <Instances n={2} fill={floorStrip}>
        <meshBasicMaterial color={CYAN} toneMapped={false} />
      </Instances>
      <Instances n={2} fill={wallStrip}>
        <meshBasicMaterial color={ORANGE} toneMapped={false} />
      </Instances>
      <Portal />
    </group>
  )
}
