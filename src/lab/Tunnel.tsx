import { useFrame } from '@react-three/fiber'
import { useLayoutEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { HOVER, rig } from './rig'

// Post-breach space. Everything here is ship-relative: the ship holds still and the cosmos streams past.
// rig.speed is the warp amount (uWarp): 0.15 cruising at breach, 1 at peak acceleration.
const LEN = 260
const R = 32
const PORTAL_R = 8 // exit aperture radius in world units

// Periodic value noise: x wraps every `per` cells, so the angle around the tube has no seam.
const NOISE = /* glsl */ `
float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float pnoise(vec2 p, float per){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  float x0 = mod(i.x, per), x1 = mod(i.x + 1.0, per);
  return mix(mix(hash(vec2(x0, i.y)), hash(vec2(x1, i.y)), f.x), mix(hash(vec2(x0, i.y + 1.0)), hash(vec2(x1, i.y + 1.0)), f.x), f.y); }`

// A. Wide corridor wall. Only a very subtle bend, and only far ahead, so nothing ever pinches near the lens.
const wallVert = /* glsl */ `
uniform float uTime; varying vec2 vUv; varying float vZ;
void main(){
  vUv = uv; vZ = position.y - ${LEN / 2 - 20}.0;
  float d = max(-vZ, 0.0) / ${LEN}.0;
  vec3 p = position;
  p.x += sin(uTime * 0.11) * d * d * 9.0;
  p.z -= sin(uTime * 0.07 + 1.0) * d * d * 5.0; // local -z is world +y after the tube's rotation
  gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
}`
// Pitch-black void sliced by razor-thin light: every layer is raised to a high power and hard-thresholded,
// so the space between currents stays true black instead of grey.
const wallFrag = /* glsl */ `
uniform float uTravel, uWarp, uTime; varying vec2 vUv; varying float vZ;
${NOISE}
void main(){
  float z = vZ + uTravel;
  float stretch = 1.0 / (1.0 + uWarp * 4.0); // currents draw out along the flight axis at speed
  // 1 · fast hairline streaks: thin longitudinal columns, each a sparse travelling dash
  float cols = 1100.0; // ~0.18 units per column at this radius: hairlines
  float col = floor(vUv.x * cols); float h = hash(vec2(col, 3.1));
  float lat = 1.0 - smoothstep(0.0, 0.22, abs(fract(vUv.x * cols) - 0.5));
  float s = fract(z * 0.012 * stretch * (0.6 + h) + h * 17.0 + uTime * 0.05 * h);
  float dash = pow(smoothstep(0.55 + 0.3 * (1.0 - uWarp), 0.98, s), 6.0) * step(0.82, h); // short at cruise, long at peak
  // 2 · swirling stardust filaments: noise twisted with depth, then hard-thresholded
  vec2 q = vec2(vUv.x * 48.0 + z * 0.01, z * 0.045 * stretch + uTime * 0.2);
  float fil = pow(smoothstep(0.55, 0.98, pnoise(q, 48.0) * 0.6 + pnoise(q * 2.0 + 3.7, 96.0) * 0.4), 5.0);
  // 3 · faint distant caustic sheen
  float sheen = pow(smoothstep(0.55, 0.98, pnoise(vec2(vUv.x * 10.0, z * 0.015 + uTime * 0.05), 10.0)), 7.0) * 0.35;
  // ultra-fine gravitational ripple rings receding down the corridor
  float ripple = pow(0.5 + 0.5 * sin(z * 0.09), 400.0) * 0.03;
  float k = dash * 1.4 + fil * 1.1 + sheen + ripple;
  k *= smoothstep(${-(LEN - 30)}.0, -110.0, vZ) * smoothstep(18.0, 2.0, vZ); // both ends fade: no seams
  k *= 0.7 + uWarp * 1.6; // HDR at peak so bloom halates the currents, never the black between them
  gl_FragColor = vec4(vec3(0.92, 0.95, 1.0) * k, 1.0);
}`

// B. Needle-sharp hyperspace streaks around a clear flight corridor (radius 6..34).
const streakVert = /* glsl */ `
uniform float uTravel, uWarp; attribute vec4 aSeed; varying float vA; varying float vY;
void main(){
  float a = aSeed.x * 6.2831; float r = mix(6.0, 34.0, sqrt(aSeed.y));
  float z = 20.0 - mod(aSeed.z * ${LEN}.0 + uTravel * (0.8 + aSeed.w * 0.4), ${LEN}.0);
  float len = 0.06 + aSeed.w * 0.12 + uWarp * uWarp * uWarp * (6.0 + aSeed.w * 16.0);
  vec2 rad = vec2(cos(a), sin(a)); vec2 tan = vec2(-rad.y, rad.x);
  vec3 p = vec3(rad * r + tan * position.x * (0.007 + aSeed.w * 0.012), z + position.y * len);
  vY = position.y + 0.5;
  vA = mix(0.35, 1.0, aSeed.w) * smoothstep(${-(LEN - 20)}.0, -150.0, z) * smoothstep(4.0, -6.0, z); // gone before it passes the lens as a blur
  gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
}`
const streakFrag = /* glsl */ `
uniform float uWarp; varying float vA; varying float vY;
void main(){
  float taper = smoothstep(0.0, 0.6, vY) * smoothstep(1.0, 0.85, vY); // bright head, thin fading tail
  float a = vA * taper;
  gl_FragColor = vec4(vec3(0.94, 0.96, 1.0) * a * (0.8 + uWarp * 2.2), a);
}`

// C. Distant star dome: sub-pixel pinpoints far beyond the corridor.
const domeVert = /* glsl */ `
uniform float uPx; attribute vec2 aSeed; varying float vB;
void main(){
  vB = 0.25 + 0.75 * aSeed.x * aSeed.x;
  gl_PointSize = (0.7 + aSeed.y * aSeed.y * 1.3) * uPx;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`
const domeFrag = /* glsl */ `varying float vB;
void main(){ vec2 c = gl_PointCoord - 0.5; float a = vB * smoothstep(0.25, 0.02, dot(c, c)); gl_FragColor = vec4(vec3(a), a); }`

// Exit portal: smooth radiant core, one thin Einstein ring with a liquid shimmer, soft optical falloff.
// p is in portal radii (r = 1 at the rim). No rays, no spikes, nothing dark in the middle.
const exitFrag = /* glsl */ `
uniform float uTime, uExit; varying vec2 vUv;
void main(){
  vec2 p = (vUv - 0.5) * 2.0 * 2.4; float r = length(p); float a = atan(p.y, p.x);
  float disc = smoothstep(1.0, 0.93, r);
  float glow = exp(-max(r - 0.9, 0.0) * 3.8);
  float ring = smoothstep(0.018, 0.0, abs(r - 1.07 - 0.006 * sin(a * 4.0 + uTime * 2.0) - 0.004 * sin(a * 9.0 - uTime * 3.1)));
  float k = disc * 3.5 + glow * 1.6 + ring * 2.2;
  k *= smoothstep(2.4, 1.9, r);
  gl_FragColor = vec4(vec3(1.0) * k * (0.55 + uExit * 1.6), clamp(k, 0.0, 1.0));
}`
const passVert = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }'

const STREAKS = 2600
const DOME = 3000

function instanced(count: number) {
  const plane = new THREE.PlaneGeometry(1, 1)
  const q = new THREE.InstancedBufferGeometry()
  q.index = plane.index
  q.setAttribute('position', plane.getAttribute('position'))
  q.instanceCount = count
  q.setAttribute('aSeed', new THREE.InstancedBufferAttribute(new Float32Array(count * 4).map(() => Math.random()), 4))
  return q
}

function dome() {
  const pos = new Float32Array(DOME * 3)
  const v = new THREE.Vector3()
  for (let i = 0; i < DOME; i++) {
    v.randomDirection().multiplyScalar(180)
    pos.set([v.x, v.y, v.z], i * 3)
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3))
  g.setAttribute('aSeed', new THREE.BufferAttribute(new Float32Array(DOME * 2).map(() => Math.random()), 2))
  return g
}

export default function Tunnel() {
  const g = useRef<THREE.Group>(null)
  const exit = useRef<THREE.Mesh>(null)
  const ring = useRef<THREE.Mesh>(null)
  const exitLight = useRef<THREE.PointLight>(null)
  const sweeps = useRef<(THREE.PointLight | null)[]>([])
  const travel = useRef(0)
  const mats = useMemo(() => {
    const u = { uTravel: { value: 0 }, uWarp: { value: 0 }, uTime: { value: 0 } }
    const add = { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }
    return {
      u,
      wall: new THREE.ShaderMaterial({ uniforms: u, vertexShader: wallVert, fragmentShader: wallFrag, side: THREE.BackSide, ...add }),
      streak: new THREE.ShaderMaterial({ uniforms: u, vertexShader: streakVert, fragmentShader: streakFrag, side: THREE.DoubleSide, ...add }),
      streakGeo: instanced(STREAKS),
      dome: new THREE.ShaderMaterial({ uniforms: { uPx: { value: 1 } }, vertexShader: domeVert, fragmentShader: domeFrag, ...add }),
      domeGeo: dome(),
      exitM: new THREE.ShaderMaterial({ uniforms: { uTime: u.uTime, uExit: { value: 0 } }, vertexShader: passVert, fragmentShader: exitFrag, ...add }),
      ringM: new THREE.MeshBasicMaterial({ color: '#ffffff', side: THREE.DoubleSide, fog: false, ...add }),
    }
  }, [])
  useLayoutEffect(() => () => { Object.values(mats).forEach((m) => 'dispose' in m && m.dispose()) }, [mats])

  // Pre-warm: draw everything for real, invisibly, for a few frames at load so the breach never stalls on
  // first-use shader compiles. colorWrite is not part of the program key, so these are the exact programs.
  const warm = useRef(0)
  const warmMats = [mats.wall, mats.streak, mats.dome, mats.exitM, mats.ringM]

  useFrame((s, dt) => {
    if (warm.current < 3) {
      warm.current++
      const done = warm.current === 3
      warmMats.forEach((m) => { m.colorWrite = done })
      g.current!.visible = exit.current!.visible = ring.current!.visible = !done
      return
    }
    // strictly hidden until the breach frame, so nothing of the cosmos ever shows inside the hangar
    const on = rig.warp > 0.5
    g.current!.visible = on
    if (!on) {
      travel.current = 0
      rig.roll = rig.turn = 0
      exitLight.current!.intensity = 0
      sweeps.current.forEach((p) => { if (p) p.intensity = 0 })
      return
    }
    const t = s.clock.elapsedTime
    const w = rig.speed
    // world units per second: a glide at breach, a torrent at peak
    travel.current += Math.min(dt, 0.05) * (30 + w * w * 420)
    mats.u.uTravel.value = travel.current
    mats.u.uWarp.value = w
    mats.u.uTime.value = t
    mats.dome.uniforms.uPx.value = s.gl.getPixelRatio()
    const sy = HOVER + rig.lift
    g.current!.position.set(0, sy + 0.4, 0)

    // gentle piloted banking, about ±8°, calmer as the ship locks onto the portal at speed
    rig.roll = 0.14 * Math.sin(t * 0.55) * (1 - w * 0.6)
    rig.turn = 0.05 * Math.cos(t * 0.55) * (1 - w * 0.6)

    // the portal waits at the vanishing point from the first frame, then rushes in
    const e = rig.exit
    const z = THREE.MathUtils.lerp(-180, -4, e)
    exit.current!.position.set(0, 5.5, z) // just above the hull's sight line
    exit.current!.visible = true
    exit.current!.scale.setScalar(PORTAL_R * 2 * 2.4)
    mats.exitM.uniforms.uExit.value = e
    exitLight.current!.position.set(0, sy + 5.9, z)
    exitLight.current!.intensity = 60 + e * e * 9000 // floods nose, canopy and leading edges as it closes
    ring.current!.position.set(0, 5.5, z + 0.2)
    ring.current!.visible = rig.ring > 0.001 && rig.ring < 0.999
    ring.current!.scale.setScalar(PORTAL_R * (1.07 + rig.ring * 0.9))
    mats.ringM.color.setScalar((1 - rig.ring) * 3)

    // three ice-white rim lights graze the hull from ahead to behind
    const rate = 0.3 + w * 2.4
    sweeps.current.forEach((p, i) => {
      if (!p) return
      const ph = (t * rate + i / 3) % 1
      const a = i * 2.1 + t * 0.4
      p.position.set(Math.cos(a) * 5, sy + 1 + Math.sin(a) * 3, -32 + ph * 46)
      p.intensity = 140 * Math.sin(ph * Math.PI) * (1 - e)
    })
  })
  return (
    <>
      {/* lights stay outside the hidden group: a light that changes visibility changes the light count and recompiles every lit material */}
      <pointLight ref={exitLight} color="#ffffff" distance={0} decay={2} intensity={0} />
      {[0, 1, 2].map((i) => (
        <pointLight key={i} ref={(p) => { sweeps.current[i] = p }} color="#eef3ff" distance={16} decay={2} intensity={0} />
      ))}
      <group ref={g} visible={false}>
        <points geometry={mats.domeGeo} material={mats.dome} frustumCulled={false} />
        <mesh rotation-x={Math.PI / 2} position-z={20 - LEN / 2} material={mats.wall} frustumCulled={false}>
          <cylinderGeometry args={[R, R, LEN, 96, 64, true]} />
        </mesh>
        <mesh geometry={mats.streakGeo} material={mats.streak} frustumCulled={false} />
        <mesh ref={exit} material={mats.exitM}>
          <planeGeometry args={[1, 1]} />
        </mesh>
        <mesh ref={ring} material={mats.ringM}>
          <ringGeometry args={[0.995, 1, 160]} />
        </mesh>
      </group>
    </>
  )
}
