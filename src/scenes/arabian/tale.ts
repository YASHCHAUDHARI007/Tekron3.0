import * as THREE from 'three'
import { noiseTex, time } from './atmosphere'
import { getTerrainHeight, LANDING } from './terrain'

// Mutable state of the story, written by the Director each frame and read by everything it moves. Never React state.
export const tale = {
  t: 0, // seconds into the current stage
  warm: true, // the first frames draw everything once, so nothing compiles mid-story
  portal: 0, // sky portal: 0 closed .. 1 open
  wash: -1, // seconds since the belly jets reached the sand; negative = no wash
  blast: { peak: 1, cut: 1 }, // when that wash is at full strength and when it stops, on the same clock
  heat: 0, // lamp warmth from rubbing, 0..1
  wisp: 0, // smoke curling from the spout
  vortex: 0, // the genie's smoke column
  form: 0, // genie out of the lamp, 0..1: cools the magic light
  unroll: 0, // carpet unrolled, 0..1
  spin: 0, // rub direction, tilts the lamp
  glow: 0, // magic light intensity
}
export const veil: { el: HTMLElement | null } = { el: null } // full-screen gold flash used when the genie teleports the carpet

export const FLOOR = getTerrainHeight(0, 0)
export const EYE = new THREE.Vector3(0, FLOOR + 1.7, 0)
export const LAMP_REST = new THREE.Vector3(0.04, getTerrainHeight(0, -2.5) + 0.15, -2.5)
export const PORTAL = new THREE.Vector3(-52, 53, -116) // low and to the left, so the ship can glide in rather than dive
export const sky = { at: PORTAL.clone(), faces: new THREE.Vector3(-9, 1, 22) } // the sky portal: overhead to arrive, off the ship's nose to leave
// The parked ship lies on the sand: the plane through the terrain under its hull gives its height and its lean.
const R = 3, under = [[R, 0], [-R, 0], [0, R], [0, -R]].map(([x, z]) => getTerrainHeight(LANDING.x + x, LANDING.z + z))
export const PARKED = new THREE.Vector3(LANDING.x, (under[0] + under[1] + under[2] + under[3]) / 4 - 0.06, LANDING.z)
export const HEADING = new THREE.Vector3(-0.0369, 0, 0.9993) // parked nose; the way home flies out along it
export const TILT = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3((under[1] - under[0]) / (2 * R), 1, (under[3] - under[2]) / (2 * R)).normalize())
export const REST = TILT.clone().multiply(new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().lookAt(new THREE.Vector3(), HEADING, new THREE.Vector3(0, 1, 0))))
export const SHIP_SCALE = 1.75

export const ship = new THREE.Object3D()
export const lamp = new THREE.Object3D()
export const genie = new THREE.Vector3() // foot of his smoke column, then the head of his trail; he himself is a sprite in the DOM
export const carpet = new THREE.Object3D()
export const magic = new THREE.Vector3() // where the magic light sits
export const spout = new THREE.Vector3() // world position of the lamp's spout tip

export const step = (a: number, b: number, x: number) => { const k = Math.min(1, Math.max(0, (x - a) / (b - a))); return k * k * (3 - 2 * k) }
export const damp = (rate: number, dt: number) => 1 - Math.exp(-rate * dt)

// The cloth's travelling wave, shared by the vertex shader and the tassels. Metres, in carpet space.
export const ripple = { amp: 1, speed: 1, phase: 0 }
export const cloth = (x: number, z: number) => {
  const edge = 0.35 + 0.65 * Math.min(1, Math.abs(x) / 1.1), front = 0.55 + 0.45 * Math.max(0, -z / 1.7)
  return ripple.amp * edge * front * (Math.sin(z * 2.6 + ripple.phase) * 0.055 + Math.sin(z * 5.1 + x * 1.9 + ripple.phase * 1.7) * 0.018) - Math.pow(Math.abs(x) / 1.1, 4) * 0.05
}

// ---- sparks: one pool of short-lived particles for sand grains, gold dust, stardust and the genie's trail ----
const MAX = 900
const pos = new Float32Array(MAX * 3), vel = new Float32Array(MAX * 4), info = new Float32Array(MAX * 4), col = new Float32Array(MAX * 4)
const geo = new THREE.BufferGeometry()
const attrs = ([['position', pos, 3], ['aVel', vel, 4], ['aInfo', info, 4], ['aCol', col, 4]] as const).map(([n, a, s]) => { const b = new THREE.BufferAttribute(a, s); b.setUsage(THREE.DynamicDrawUsage); geo.setAttribute(n, b); return b })
let next = 0
export type Spark = { life: number; size: number; color: readonly [number, number, number]; glow: number; gravity?: number } // glow 1 = light, 0 = matter
export function emit(p: THREE.Vector3, vx: number, vy: number, vz: number, s: Spark) {
  const i = next; next = (next + 1) % MAX
  pos.set([p.x, p.y, p.z], i * 3); vel.set([vx, vy, vz, s.gravity ?? 0], i * 4)
  info.set([time.value, s.life, s.size, Math.random()], i * 4); col.set([...s.color, s.glow], i * 4)
  for (const a of attrs) a.needsUpdate = true
}
export function clearSparks() { info.fill(0); attrs[2].needsUpdate = true }
export function makeSparks() {
  const m = new THREE.Points(geo, new THREE.ShaderMaterial({
    uniforms: { uTime: time, uNoise: { value: noiseTex } }, transparent: true, depthWrite: false,
    blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    vertexShader: /* glsl */ `
attribute vec4 aVel, aInfo, aCol; uniform float uTime; varying vec4 vC; varying float vA;
void main(){
  float age = uTime - aInfo.x, l = aInfo.y > 0.0 ? age / aInfo.y : 2.0;
  vC = aCol; vA = 0.0;
  if (l >= 1.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); gl_PointSize = 0.0; return; }
  float drag = (1.0 - exp(-age * 1.6)) / 1.6;
  vec3 p = position + aVel.xyz * mix(drag, age, step(0.5, -aVel.w)) + vec3(0.0, 0.5 * aVel.w * age * age, 0.0);
  if (aCol.a > 0.5) p += vec3(sin(age * 5.0 + aInfo.w * 40.0), sin(age * 3.7 + aInfo.w * 90.0), cos(age * 4.3 + aInfo.w * 60.0)) * 0.05 * l;
  vec4 mv = viewMatrix * vec4(p, 1.0);
  float tw = aCol.a > 0.5 ? 0.55 + 0.45 * sin(uTime * 17.0 + aInfo.w * 80.0) : 1.0;
  vA = smoothstep(0.0, 0.08, l) * (1.0 - l) * tw;
  gl_PointSize = clamp(aInfo.z * 1000.0 / -mv.z * (1.0 - 0.4 * l), 1.0, 42.0);
  gl_Position = projectionMatrix * mv;
}`,
    fragmentShader: /* glsl */ `
varying vec4 vC; varying float vA;
void main(){
  float r = length(gl_PointCoord - 0.5) * 2.0;
  float a = (vC.a > 0.5 ? pow(max(1.0 - r, 0.0), 2.2) : smoothstep(1.0, 0.3, r)) * vA;
  gl_FragColor = vec4(vC.rgb * a, a * (1.0 - vC.a * 0.9));
}`,
  }))
  m.frustumCulled = false
  m.renderOrder = 8
  return m
}

// A mesh's geometry in metres, in its root's space: the compressed files store 16-bit positions under a scaled node,
// which vertex shaders cannot displace sensibly.
export function metric(mesh: THREE.Mesh, root: THREE.Object3D) {
  root.updateMatrixWorld(true)
  const m = root.matrixWorld.clone().invert().multiply(mesh.matrixWorld), n = new THREE.Matrix3().getNormalMatrix(m)
  const g = mesh.geometry.clone(), v = new THREE.Vector3()
  for (const name of ['position', 'normal'] as const) {
    const src = mesh.geometry.getAttribute(name), out = new Float32Array(src.count * 3)
    for (let i = 0; i < src.count; i++) {
      v.fromBufferAttribute(src, i)
      if (name === 'position') v.applyMatrix4(m); else v.applyMatrix3(n).normalize()
      v.toArray(out, i * 3)
    }
    g.setAttribute(name, new THREE.BufferAttribute(out, 3))
  }
  g.deleteAttribute('tangent') // three derives the frame from the UVs instead
  g.computeBoundingBox(); g.computeBoundingSphere()
  return g
}
