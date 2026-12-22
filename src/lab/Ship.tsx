import { useGLTF } from '@react-three/drei'
import { useFrame } from '@react-three/fiber'
import { Component, useLayoutEffect, useMemo, useRef, type ReactNode } from 'react'
import * as THREE from 'three'
import { useApp } from '../store/useApp'
import { LIVERIES } from '../config/shipLiveries'
import { SHIP } from '../config/shipModel'
import { applyLivery, liveryUniforms, markings } from './livery'
import { clipShip, portalClip } from './portalClip'
import { HOVER, rig } from './rig'
import { slot, tintSlots, type Slot } from './slotLivery'
import { PadLight, VtolJets } from './Vtol'

// Any model that fails to load hides itself and raises the on-screen reload notice.
export class ModelBoundary extends Component<{ name: string; children: ReactNode }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() {
    return { failed: true }
  }
  componentDidCatch(err: unknown) {
    console.error(`${this.props.name} failed to load`, err)
    useApp.getState().set({ loadError: true })
  }
  render() {
    return this.state.failed ? null : this.props.children
  }
}

// Normalise any GLB: nose to -Z, centred on X/Z, bottom resting on y=0, largest span = SHIP.span.
function useShip() {
  const { scene } = useGLTF(SHIP.url)
  return useMemo(() => {
    const model = scene.clone(true)
    model.rotation.y = SHIP.yaw
    const wrap = new THREE.Group().add(model)
    const box = new THREE.Box3().setFromObject(wrap)
    const size = box.getSize(new THREE.Vector3())
    const scale = SHIP.span / Math.max(size.x, size.z)
    const c = box.getCenter(new THREE.Vector3())
    model.position.set(-c.x, -box.min.y, -c.z).multiplyScalar(scale)
    model.scale.setScalar(scale)
    const owned: THREE.Material[] = []
    const livery = liveryUniforms()
    const hull: THREE.MeshPhysicalMaterial[] = []
    const slots: Slot[] = []
    const meshes: THREE.Mesh[] = []
    wrap.updateMatrixWorld(true) // wrap sits at the origin, so world here is body space
    model.traverse((o) => {
      const mesh = o as THREE.Mesh
      if (!mesh.isMesh) return
      const src = mesh.material as THREE.MeshStandardMaterial
      meshes.push(mesh)
      if (SHIP.paint === 'slots') {
        const s = slot(src)
        slots.push(s)
        mesh.material = s.mat
        owned.push(s.mat)
        return
      }
      // physical for the armour liveries' clearcoat; the shader scales clearcoat by uMode, so obsidian renders as before
      const mat = new THREE.MeshPhysicalMaterial({
        map: src.map, normalMap: src.normalMap, roughnessMap: src.roughnessMap, metalnessMap: src.metalnessMap,
        roughness: 1, metalness: 1, clearcoat: 1, clearcoatRoughness: 0.06, ior: 1.55,
        envMapIntensity: 1.0, // strip reflections on the hull plates without turning it to chrome
      })
      applyLivery(mat, mesh.matrixWorld.clone(), livery)
      hull.push(mat)
      mesh.material = mat
      owned.push(mat)
    })
    const marks = markings(meshes, SHIP)
    for (const m of marks) owned.push(m.material as THREE.Material)
    return { model, owned, marks, livery, hull, slots, dims: size.multiplyScalar(scale) }
  }, [scene])
}

// Supersonic plasma plume. A unit open tube (+Y = downstream, radius 1) is scaled to the bell's inner radius and
// reshaped in the vertex shader; fresnel feathers every rim so no edge ever reads as a pipe.
const NOISE = /* glsl */ `
float h3(vec3 p){ return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
float n3(vec3 p){ vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(h3(i), h3(i + vec3(1,0,0)), f.x), mix(h3(i + vec3(0,1,0)), h3(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(h3(i + vec3(0,0,1)), h3(i + vec3(1,0,1)), f.x), mix(h3(i + vec3(0,1,1)), h3(i + vec3(1,1,1)), f.x), f.y), f.z); }
float fbm3(vec3 p){ float v = 0.0, a = 0.5; for (int i = 0; i < 4; i++){ v += a * n3(p); p = p * 2.07 + 1.7; a *= 0.5; } return v; }`
const flameVert = /* glsl */ `
uniform float uTime, uThr, uLen, uCore, uPuff, uStretch; varying float vAlong, vFace, vTheta, vSeed;
#include <clipping_planes_pars_vertex>
${NOISE}
void main(){
  float along = clamp(position.y + 0.5, 0.0, 1.0);
  float th = atan(position.z, position.x);
  vSeed = modelMatrix[3].x * 3.1 + modelMatrix[3].y * 1.7;
  // idle is a 0.2 m shimmer inside the bell; thrust draws it out into a lance
  float len = uLen * (0.08 + max(uThr - 0.12, 0.0) * 1.15) * (0.35 + 0.65 / uStretch);
  float roar = min(max(uThr - 0.4, 0.0), 1.0);
  len *= 1.0 + 0.05 * roar * (sin(uTime * 169.6 + vSeed) + sin(uTime * 257.6 + vSeed * 2.0)); // 27 Hz + 41 Hz combustion flicker
  float turb = fbm3(vec3(cos(th) * 1.5, sin(th) * 1.5, along * 6.0 - uTime * 22.0) + vSeed) - 0.5;
  float r = uCore > 0.5
    ? 0.6 * pow(1.0 - along, 0.9) * (1.0 + turb * 0.12)                                   // razor-tight core
    : (0.95 + 0.3 * sin(along * 2.4)) * pow(1.0 - along, 0.6) * (1.0 + turb * (0.3 + 1.3 * along)); // licking mantle
  r *= 1.0 + uPuff * 2.2 * exp(-along * 5.0);
  vec3 p = vec3(cos(th) * r, along * len * (1.0 + uPuff * 0.4), sin(th) * r);
  vec3 n = normalize(normalMatrix * vec3(cos(th), 0.0, sin(th)));
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  vFace = abs(dot(n, normalize(-mv.xyz)));
  vAlong = along; vTheta = th;
  gl_Position = projectionMatrix * mv;
  vec4 mvPosition = mv;
  #include <clipping_planes_vertex>
}`
// Output runs well past 1: the post chain's ACES curve flattens anything near 1 into milky grey, so the fire is
// pushed into HDR where it saturates to white and bloom gives it real incandescence.
const flameFrag = /* glsl */ `
uniform float uTime, uThr, uCore, uPuff; varying float vAlong, vFace, vTheta, vSeed;
#include <clipping_planes_pars_fragment>
${NOISE}
void main(){
  #include <clipping_planes_fragment>
  float along = clamp(vAlong, 0.0, 1.0);
  float thr = min(uThr, 2.6);
  vec3 col; float k;
  if (uCore > 0.5) {
    float face = pow(clamp(vFace, 0.0, 1.0), 1.6);
    float diamonds = pow(max(0.0, sin(along * 22.0 - uTime * 35.0)), 4.0); // Mach shock nodes
    float throat = exp(-along * 6.0);
    k = pow(1.0 - along, 2.2) * face * (0.35 + throat * 1.2 + diamonds * 0.9 * min(thr, 1.5));
    col = vec3(4.2) * k * (0.25 + thr * 0.55);
  } else {
    float face = pow(clamp(vFace, 0.0, 1.0), 1.3);
    float n = fbm3(vec3(cos(vTheta) * 2.2, sin(vTheta) * 2.2, along * 7.0 - uTime * 24.0) + vSeed);
    float eroded = smoothstep(0.28, 0.85, n + 0.28 * (1.0 - along)); // breaks into tongues toward the tail
    k = eroded * pow(1.0 - along, 1.4) * face;
    float ion = clamp(smoothstep(0.08, 0.6, along) + (1.0 - face) * 0.6, 0.0, 1.0);
    col = vec3(mix(2.4, 1.2, ion) * k * (0.15 + thr * 0.5)); // white core, thinner white fringe
  }
  col *= 1.0 + uPuff * 2.5;
  gl_FragColor = vec4(col, clamp(k, 0.0, 1.0));
}`

// Incandescent glow inside each bell: a hot disc with a brighter lip, breathing at idle, blazing with thrust.
const bellFrag = /* glsl */ `
uniform float uTime, uThr; varying vec2 vUv;
#include <clipping_planes_pars_fragment>
void main(){
  #include <clipping_planes_fragment>
  float r = length(vUv - 0.5) * 2.0;
  float disc = smoothstep(1.0, 0.35, r);
  float lip = smoothstep(0.62, 0.85, r) * smoothstep(1.0, 0.88, r);
  float breath = 0.85 + 0.15 * sin(uTime * 3.1) + 0.06 * sin(uTime * 31.0);
  float k = (disc + lip * 0.8) * breath * (0.9 + min(uThr, 2.6) * 1.4);
  gl_FragColor = vec4(vec3(3.5) * k, clamp(k, 0.0, 1.0));
}`
const bellVert = /* glsl */ `varying vec2 vUv;
#include <clipping_planes_pars_vertex>
void main(){
  vUv = uv; vec4 mvPosition = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * mvPosition;
  #include <clipping_planes_vertex>
}`

// Supersonic needle sparks: 1-2 px slivers shot straight back along the thrust axis, gone within 0.15 s.
const emberVert = /* glsl */ `
uniform float uTime, uThr;
attribute vec3 aAnchor; attribute vec3 aRnd; attribute vec2 aCorner;
varying float vA; varying float vX; varying float vY;
#include <clipping_planes_pars_vertex>
void main(){
  float life = fract(aRnd.x + uTime * (6.7 * (0.8 + aRnd.y * 0.4))); // ~0.15 s lifetime
  float alive = step(aRnd.z, clamp((uThr - 0.6) / 1.4, 0.0, 1.0));
  float reach = 1.5 + uThr * 3.5;
  float len = 0.25 + uThr * 0.5;
  vec3 p = aAnchor + vec3(0.0, 0.0, life * reach + aCorner.y * len * 0.5);
  float w = 0.004 + aRnd.y * 0.004;
  if (aRnd.z > 0.5) p.x += aCorner.x * w; else p.y += aCorner.x * w; // half lie flat, half stand up: visible from any side
  vA = alive * (1.0 - life); vX = aCorner.x; vY = aCorner.y * 0.5 + 0.5;
  vec4 mvPosition = modelViewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mvPosition;
  #include <clipping_planes_vertex>
}`
const emberFrag = /* glsl */ `varying float vA; varying float vX; varying float vY;
#include <clipping_planes_pars_fragment>
void main(){
  #include <clipping_planes_fragment>
  float a = vA * (1.0 - abs(vX)) * smoothstep(1.0, 0.3, vY) * smoothstep(0.0, 0.2, vY); gl_FragColor = vec4(vec3(3.0) * a, a); }`

function Needles({ nozzles }: { nozzles: [number, number, number][] }) {
  const per = 36
  const n = nozzles.length * per
  const [geo, mat] = useMemo(() => {
    const g = new THREE.BufferGeometry()
    const anchor = new Float32Array(n * 12), rnd = new Float32Array(n * 12), corner = new Float32Array(n * 8)
    const idx = new Uint32Array(n * 6)
    for (let i = 0; i < n; i++) {
      const k = Math.floor(i / per), e = nozzles[k]
      const r = [Math.random(), Math.random(), Math.random()]
      const ja = Math.random() * Math.PI * 2, jr = Math.sqrt(Math.random()) * SHIP.bell[k] * 0.7
      for (let v = 0; v < 4; v++) {
        anchor.set([e[0] + Math.cos(ja) * jr, e[1] + Math.sin(ja) * jr, e[2] + 0.05], (i * 4 + v) * 3)
        rnd.set(r, (i * 4 + v) * 3)
        corner.set([v % 2 ? 1 : -1, v < 2 ? -1 : 1], (i * 4 + v) * 2)
      }
      idx.set([i * 4, i * 4 + 1, i * 4 + 2, i * 4 + 1, i * 4 + 3, i * 4 + 2], i * 6)
    }
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 12), 3))
    g.setAttribute('aAnchor', new THREE.BufferAttribute(anchor, 3))
    g.setAttribute('aRnd', new THREE.BufferAttribute(rnd, 3))
    g.setAttribute('aCorner', new THREE.BufferAttribute(corner, 2))
    g.setIndex(new THREE.BufferAttribute(idx, 1))
    const m = new THREE.ShaderMaterial({
      vertexShader: emberVert, fragmentShader: emberFrag, clipping: true, transparent: true, depthWrite: false,
      blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { uTime: { value: 0 }, uThr: { value: 0 } },
    })
    return [g, m] as const
  }, [nozzles, n])
  useFrame((s) => {
    mat.uniforms.uTime.value = s.clock.elapsedTime
    mat.uniforms.uThr.value = rig.throttle
  })
  useLayoutEffect(() => () => { geo.dispose(); mat.dispose() }, [geo, mat])
  return <mesh geometry={geo} material={mat} frustumCulled={false} />
}

// Plasma wake: a soft strip streaming back from a nozzle, bent by the turn rate so it trails the curve.
const wakeVert = /* glsl */ `
uniform float uTurn, uLen, uVert; varying float vAlong; varying float vX;
void main(){
  float along = clamp(position.y + 0.5, 0.0, 1.0);
  float z = along * uLen;
  float w = position.x * (0.025 + along * 0.11); // thin wisps, never chunky
  vec3 p = mix(vec3(w, 0.0, z), vec3(0.0, w, z), uVert); // two crossed strips read as a volume from any side
  p.x -= uTurn * z * z * 0.9; // a left turn leaves the wake curving off to the left behind
  vAlong = along; vX = position.x * 2.0;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
}`
const wakeFrag = /* glsl */ `
uniform float uGain; varying float vAlong; varying float vX;
void main(){
  float a = pow(1.0 - clamp(vAlong, 0.0, 1.0), 1.6) * pow(1.0 - min(abs(vX), 1.0), 2.0) * smoothstep(0.0, 0.06, vAlong);
  a = clamp(a * uGain, 0.0, 1.0);
  gl_FragColor = vec4(vec3(0.95) * a * 1.6, a);
}`
const STRIP = new THREE.PlaneGeometry(1, 1, 1, 48)

function Wakes() {
  const mats = useMemo(() => [0, 1].map((v) => new THREE.ShaderMaterial({
    vertexShader: wakeVert, fragmentShader: wakeFrag, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide, fog: false, uniforms: { uTurn: { value: 0 }, uLen: { value: 10 }, uVert: { value: v }, uGain: { value: 0 } },
  })), [])
  useLayoutEffect(() => () => mats.forEach((m) => m.dispose()), [mats])
  useFrame(() => {
    for (const m of mats) {
      m.uniforms.uTurn.value = rig.turn
      m.uniforms.uLen.value = 4 + rig.speed * 9 // draws out in the surge, never past the lens
      m.uniforms.uGain.value = rig.warp * Math.max(0, rig.throttle - 0.3) * (0.3 + rig.speed * 0.5)
    }
  })
  return <>{SHIP.wakes.map((p, i) => mats.map((m, j) => <mesh key={`${i}-${j}`} position={p} geometry={STRIP} material={m} frustumCulled={false} />))}</>
}

const flameMat = (core: boolean, len: number) => new THREE.ShaderMaterial({
  vertexShader: flameVert, fragmentShader: flameFrag, clipping: true, transparent: true, depthWrite: false, fog: false,
  blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
  uniforms: { uTime: { value: 0 }, uThr: { value: 0.12 }, uLen: { value: len }, uCore: { value: core ? 1 : 0 }, uPuff: { value: 0 }, uStretch: { value: 1 } },
})
const NAV_DOT = new THREE.SphereGeometry(0.028, 10, 8)
const V = new THREE.Vector3()
const navMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(3, 3, 3), toneMapped: false })
const TUBE = new THREE.CylinderGeometry(1, 1, 1, 28, 48, true)
const DISC = new THREE.CircleGeometry(1, 40)

// desert: the same ship outside the lab. The caller's group places it, so it hovers at 0 and leaves out the hangar's
// showcase spotlights and deck glow. noise: the era's noise texture, for the belly jets.
function Starship({ desert = false, noise }: { desert?: boolean; noise?: THREE.Texture }) {
  const ship = useShip()
  const g = useRef<THREE.Group>(null)
  const body = useRef<THREE.Group>(null)
  const rear = useRef<THREE.PointLight>(null)
  const under = useRef<THREE.PointLight>(null)
  const pool = useRef<THREE.Mesh>(null)
  const tint = useRef<THREE.PointLight>(null)
  const tintTo = useMemo(() => new THREE.Color(), [])
  const key = useRef<THREE.SpotLight>(null)
  const rim = useRef<THREE.SpotLight>(null)
  const [keyAim, rimAim] = useMemo(() => [new THREE.Object3D(), new THREE.Object3D()], [])
  const flames = useMemo(() => [flameMat(true, 2.2), flameMat(false, 3.1)], []) // mantle 1.4x the core
  const bell = useMemo(() => new THREE.ShaderMaterial({
    vertexShader: bellVert, fragmentShader: bellFrag, clipping: true, transparent: true, depthWrite: false, fog: false,
    blending: THREE.AdditiveBlending, uniforms: { uTime: { value: 0 }, uThr: { value: 0.12 } },
  }), [])
  useLayoutEffect(() => { if (desert) ship.model.traverse((o) => { o.castShadow = o.receiveShadow = true }) }, [ship, desert])
  useLayoutEffect(() => () => { ship.owned.forEach((m) => m.dispose()); flames.forEach((m) => m.dispose()); bell.dispose() }, [ship, flames, bell])
  const paint = useRef(new Set<THREE.Material>()) // everything the portal can cut
  const frame = useRef(0)
  useLayoutEffect(() => {
    paint.current.clear()
    g.current!.traverse((o) => { const m = (o as THREE.Mesh).material as THREE.Material | undefined; if (m) paint.current.add(m) })
    return () => { portalClip.on = portalClip.gone = false; clipShip([navMat]) } // the lab's ship and the desert's share the light dots
  }, [ship])
  useFrame((s, dt) => {
    const t = s.clock.elapsedTime
    const o = g.current!
    if (!desert) { // the lab's portal cuts at its horizon; the first frames compile both versions of each material
      const warming = frame.current++ < 4
      portalClip.on = warming || (rig.warp < 0.5 && rig.shipZ < -10)
      portalClip.plane.normal.set(0, 0, 1)
      portalClip.plane.constant = warming ? 1e4 : 31.5
    }
    body.current!.visible = !portalClip.gone // not the whole ship: hiding its lights would recompile every lit material
    clipShip(paint.current)
    const idle = 1 - Math.min(1, rig.lift) // micro-hover settles as the ship climbs
    const alive = 1 - rig.settle
    const inertia = (Math.sin(t * 1.3) * 0.05 + Math.sin(t * 3.1) * 0.015 * rig.lift) * alive
    const w = rig.warp // in the wormhole: piloted drift through the currents, banking into the curve
    o.position.set(rig.shipX + w * (Math.sin(t * 0.53) * 0.3 + Math.sin(t * 1.21) * 0.08), (desert ? 0 : HOVER) + rig.lift + inertia * (0.4 + idle) + w * Math.sin(t * 0.71 + 1) * 0.18, rig.shipZ)
    o.rotation.set(
      rig.pitch + Math.sin(t * 0.9) * 0.012 * alive + w * Math.sin(t * 0.45) * 0.03,
      rig.yaw + w * rig.roll * -0.12, // nose tucks slightly into the turn
      rig.bank + Math.sin(t * 0.7) * 0.015 * alive + w * (rig.roll + Math.sin(t * 1.6) * 0.04),
      'YXZ',
    )
    body.current!.scale.set(rig.pinch, rig.pinch, rig.stretch)
    // high-G vibration: summed fast sines on the hull only, so flames and camera stay steady
    const j = rig.jitter * 0.014
    body.current!.position.set((Math.sin(t * 91) + Math.sin(t * 67.3)) * j, (Math.sin(t * 83.7) + Math.sin(t * 59.1)) * j, -(rig.stretch - 1) * ship.dims.z * 0.5) // tail stays put; the ship elongates forward
    const breath = 0.85 + 0.15 * Math.sin(t * 2.4)
    for (const m of flames) {
      m.uniforms.uTime.value = t
      m.uniforms.uThr.value = rig.throttle
      m.uniforms.uPuff.value = rig.puff
      m.uniforms.uStretch.value = rig.stretch
    }
    bell.uniforms.uTime.value = t
    bell.uniforms.uThr.value = rig.throttle
    // livery: lerp toward the picked preset (~300 ms); going to obsidian keeps the colours while the armour fades out
    const lv = LIVERIES[useApp.getState().livery]
    const u = ship.livery
    const k = 1 - Math.exp(-12 * Math.min(dt, 0.1))
    const armoured = lv !== LIVERIES.black
    u.uMode.value += ((armoured ? 1 : 0) - u.uMode.value) * k
    if (armoured) {
      u.uArmour.value.lerp(V.set(...lv.armour), u.uMode.value < 0.02 ? 1 : k)
      u.uGlow.value.lerp(V.set(...lv.glow), u.uMode.value < 0.02 ? 1 : k)
      u.uHot.value.lerp(V.set(...lv.hot), u.uMode.value < 0.02 ? 1 : k)
      u.uCanopy.value.lerp(V.set(...lv.canopy), u.uMode.value < 0.02 ? 1 : k)
      tint.current!.color.lerp(tintTo.set(lv.light), u.uMode.value < 0.02 ? 1 : k)
    }
    u.uTime.value = t
    u.uThr.value = rig.throttle
    for (const m of ship.hull) {
      m.envMapIntensity = 1 + 1.8 * u.uMode.value
      m.normalScale.setScalar(1 + 0.2 * u.uMode.value)
    }
    tintSlots(ship.slots, u, s.scene.environment)
    tint.current!.intensity = 3.2 * u.uMode.value
    const show = (1 - rig.warp) * SHIP.wash // showcase lights belong to the hangar; the tunnel has its own hull lights
    if (key.current && rim.current) { key.current.intensity = 70 * show; rim.current.intensity = 45 * show }
    navMat.color.setScalar(3 + 1.5 * Math.max(0, Math.sin(t * 2.2)) ** 8) // slow anti-collision pulse
    const thr = rig.throttle + rig.puff * 1.5
    const flicker = 0.85 + 0.15 * Math.sin(t * 194.8) * Math.sin(t * 106.8) // 31 Hz x 17 Hz thrust flicker on the pad
    rear.current!.intensity = (4 + thr * 45 * breath * flicker) * alive * SHIP.wash
    under.current!.intensity = (2 + thr * 24 * breath * flicker) * alive + (desert ? 0 : rig.vtol * 16 * flicker) // white-silver wash on the deck at lift-off
    if (!pool.current) return
    pool.current.visible = rig.warp < 0.5
    pool.current.position.set(0, 0.36 - (HOVER + rig.lift), 0)
    ;(pool.current.material as THREE.MeshBasicMaterial).opacity = Math.min(1, 0.25 + rig.throttle * 0.45) / (1 + rig.lift * 0.6)
  })
  const { dims } = ship
  return (
    <>
    {!desert && <PadLight />}
    <group ref={g}>
      <group ref={body}>
        <VtolJets noise={noise} />
        <primitive object={ship.model} />
        {ship.marks.map((m, i) => <primitive key={i} object={m} />)}
        {/* aerospace position lights: wingtips and dorsal, tiny optical points */}
        {SHIP.nav.map((p, i) => <mesh key={i} position={p} geometry={NAV_DOT} material={navMat} />)}
        {SHIP.nozzles.map((p, i) => (
          <group key={i} position={p}>
            {/* glow disc on the bell face; plumes rooted SHIP.recess inside it, unit tube +Y turned onto +Z and scaled to the bell */}
            <mesh position-z={SHIP.disc.z} scale={SHIP.bell[i] * SHIP.disc.scale} geometry={DISC} material={bell} />
            {flames.map((m, j) => (
              <mesh key={j} position-z={-SHIP.recess} rotation-x={Math.PI / 2} scale={[SHIP.bell[i], 1, SHIP.bell[i]]} geometry={TUBE} material={m} frustumCulled={false} />
            ))}
          </group>
        ))}
      </group>
      <Needles nozzles={SHIP.nozzles} />
      <Wakes />
      {/* ship showcase rig: cool key raking the foreground wing from above-front, silver rim along the upper ridge */}
      {!desert && <>
      <spotLight ref={key} position={[6, 7, 6]} angle={0.42} penumbra={0.8} distance={22} decay={2} color="#eef3ff" target={keyAim} />
      <spotLight ref={rim} position={[-5, 5.5, -4]} angle={0.5} penumbra={0.9} distance={20} decay={2} color="#d6deea" target={rimAim} />
      <primitive object={keyAim} position={[1.6, 0.5, 1.2]} />
      <primitive object={rimAim} position={[0.6, 1.4, 0.4]} />
      </>}
      <pointLight ref={rear} position={[0, dims.y * 0.5, dims.z / 2 + 0.6]} color="#ffffff" distance={12} decay={2} />
      <pointLight ref={under} position={[0, -0.2, 0]} color="#ffffff" distance={6} decay={2} />
      {/* livery under-glow: its colour follows the armour livery, 0 on obsidian */}
      <pointLight ref={tint} position={[0, 0.35, 0]} intensity={0} distance={6.5} decay={2} />
      {/* hover-light pool on the deck under the chassis */}
      {!desert && <mesh ref={pool} rotation-x={-Math.PI / 2}>
        <circleGeometry args={[dims.x * 0.42, 48]} />
        <meshBasicMaterial color="#ffffff" transparent depthWrite={false} blending={THREE.AdditiveBlending} alphaMap={poolTex} fog={false} />
      </mesh>}
    </group>
    </>
  )
}

const poolTex = (() => {
  const cv = document.createElement('canvas')
  cv.width = cv.height = 128
  const c = cv.getContext('2d')!
  const gr = c.createRadialGradient(64, 64, 0, 64, 64, 64)
  gr.addColorStop(0, '#555')
  gr.addColorStop(1, '#000')
  c.fillStyle = gr
  c.fillRect(0, 0, 128, 128)
  return new THREE.CanvasTexture(cv)
})()

export default function Ship({ desert, noise }: { desert?: boolean; noise?: THREE.Texture }) {
  return (
    <ModelBoundary name={SHIP.url}>
      <Starship desert={desert} noise={noise} />
    </ModelBoundary>
  )
}

useGLTF.preload(SHIP.url)
