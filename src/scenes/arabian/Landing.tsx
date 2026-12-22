import { useFrame } from '@react-three/fiber'
import { useLayoutEffect, useMemo } from 'react'
import * as THREE from 'three'
import Ship from '../../lab/Ship'
import { noiseTex, time } from './atmosphere'
import { PARKED, ship, sky, tale } from './tale'

// The tear in the sky the starship falls out of: spiral arms of white gold around a blinding throat.
function SkyPortal() {
  const mesh = useMemo(() => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({
      uniforms: { uTime: time, uNoise: { value: noiseTex }, uOpen: { value: 0 } },
      transparent: true, depthWrite: false, fog: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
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

// The jets push a ring of sand across the plateau as the ship sets down.
function SandRing() {
  const mesh = useMemo(() => {
    const N = 170, q = new THREE.PlaneGeometry(1, 1), g = new THREE.InstancedBufferGeometry()
    g.index = q.index; g.setAttribute('position', q.getAttribute('position')); g.setAttribute('uv', q.getAttribute('uv'))
    const r = new Float32Array(N * 4)
    for (let i = 0; i < N; i++) r.set([(i / N + Math.random() * 0.01) % 1, Math.random(), Math.random(), Math.random()], i * 4)
    g.setAttribute('aRnd', new THREE.InstancedBufferAttribute(r, 4))
    g.instanceCount = N
    const m = new THREE.Mesh(g, new THREE.ShaderMaterial({
      uniforms: { uT: { value: -1 }, uNoise: { value: noiseTex }, uC: { value: PARKED } }, transparent: true, depthWrite: false,
      vertexShader: /* glsl */ `
attribute vec4 aRnd; uniform float uT; uniform vec3 uC; varying vec2 vUv; varying float vA, vS;
void main(){
  float birth = aRnd.y * 1.5, l = clamp((uT - birth) / (1.7 + aRnd.z * 1.4), 0.0, 1.0), e = 1.0 - pow(1.0 - l, 2.6);
  float ang = aRnd.x * 6.28318;
  float R = 2.4 + e * (11.0 + aRnd.w * 9.0);
  vec3 p = uC + vec3(cos(ang) * R, 0.35 + e * (0.7 + aRnd.w * 1.9), sin(ang) * R);
  float s = 1.3 + e * (3.4 + aRnd.z * 3.2), rot = aRnd.w * 6.28 + l * 1.4, c = cos(rot), sn = sin(rot);
  vec2 k = vec2(position.x * c - position.y * sn, position.x * sn + position.y * c) * s;
  vec4 mv = viewMatrix * vec4(p, 1.0); mv.xy += k * vec2(1.3, 0.8);
  vUv = uv; vS = aRnd.z;
  vA = uT < 0.0 ? 0.0 : smoothstep(0.0, 0.07, l) * pow(1.0 - l, 1.5) * smoothstep(0.6, 3.5, -mv.z);
  gl_Position = projectionMatrix * mv;
}`,
      fragmentShader: /* glsl */ `
uniform sampler2D uNoise; varying vec2 vUv; varying float vA, vS;
void main(){
  float r = length(vUv - 0.5) * 2.0;
  float n = texture2D(uNoise, vUv * 0.55 + vS * 7.0).r * 0.6 + texture2D(uNoise, vUv * 1.6 - vS * 3.0).g * 0.4;
  float a = smoothstep(1.0, 0.15, r + (n - 0.5) * 1.1) * vA * 0.5;
  gl_FragColor = vec4(mix(vec3(0.62, 0.32, 0.18), vec3(1.05, 0.62, 0.34), n), a);
}`,
    }))
    m.frustumCulled = false
    m.renderOrder = 4
    return m
  }, [])
  useFrame(() => {
    ;(mesh.material as THREE.ShaderMaterial).uniforms.uT.value = tale.dust
    mesh.visible = tale.warm || (tale.dust >= 0 && tale.dust < 6)
  })
  useLayoutEffect(() => () => { mesh.geometry.dispose(); (mesh.material as THREE.Material).dispose() }, [mesh])
  return <primitive object={mesh} />
}

export default function Landing() {
  return (
    <>
      <SkyPortal />
      <SandRing />
      <primitive object={ship} scale={1.75}><Ship desert /></primitive>
    </>
  )
}
