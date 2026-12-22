import { useFrame } from '@react-three/fiber'
import { useLayoutEffect, useMemo } from 'react'
import * as THREE from 'three'
import { rig } from '../../lab/rig'
import Ship from '../../lab/Ship'
import { noiseTex, time } from './atmosphere'
import { MAP_GLSL, terrainMap } from './sand'
import { HEADING, PARKED, SHIP_SCALE, ship, sky, tale } from './tale'
import { axis, CENTER, getTerrainHeight } from './terrain'

// The tear in the sky the starship falls out of: spiral arms of white gold around a blinding throat.
function SkyPortal() {
  const mesh = useMemo(() => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({
      uniforms: { uTime: time, uNoise: { value: noiseTex }, uOpen: { value: 0 } },
      transparent: true, depthWrite: false, fog: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv * 2.0 - 1.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: /* glsl */ `
uniform float uTime, uOpen; uniform sampler2D uNoise; varying vec2 vUv;
void main(){
  float r = length(vUv), a = atan(vUv.y, vUv.x);
  if (r > 1.0 || uOpen < 0.004) discard;
  float R = 0.46 * uOpen;                       // throat radius
  float q = (r - R) / (1.0 - R + 1e-3);         // 0 at the rim, 1 at the outer edge
  float tw = a / 6.28318 + 0.85 * log(r + 0.06) - uTime * 0.11;
  // sampled on a circle so the spiral has no seam
  vec2 c1 = vec2(cos(tw * 6.28318), sin(tw * 6.28318));
  float n = texture2D(uNoise, c1 * 0.16 + r * 0.55 - uTime * 0.05).r;
  float n2 = texture2D(uNoise, c1 * 0.37 - r * 1.1 + uTime * 0.03).g;
  float arms = 0.5 + 0.5 * sin(tw * 6.28318 * 3.0 + n * 7.0);
  float cloud = smoothstep(0.35, 0.95, n * 0.55 + n2 * 0.45 + arms * 0.28 - q * 0.42) * smoothstep(1.0, 0.55, r) * smoothstep(-0.05, 0.1, q);
  float rim = exp(-abs(r - R) * mix(60.0, 26.0, uOpen)) * (0.6 + 0.8 * n2);
  float throat = smoothstep(R, R * 0.55, r);
  float halo = exp(-max(r - R, 0.0) * 5.5) * 0.34 * smoothstep(1.0, 0.7, r);
  vec3 gold = vec3(1.0, 0.62, 0.24), white = vec3(1.0, 0.94, 0.82);
  vec3 col = mix(gold, white, smoothstep(0.35, 0.9, cloud)) * cloud * 1.5 + white * rim * 5.0 + white * throat * (3.6 + n) + gold * halo * 1.6;
  float al = clamp(cloud * 0.72 + rim + throat + halo * 0.3, 0.0, 1.0);
  float o = smoothstep(0.0, 0.12, uOpen);
  gl_FragColor = vec4(col * o, al * o);
}`,
    }))
    m.scale.setScalar(92)
    m.renderOrder = 1
    return m
  }, [])
  useFrame(() => {
    const m = mesh.material as THREE.ShaderMaterial
    m.uniforms.uOpen.value = tale.portal
    mesh.position.copy(sky.at)
    mesh.lookAt(sky.faces)
    mesh.visible = tale.portal > 0.003 || tale.warm
  })
  useLayoutEffect(() => () => { mesh.geometry.dispose(); (mesh.material as THREE.Material).dispose() }, [mesh])
  return <primitive object={mesh} />
}

// Landing and take-off: sheets of blown sand race outward along the floor from under the hull. Knee to waist high and
// thin, so the ship always stands clear of them.
function SandWash() {
  const mesh = useMemo(() => {
    const N = 420, q = new THREE.PlaneGeometry(1, 1), g = new THREE.InstancedBufferGeometry()
    g.index = q.index; g.setAttribute('position', q.getAttribute('position')); g.setAttribute('uv', q.getAttribute('uv'))
    const r = new Float32Array(N * 4)
    for (let i = 0; i < r.length; i++) r[i] = Math.random()
    g.setAttribute('aRnd', new THREE.InstancedBufferAttribute(r, 4))
    g.instanceCount = N
    const m = new THREE.Mesh(g, new THREE.ShaderMaterial({
      uniforms: { uT: { value: -1 }, uPeak: { value: 1 }, uCut: { value: 1 }, uNoise: { value: noiseTex }, uTerrain: terrainMap, uC: { value: PARKED }, uColor: { value: new THREE.Color('#d4b084') } },
      transparent: true, depthWrite: false, side: THREE.DoubleSide,
      vertexShader: /* glsl */ `
attribute vec4 aRnd; uniform float uT, uPeak, uCut; uniform vec3 uC; varying vec2 vUv; varying float vA, vS;
${MAP_GLSL}
void main(){
  // every sheet is reborn at the contact circle for as long as the jets blow
  float life = 0.75 + aRnd.z * 0.35, n = floor(uT / life + aRnd.y), birth = (n - aRnd.y) * life, age = uT - birth, l = clamp(age / life, 0.0, 1.0);
  float blow = birth < 0.0 ? 0.0 : smoothstep(0.0, uPeak, birth) * step(birth, uCut);
  float s = fract(aRnd.w + n * 0.618), ang = (aRnd.x + n * 0.382) * 6.28318;
  vec2 dir = vec2(cos(ang), sin(ang));
  float R = 2.2 + (9.0 + s * 7.0) * age;
  float len = 1.4 + l * 3.4, h = 0.35 + l * (0.6 + 0.5 * s);
  vec2 c = uC.xz + dir * (R + position.x * len);
  float y = textureLod(uTerrain, terrainUv(c), 0.0).r + 0.15 + (position.y + 0.5) * h;
  // stands upright and turns its broad side to the eye
  vec2 eye = normalize(cameraPosition.xz - uC.xz - dir * R), side = vec2(-dir.y, dir.x);
  c += side * position.y * h * 0.5 + vec2(-eye.y, eye.x) * position.x * len * 0.5;
  vUv = uv; vS = s;
  vA = blow * smoothstep(0.0, 0.1, l) * (1.0 - l * l) * (1.0 - smoothstep(9.0, 18.0, length(c - uC.xz)));
  vec4 mv = viewMatrix * vec4(c.x, y, c.y, 1.0);
  vA *= smoothstep(0.6, 4.0, -mv.z); // never a sheet across the lens
  gl_Position = projectionMatrix * mv;
}`,
      fragmentShader: /* glsl */ `
uniform sampler2D uNoise; uniform vec3 uColor; varying vec2 vUv; varying float vA, vS;
void main(){
  vec2 p = vUv * 2.0 - 1.0;
  float n = texture2D(uNoise, vec2(vUv.x * 0.7, vUv.y * 0.35) + vS * 7.0).r * 0.65 + texture2D(uNoise, vec2(vUv.x * 1.9, vUv.y * 0.8) - vS * 3.0).g * 0.35;
  float a = smoothstep(1.0, 0.1, length(p) + (n - 0.5) * 0.8) * smoothstep(0.25, 0.55, n) * vA * 0.24;
  gl_FragColor = vec4(uColor * vec3(1.25, 0.98, 0.78) * (0.95 + 0.5 * n), a); // the same sand, in this low sun
}`,
    }))
    m.frustumCulled = false
    m.renderOrder = 4
    return m
  }, [])
  useFrame(() => {
    const u = (mesh.material as THREE.ShaderMaterial).uniforms
    u.uT.value = tale.wash; u.uPeak.value = tale.blast.peak; u.uCut.value = tale.blast.cut
    mesh.visible = tale.warm || tale.wash >= 0
  })
  useLayoutEffect(() => () => { mesh.geometry.dispose(); (mesh.material as THREE.Material).dispose() }, [mesh])
  return <primitive object={mesh} />
}

// What the hull does to the sand below it: the belly jets' pool of light, and the contact shadow that gathers as the gap
// closes and stays under the parked ship. The patch reuses the dune mesh's own vertices, so it lies exactly on it.
function Ground() {
  const mesh = useMemo(() => {
    const near = (c: number, lo: number, hi: number) => axis(c).filter((v) => v > lo && v < hi)
    const xs = near(CENTER.x, PARKED.x - 20, PARKED.x + 20), zs = near(CENTER.z, PARKED.z - 30, PARKED.z + 20), w = xs.length
    const pos: number[] = [], idx: number[] = []
    zs.forEach((z, j) => xs.forEach((x, i) => {
      pos.push(x, getTerrainHeight(x, z), z)
      const a = j * w + i
      if (i < w - 1 && j < zs.length - 1) idx.push(a, a + w, a + 1, a + 1, a + w, a + w + 1)
    }))
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
    g.setIndex(idx)
    const m = new THREE.Mesh(g, new THREE.ShaderMaterial({
      uniforms: { uTime: { value: 0 }, uNoise: { value: noiseTex }, uShip: { value: ship.position }, uNose: { value: new THREE.Vector2(HEADING.x, HEADING.z) }, uGap: { value: 0 }, uJet: { value: 0 } },
      transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
      blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      vertexShader: 'varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: /* glsl */ `
uniform float uTime, uGap, uJet; uniform vec3 uShip; uniform vec2 uNose; uniform sampler2D uNoise; varying vec3 vP;
void main(){
  vec2 d = vP.xz - uShip.xz, q = vec2(dot(d, vec2(-uNose.y, uNose.x)), dot(d, uNose)); // across, along the hull
  float r = length(d), near = 1.0 - smoothstep(0.0, 6.0, uGap);
  float hull = smoothstep(1.0, 0.0, length(q / vec2(12.0, 11.0))), belly = smoothstep(1.0, 0.45, length(q / vec2(5.0, 7.6)));
  float shade = near * near * (hull * 0.55 + belly * 0.42);
  float R = 4.4 + uGap * 0.5;
  float n = texture2D(uNoise, d * 0.11 - normalize(d + 1e-4) * uTime * 0.9).r;
  float rip = texture2D(uNoise, vP.xz * 0.9).g; // the sand's grain catches the light
  float pool = (smoothstep(R * 1.3, R * 0.9, r + (n - 0.5) * 1.4) * 0.22 + exp(-r * r / (R * R * 0.3))) * uJet / (1.0 + uGap * 0.07);
  gl_FragColor = vec4(vec3(1.5, 0.98, 0.5) * pool * (0.45 + 0.6 * n + 0.6 * rip), shade * (1.0 - 0.6 * min(uJet, 1.0)));
}`,
    }))
    m.renderOrder = 1
    return m
  }, [])
  useFrame(() => {
    const u = (mesh.material as THREE.ShaderMaterial).uniforms
    u.uGap.value = Math.max(0, ship.position.y - PARKED.y)
    u.uJet.value = rig.vtol
    u.uTime.value = tale.t // counts from the start of this flight: the ripples wind up tighter the longer it runs
  })
  useLayoutEffect(() => () => { mesh.geometry.dispose(); (mesh.material as THREE.Material).dispose() }, [mesh])
  return <primitive object={mesh} />
}

export default function Landing() {
  return (
    <>
      <SkyPortal />
      <SandWash />
      <Ground />
      <primitive object={ship} scale={SHIP_SCALE}><Ship desert noise={noiseTex} /></primitive>
    </>
  )
}
