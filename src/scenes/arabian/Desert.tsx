import { Environment, useGLTF } from '@react-three/drei'
import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import * as THREE from 'three'
import { noiseTex, skyMesh, sunDir, time } from './atmosphere'
import { material } from './materials'
import { MAP_GLSL, sandMaterial, setTerrainMap, terrainMap } from './sand'
import { CENTER, HALF, getTerrainHeight, noise, type Baked } from './terrain'
import { ARABIAN_EVENTS } from '../../data/arabianEvents'
import { stampPoints } from './obstacles'
import Optional from './Optional'
import { useArabian } from './stage'
import { metric, tale } from './tale'

// ---- terrain: baked off the main thread, once per visit to the site ----
let baked: Promise<Baked> | null = null
export function loadTerrain() {
  return (baked ??= new Promise<Baked>((resolve, reject) => {
    const w = new Worker(new URL('./terrain.worker.ts', import.meta.url), { type: 'module' })
    w.onmessage = (e: MessageEvent<Baked>) => { setTerrainMap(e.data.map); resolve(e.data); w.terminate() }
    w.onerror = (e) => { baked = null; reject(new Error(e.message)) }
  }))
}

const TILES = 8
// The grid is cut into tiles so the frustum drops what is behind the traveller.
function tiles({ xs, zs, heights, normals }: Baked) {
  const nx = xs.length, nz = zs.length, out: THREE.BufferGeometry[] = []
  const cuts = (n: number) => Array.from({ length: TILES + 1 }, (_, i) => Math.round((i * (n - 1)) / TILES))
  const cx = cuts(nx), cz = cuts(nz)
  for (let tj = 0; tj < TILES; tj++) for (let ti = 0; ti < TILES; ti++) {
    const i0 = cx[ti], i1 = cx[ti + 1], j0 = cz[tj], j1 = cz[tj + 1], w = i1 - i0 + 1, h = j1 - j0 + 1
    const pos = new Float32Array(w * h * 3), nor = new Float32Array(w * h * 3), idx = new Uint32Array((w - 1) * (h - 1) * 6)
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
      const s = (j0 + j) * nx + i0 + i, o = (j * w + i) * 3
      pos[o] = xs[i0 + i]; pos[o + 1] = heights[s]; pos[o + 2] = zs[j0 + j]
      nor[o] = normals[s * 3]; nor[o + 1] = normals[s * 3 + 1]; nor[o + 2] = normals[s * 3 + 2]
    }
    let k = 0
    for (let j = 0; j < h - 1; j++) for (let i = 0; i < w - 1; i++) {
      const a = j * w + i
      idx.set([a, a + w, a + 1, a + 1, a + w, a + w + 1], k); k += 6
    }
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3))
    g.setAttribute('normal', new THREE.BufferAttribute(nor, 3))
    g.setIndex(new THREE.BufferAttribute(idx, 1))
    out.push(g)
  }
  return out
}

function Terrain({ data }: { data: Baked }) {
  const geos = useMemo(() => tiles(data), [data])
  const mat = useMemo(() => sandMaterial(), [])
  useLayoutEffect(() => () => { geos.forEach((g) => g.dispose()); mat.dispose() }, [geos, mat])
  return <>{geos.map((g, i) => <mesh key={i} geometry={g} material={mat} receiveShadow />)}</>
}

// ---- wind: long wisps of sand skimming the dunes around the camera, and motes hanging in the light ----
function Drift() {
  const [wisps, motes] = useMemo(() => {
    const N = 260, plane = new THREE.PlaneGeometry(1, 1, 14, 2), g = new THREE.InstancedBufferGeometry()
    g.index = plane.index; g.setAttribute('position', plane.getAttribute('position')); g.setAttribute('uv', plane.getAttribute('uv'))
    const r = new Float32Array(N * 4)
    for (let i = 0; i < r.length; i++) r[i] = Math.random()
    g.setAttribute('aRnd', new THREE.InstancedBufferAttribute(r, 4))
    g.instanceCount = N
    const uniforms = { uTime: time, uNoise: { value: noiseTex }, uTerrain: terrainMap }
    const m = new THREE.Mesh(g, new THREE.ShaderMaterial({
      uniforms, transparent: true, depthWrite: false, side: THREE.DoubleSide,
      vertexShader: /* glsl */ `
attribute vec4 aRnd; uniform float uTime; varying vec2 vUv; varying float vA, vS; varying vec3 vP;
${MAP_GLSL}
const float R = 95.0;
void main(){
  vec2 wind = vec2(0.94, 0.34), side = vec2(-0.34, 0.94);
  float len = 9.0 + aRnd.z * 15.0, wid = 1.4 + aRnd.w * 2.6;
  vec2 c = aRnd.xy * 2.0 * R + wind * uTime * (5.5 + aRnd.z * 5.0);
  c = mod(c - cameraPosition.xz + R, 2.0 * R) - R + cameraPosition.xz; // an endless field wrapped round the camera
  vec2 p = c + wind * position.x * len + side * sin(position.x * 4.0 + aRnd.x * 30.0 + uTime) * 0.7;
  vec4 t = textureLod(uTerrain, terrainUv(p), 0.0);
  // a soft billow, always broadside to the eye, that thickens and rises as it streams
  float h = wid * mix(0.25, 1.0, smoothstep(-0.5, 0.4, position.x));
  vec3 mid = vec3(p.x, t.r + h * 0.22, p.y), across = normalize(cross(vec3(wind.x, 0.0, wind.y), cameraPosition - mid));
  if (across.y < 0.0) across = -across;
  vP = mid + across * position.y * h; vUv = uv; vS = aRnd.x;
  float d = length(vP - cameraPosition);
  // strongest where the wind tears over a crest
  float crest = smoothstep(-0.06, 0.16, -dot(t.ba, wind)) ;
  vA = smoothstep(R, R * 0.6, d) * smoothstep(2.5, 9.0, d) * (0.22 + 0.78 * crest) * (0.25 + 0.75 * t.g);
  gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.0);
}`,
      fragmentShader: /* glsl */ `
uniform float uTime; uniform sampler2D uNoise; varying vec2 vUv; varying float vA, vS; varying vec3 vP;
void main(){
  float n = texture2D(uNoise, vec2(vUv.x * 0.22 - uTime * 0.07 + vS * 5.0, vUv.y * 0.16 + vS * 9.0)).r;
  float n2 = texture2D(uNoise, vec2(vUv.x * 0.7 - uTime * 0.21, vUv.y * 0.34 + vS)).g;
  float a = smoothstep(0.36, 0.78, n * 0.6 + n2 * 0.4) * smoothstep(0.0, 0.4, vUv.x) * smoothstep(1.0, 0.5, vUv.x) * pow(max(sin(3.14159 * vUv.y), 0.0), 1.6);
  gl_FragColor = vec4(vec3(0.98, 0.55, 0.27), a * vA * 0.24);
}`,
    }))
    const M = 900, mg = new THREE.BufferGeometry(), mr = new Float32Array(M * 4)
    for (let i = 0; i < mr.length; i++) mr[i] = Math.random()
    mg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(M * 3), 3))
    mg.setAttribute('aRnd', new THREE.BufferAttribute(mr, 4))
    const p = new THREE.Points(mg, new THREE.ShaderMaterial({
      uniforms, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: /* glsl */ `
attribute vec4 aRnd; uniform float uTime; varying float vA;
const vec3 B = vec3(26.0, 12.0, 26.0);
void main(){
  vec3 q = aRnd.xyz * B * 2.0 + vec3(2.1, 0.12, 0.76) * uTime * (0.35 + aRnd.w * 0.6) + vec3(0.0, sin(uTime * 0.6 + aRnd.x * 40.0) * 0.5, 0.0);
  vec3 p = mod(q - cameraPosition + B, 2.0 * B) - B + cameraPosition;
  vec4 mv = viewMatrix * vec4(p, 1.0);
  vA = smoothstep(26.0, 14.0, length(p - cameraPosition)) * (0.35 + 0.65 * pow(0.5 + 0.5 * sin(uTime * (1.0 + aRnd.w * 3.0) + aRnd.y * 60.0), 3.0));
  gl_PointSize = clamp((5.0 + aRnd.w * 9.0) / -mv.z, 1.0, 5.0);
  gl_Position = projectionMatrix * mv;
}`,
      fragmentShader: 'varying float vA; void main(){ float a = smoothstep(0.5, 0.1, length(gl_PointCoord - 0.5)) * vA; gl_FragColor = vec4(vec3(1.0, 0.62, 0.3) * a * 0.55, a); }',
    }))
    m.frustumCulled = p.frustumCulled = false
    m.renderOrder = 3; p.renderOrder = 6
    return [m, p]
  }, [])
  useLayoutEffect(() => () => { for (const o of [wisps, motes]) { o.geometry.dispose(); (o.material as THREE.Material).dispose() } }, [wisps, motes])
  return <><primitive object={wisps} /><primitive object={motes} /></>
}

// ---- props ----
const PROPS = '/models/arabian/desert_props.glb'
type Spot = { x: number; z: number; s: number; r: number; sink?: number }
const rng = (seed: number) => () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646
const palaceDist = (x: number, z: number) => Math.min(...ARABIAN_EVENTS.map((e) => Math.hypot(x - e.x, z - e.z)))

export type PropFire = { p: THREE.Vector3; group: number }
// Seeded scatter: the same desert every visit, clear of the landing pad, the palaces and the flight lines.
function layout() {
  const r = rng(4211), out: Record<string, Spot[]> = {}
  const put = (k: string, s: Spot) => (out[k] ??= []).push(s)
  const scatter = (n: number, ok: (x: number, z: number) => boolean, f: (x: number, z: number) => void) => {
    for (let i = 0, tries = 0; i < n && tries < n * 60; tries++) {
      const x = CENTER.x + (r() * 2 - 1) * (HALF - 25), z = CENTER.z + (r() * 2 - 1) * (HALF - 25)
      if (ok(x, z)) { f(x, z); i++ }
    }
  }
  // rock country gathers in clusters
  const rocky = (x: number, z: number) => noise(x / 140 + 3, z / 140 - 8) > 0.12
  scatter(26, (x, z) => rocky(x, z) && palaceDist(x, z) > 112 && Math.hypot(x, z) > 95, (x, z) => {
    put(['rock_spire_a', 'rock_spire_b', 'rock_spire_c'][Math.floor(r() * 3)], { x, z, s: 0.7 + r() * 0.75, r: r() * 6.28, sink: 1.2 })
    for (let k = 0; k < 2; k++) { const a = r() * 6.28, d = 12 + r() * 16; put(r() < 0.5 ? 'rock_low_a' : 'rock_low_b', { x: x + Math.cos(a) * d, z: z + Math.sin(a) * d, s: 0.5 + r() * 1.1, r: r() * 6.28, sink: 0.6 }) }
  })
  put('rock_arch', { x: -108, z: -78, s: 1.15, r: 0.35, sink: 0.8 })
  put('rock_arch', { x: 250, z: -40, s: 1.4, r: -0.9, sink: 1 })
  put('rock_spire_b', { x: 122, z: -66, s: 0.9, r: 2.2, sink: 1.2 })
  put('rock_low_a', { x: -19, z: -33, s: 0.75, r: 1.1, sink: 0.7 })
  put('rock_low_b', { x: 24, z: -27, s: 0.55, r: 0.4, sink: 0.6 })
  // oases: palms crowd the shoulders of each palace rise and one hollow on the way
  const palm = (cx: number, cz: number, rad: number, n: number, ok = (_x: number, _z: number) => true) => {
    for (let i = 0, t = 0; i < n && t < n * 40; t++) {
      const a = r() * 6.28, d = Math.sqrt(r()) * rad, x = cx + Math.cos(a) * d, z = cz + Math.sin(a) * d
      if (!ok(x, z)) continue
      put(r() < 0.55 ? 'palm_a' : 'palm_b', { x, z, s: 0.8 + r() * 0.5, r: r() * 6.28 }); i++
      if (r() < 0.6) put('palm_young', { x: x + (r() - 0.5) * 6, z: z + (r() - 0.5) * 6, s: 0.6 + r() * 0.7, r: r() * 6.28 })
      for (let k = 0; k < 2; k++) put('grass_tuft', { x: x + (r() - 0.5) * 7, z: z + (r() - 0.5) * 7, s: 0.8 + r() * 0.8, r: r() * 6.28 })
    }
  }
  for (const e of ARABIAN_EVENTS) {
    const c = Math.cos(e.yaw), s = Math.sin(e.yaw)
    const world = (lx: number, lz: number) => [e.x + lx * c + lz * s, e.z - lx * s + lz * c] as const
    for (const side of [-1, 1]) { const [x, z] = world(side * 40, 56); palm(x, z, 15, 9) }
    // processional way: braziers near the gate, lanterns farther out
    for (const side of [-1, 1]) for (const [k, d] of [['brazier', 58], ['brazier', 74], ['lantern', 90], ['lantern', 104], ['lantern', 118]] as const) {
      const [x, z] = world(side * 9, d); put(k, { x, z, s: k === 'brazier' ? 1.25 : 1.15, r: e.yaw })
    }
  }
  palm(-20, -74, 13, 10, (x, z) => Math.hypot(x + 20, z + 74) > 4)
  scatter(110, (x, z) => palaceDist(x, z) > 70 && Math.hypot(x, z) > 9, (x, z) => put('shrub', { x, z, s: 0.6 + r() * 1.1, r: r() * 6.28 }))
  scatter(260, (x, z) => palaceDist(x, z) > 60 && Math.hypot(x, z) > 6 && noise(x / 60, z / 60 + 5) > 0, (x, z) => put('grass_tuft', { x, z, s: 0.7 + r() * 0.9, r: r() * 6.28 }))
  for (let i = 0; i < 9; i++) { const a = -1.1 + r() * 2.2, d = 5 + r() * 12; put('grass_tuft', { x: Math.sin(a) * d, z: -Math.cos(a) * d - 2, s: 0.7 + r() * 0.5, r: r() * 6.28 }) }
  return out
}
export const PLACED = layout()
export const brazierFires = (): PropFire[] => (PLACED.brazier ?? []).map((b, i) => ({ p: new THREE.Vector3(b.x, getTerrainHeight(b.x, b.z) + 1.62 * b.s, b.z), group: Math.floor(i / 4) }))

const SMALL = new Set(['grass_tuft', 'shrub', 'palm_young'])
// metres past which a region of these is a pixel or two each and stops being drawn
const REACH: Record<string, number> = { grass_tuft: 85, shrub: 140, palm_young: 210, lantern: 190, rock_low_a: 290, rock_low_b: 290 }
const CELL = 106
function Props() {
  const { scene } = useGLTF(PROPS)
  const group = useMemo(() => {
    const g = new THREE.Group(), m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0)
    scene.updateMatrixWorld(true)
    for (const [name, spots] of Object.entries(PLACED)) {
      const node = scene.getObjectByName(name)
      if (!node) { console.warn(`desert_props.glb has no "${name}"`); continue }
      node.traverse((o) => {
        const mesh = o as THREE.Mesh
        if (!mesh.isMesh) return
        const mat = material((mesh.material as THREE.Material).name)
        const geo = metric(mesh, scene) // every prop is modelled standing at the origin
        // split by region so instances outside the view are culled together
        const cell = REACH[name] ? CELL : CELL * 2, cells = new Map<string, Spot[]>()
        for (const s of spots) { const k = `${Math.floor((s.x - CENTER.x) / cell)}:${Math.floor((s.z - CENTER.z) / cell)}`; cells.set(k, [...(cells.get(k) ?? []), s]) }
        for (const list of cells.values()) {
          const im = new THREE.InstancedMesh(geo, mat, list.length)
          list.forEach((s, i) => {
            q.setFromAxisAngle(up, s.r)
            m4.compose(new THREE.Vector3(s.x, getTerrainHeight(s.x, s.z) - (s.sink ?? 0.05), s.z), q, new THREE.Vector3(s.s, s.s, s.s))
            im.setMatrixAt(i, m4)
            if (name.startsWith('rock')) stampPoints(geo, m4)
          })
          im.computeBoundingSphere()
          im.castShadow = name !== 'grass_tuft'
          im.receiveShadow = !SMALL.has(name)
          if (mat.name === 'palm_leaf' || (mesh.material as THREE.Material).name === 'palm_leaf') {
            im.customDepthMaterial = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: (mat as THREE.MeshStandardMaterial).map, alphaTest: 0.45 })
          }
          im.userData.reach = REACH[name]
          g.add(im)
        }
      })
    }
    return g
  }, [scene])
  useLayoutEffect(() => () => { group.traverse((o) => { if ((o as THREE.InstancedMesh).isInstancedMesh) { (o as THREE.InstancedMesh).geometry.dispose(); (o as THREE.InstancedMesh).dispose() } }) }, [group])
  useFrame(({ camera }) => {
    for (const o of group.children as THREE.InstancedMesh[]) {
      const s = o.boundingSphere
      if (o.userData.reach && s) o.visible = tale.warm || camera.position.distanceTo(s.center) - s.radius < o.userData.reach
    }
  })
  return <primitive object={group} />
}

// ---- light ----
// One sun, one shadow map, two uses: a tight live box round the landing site for the story, then a wide still
// covering all three palaces, drawn once as the carpet unrolls (nothing that casts moves after that; the carpet's own
// shadow is worked out in the sand shader). Taking off for home goes back to the tight one.
export const shadows = { live: true, dirty: true }
function Sun() {
  const light = useRef<THREE.DirectionalLight>(null)
  const gl = useThree((s) => s.gl)
  const wide = useArabian((s) => (s.stage === 'mount' || s.stage === 'flight') && !s.leaving)
  const target = useMemo(() => new THREE.Object3D(), [])
  useEffect(() => {
    gl.shadowMap.autoUpdate = false
    const l = light.current!, c = l.shadow.camera
    const [cx, cz, half, size, depth] = wide ? [8, -160, 215, 4096, 900] : [4, 2, 24, 2048, 260]
    target.position.set(cx, wide ? 14 : 0, cz)
    target.updateMatrixWorld()
    l.position.copy(target.position).addScaledVector(sunDir, depth / 2)
    c.left = -half; c.right = half; c.top = wide ? half * 0.55 : half * 0.6; c.bottom = -c.top; c.near = 1; c.far = depth
    c.updateProjectionMatrix()
    l.shadow.mapSize.set(size, wide ? 2048 : size)
    l.shadow.map?.dispose()
    l.shadow.map = null
    l.shadow.bias = wide ? -0.0009 : -0.0006
    l.shadow.normalBias = wide ? 0.25 : 0.03
    l.shadow.radius = 2.2
    shadows.live = !wide
    shadows.dirty = true
  }, [wide, gl, target])
  useFrame(() => {
    if (shadows.live || shadows.dirty) { gl.shadowMap.needsUpdate = true; shadows.dirty = false }
  })
  return (
    <>
      <directionalLight ref={light} color="#ffa35c" intensity={5.4} castShadow target={target} />
      <primitive object={target} />
      <hemisphereLight args={['#5d6cc0', '#6b3a22', 1.15]} />
    </>
  )
}

export default function Desert() {
  const [data, setData] = useState<Baked | null>(null)
  const sky = useMemo(() => skyMesh(false), [])
  const envSky = useMemo(() => skyMesh(true), [])
  useEffect(() => { let on = true; void loadTerrain().then((d) => on && setData(d)); return () => { on = false } }, [])
  useFrame((_, dt) => { time.value += Math.min(dt, 0.1) })
  return (
    <>
      <primitive object={sky} />
      <Environment resolution={256} frames={1}><primitive object={envSky} scale={50} /></Environment>
      <Sun />
      {data && <Terrain data={data} />}
      {data && <Optional name="desert_props.glb"><Props /></Optional>}
      <Drift />
    </>
  )
}
