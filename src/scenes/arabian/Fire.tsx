import { useLayoutEffect, useMemo } from 'react'
import * as THREE from 'three'
import { noiseTex, time } from './atmosphere'

// Every flame in the desert is one instanced draw: camera-facing tongues of domain-warped noise, plus one draw of
// embers. `boost` (0..1 per fire) flares the braziers of the gate the traveller is standing at.
export type FireSpot = { p: THREE.Vector3; size: number; group: number }
export const gateFlare = { value: new THREE.Vector3() } // x, y, z = the three palaces

const vert = /* glsl */ `
attribute vec4 aFire; attribute vec2 aSeed; uniform float uTime; uniform vec3 uFlare; varying vec2 vUv; varying float vS, vB, vDist;
void main(){
  vB = aSeed.y < 0.5 ? uFlare.x : aSeed.y < 1.5 ? uFlare.y : aSeed.y < 2.5 ? uFlare.z : 0.0;
  float s = aFire.w * (1.0 + vB * 0.55);
  vec3 toCam = cameraPosition - aFire.xyz; vDist = length(toCam);
  vec3 r = normalize(cross(vec3(0.0, 1.0, 0.0), toCam));
  vec3 p = aFire.xyz + r * position.x * s * 1.25 + vec3(0.0, (position.y + 0.42) * s * 2.3, 0.0);
  p += normalize(toCam) * s * 0.25;
  vUv = uv; vS = aSeed.x;
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
}`
const frag = /* glsl */ `
uniform float uTime; uniform sampler2D uNoise; varying vec2 vUv; varying float vS, vB, vDist;
void main(){
  vec2 u = vec2(vUv.x * 2.0 - 1.0, vUv.y);
  float t = uTime * 0.62 + vS * 17.0;
  vec2 w = texture2D(uNoise, vec2(u.x * 0.16 + vS, u.y * 0.20 - t * 0.42)).rg - 0.5;
  float n = texture2D(uNoise, vec2(u.x * 0.30 + vS * 3.0, u.y * 0.26 - t * 0.85) + w * 0.34).b;
  float n2 = texture2D(uNoise, vec2(u.x * 0.75 - vS, u.y * 0.55 - t * 1.5) + w * 0.5).a;
  u.x += w.x * 1.5 * u.y;
  float width = 0.62 * sqrt(max(u.y + 0.02, 0.0)) * pow(max(1.0 - u.y, 0.0), 0.62) * 2.0;
  float body = 1.0 - smoothstep(width * 0.35, width, abs(u.x));
  float f = body + (n - 0.5) * 1.9 + (n2 - 0.5) * 0.9 - u.y * 1.05 + 0.05;
  f *= smoothstep(0.0, 0.05, vUv.y) * smoothstep(1.0, 0.8, abs(vUv.x * 2.0 - 1.0));
  float a = smoothstep(0.02, 0.55, f);
  vec3 c = mix(vec3(1.5, 0.16, 0.01), vec3(4.2, 1.25, 0.12), smoothstep(0.1, 0.55, f));
  c = mix(c, vec3(7.5, 4.6, 1.5), smoothstep(0.5, 1.05, f));
  c *= (0.8 + vB * 0.7) * mix(1.0, 1.7, smoothstep(60.0, 220.0, vDist)); // far fires still read as points of light
  gl_FragColor = vec4(c * a, a * 0.55);
}`
const emberVert = /* glsl */ `
attribute vec4 aFire; attribute vec4 aRnd; attribute float aGroup; uniform float uTime; uniform vec3 uFlare; varying float vA;
void main(){
  float b = aGroup < 0.5 ? uFlare.x : aGroup < 1.5 ? uFlare.y : aGroup < 2.5 ? uFlare.z : 0.0;
  float l = fract(uTime * (0.16 + aRnd.w * 0.14) + aRnd.x);
  float s = aFire.w * (1.0 + b * 0.8);
  vec3 p = aFire.xyz + vec3(0.0, 0.4 * s, 0.0);
  p += vec3(sin(l * 9.0 + aRnd.y * 40.0) * 0.45 + l * l * 3.2, l * (3.4 + aRnd.z * 4.5), cos(l * 7.0 + aRnd.z * 40.0) * 0.45 + l * 0.9) * s;
  vA = sin(l * 3.14159) * (0.6 + 0.4 * sin(uTime * 14.0 + aRnd.y * 80.0));
  vec4 mv = viewMatrix * vec4(p, 1.0);
  gl_PointSize = clamp(0.035 * s * (0.5 + aRnd.w) * 900.0 / -mv.z, 0.0, 9.0);
  gl_Position = projectionMatrix * mv;
}`
const emberFrag = 'varying float vA; void main(){ float r = length(gl_PointCoord - 0.5); float a = smoothstep(0.5, 0.05, r) * vA; gl_FragColor = vec4(vec3(5.0, 1.7, 0.35) * a, a); }'

export default function Fires({ spots }: { spots: FireSpot[] }) {
  const [flames, embers] = useMemo(() => {
    const uniforms = { uTime: time, uNoise: { value: noiseTex }, uFlare: gateFlare }
    const add = { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor } as const
    const q = new THREE.PlaneGeometry(1, 1)
    const g = new THREE.InstancedBufferGeometry()
    g.index = q.index; g.setAttribute('position', q.getAttribute('position')); g.setAttribute('uv', q.getAttribute('uv'))
    g.setAttribute('aFire', new THREE.InstancedBufferAttribute(new Float32Array(spots.flatMap((s) => [s.p.x, s.p.y, s.p.z, s.size])), 4))
    g.setAttribute('aSeed', new THREE.InstancedBufferAttribute(new Float32Array(spots.flatMap((s, i) => [(i * 0.618) % 1, s.group])), 2))
    g.instanceCount = spots.length
    const f = new THREE.Mesh(g, new THREE.ShaderMaterial({ vertexShader: vert, fragmentShader: frag, uniforms, ...add }))
    const per = 14, n = spots.length * per, fire = new Float32Array(n * 4), rnd = new Float32Array(n * 4), grp = new Float32Array(n)
    spots.forEach((s, i) => { for (let k = 0; k < per; k++) { const o = i * per + k; fire.set([s.p.x, s.p.y, s.p.z, s.size], o * 4); rnd.set([Math.random(), Math.random(), Math.random(), Math.random()], o * 4); grp[o] = s.group } })
    const eg = new THREE.BufferGeometry()
    eg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3))
    eg.setAttribute('aFire', new THREE.BufferAttribute(fire, 4)); eg.setAttribute('aRnd', new THREE.BufferAttribute(rnd, 4)); eg.setAttribute('aGroup', new THREE.BufferAttribute(grp, 1))
    const e = new THREE.Points(eg, new THREE.ShaderMaterial({ vertexShader: emberVert, fragmentShader: emberFrag, uniforms, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }))
    f.frustumCulled = e.frustumCulled = false
    f.renderOrder = e.renderOrder = 5
    return [f, e]
  }, [spots])
  useLayoutEffect(() => () => { for (const m of [flames, embers]) { m.geometry.dispose(); (m.material as THREE.Material).dispose() } }, [flames, embers])
  return <><primitive object={flames} /><primitive object={embers} /></>
}
