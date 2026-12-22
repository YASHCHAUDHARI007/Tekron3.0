import { useFrame } from '@react-three/fiber'
import { useLayoutEffect, useMemo } from 'react'
import * as THREE from 'three'
import { HOVER, rig } from './rig'

// Belly jets: four short plumes of hot air under the pods, more shimmer than flame. Driven by rig.vtol on every take-off
// and landing; at 0 nothing here is drawn.
const JETS: [number, number, number][] = [[-0.81, 0.3, 1.2], [0.81, 0.3, 1.2], [-0.81, 0.3, -0.6], [0.81, 0.3, -0.6]] // ship space
const PLUME = new THREE.CylinderGeometry(0.13, 0.4, 2.4, 24, 12, true).translate(0, -1.2, 0)
const PAD_TOP = 0.37 // just above the launch pad's plate
const lit = (frame: number) => rig.vtol > 0.003 || frame < 8 // the first frames draw once at zero, so nothing compiles mid-launch

// The lab's noise; the desert hands in its own.
const grain = (() => {
  const n = 16, t = new THREE.DataTexture(Uint8Array.from({ length: n * n * 4 }, () => 50 + Math.random() * 156), n, n)
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.magFilter = t.minFilter = THREE.LinearFilter
  t.needsUpdate = true
  return t
})()

export function VtolJets({ noise }: { noise?: THREE.Texture }) {
  const mat = useMemo(() => new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 }, uNoise: { value: noise ?? grain }, uJet: { value: 0 },
      // low sun warms the plume over the sand; under the lab's white strips it runs cool
      uTail: { value: noise ? new THREE.Vector3(1, 0.66, 0.32) : new THREE.Vector3(0.7, 0.82, 1) },
      uRoot: { value: noise ? new THREE.Vector3(1, 0.9, 0.72) : new THREE.Vector3(0.94, 0.97, 1) },
    },
    transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
    vertexShader: 'varying vec2 vUv; varying vec3 vN, vV; void main(){ vUv = uv; vec4 p = modelViewMatrix * vec4(position, 1.0); vN = normalMatrix * normal; vV = -p.xyz; gl_Position = projectionMatrix * p; }',
    fragmentShader: /* glsl */ `
uniform float uTime, uJet; uniform vec3 uTail, uRoot; uniform sampler2D uNoise; varying vec2 vUv; varying vec3 vN, vV;
void main(){
  float n = texture2D(uNoise, vec2(vUv.x * 2.0, vUv.y * 0.5 + uTime * 2.6)).r;
  float body = pow(abs(dot(normalize(vN), normalize(vV))), 2.0), fall = pow(clamp(vUv.y, 0.0, 1.0), 1.8); // 1 at the nozzle
  float a = body * fall * smoothstep(1.0, 0.93, vUv.y) * (0.45 + 0.9 * n) * uJet * 0.62;
  gl_FragColor = vec4(mix(uTail, uRoot, fall) * a * 1.3, a);
}`,
  }), [noise])
  const g = useMemo(() => new THREE.Group(), [])
  const frame = useMemo(() => ({ n: 0 }), [])
  useFrame((s) => {
    mat.uniforms.uTime.value = s.clock.elapsedTime
    mat.uniforms.uJet.value = rig.vtol
    g.visible = lit(frame.n++)
  })
  useLayoutEffect(() => () => mat.dispose(), [mat])
  return <primitive object={g}>{JETS.map((p, i) => <mesh key={i} position={p} geometry={PLUME} material={mat} frustumCulled={false} />)}</primitive>
}

// The jets' light on the metal launch pad: a hot spot under each plume that spreads as the ship climbs, in one pool
// that ripples outward. It lies on the pad and follows the ship across it. (The desert lights its sand in Landing.tsx.)
export function PadLight() {
  const mesh = useMemo(() => {
    const m = new THREE.Mesh(new THREE.CircleGeometry(4.3, 64), new THREE.ShaderMaterial({
      uniforms: { uTime: { value: 0 }, uNoise: { value: grain }, uJet: { value: 0 }, uGap: { value: 0 }, uShip: { value: new THREE.Vector2() }, uSpot: { value: JETS.map(() => new THREE.Vector2()) } },
      transparent: true, depthWrite: false, fog: false, blending: THREE.AdditiveBlending,
      vertexShader: 'varying vec2 vP; void main(){ vP = vec2(position.x, -position.y); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }', // floor x, z
      fragmentShader: /* glsl */ `
uniform float uTime, uJet, uGap; uniform vec2 uShip, uSpot[4]; uniform sampler2D uNoise; varying vec2 vP;
void main(){
  vec2 d = vP - uShip; float r = length(d);
  float n = texture2D(uNoise, vec2(atan(d.y, d.x) / 6.28318, r * 0.22 - uTime * 0.9)).r;
  float w = 0.42 + uGap * 0.16, k = 0.0;
  for (int i = 0; i < 4; i++) { vec2 q = vP - uSpot[i]; k += exp(-dot(q, q) / (w * w)); }
  float R = 2.5 + uGap * 0.3;
  float pool = smoothstep(R * 1.15, R * 0.85, r + (n - 0.5) * 0.9) * 0.16 + exp(-r * r / (R * R * 0.4)) * 0.3;
  float edge = smoothstep(4.25, 3.9, length(vP));
  float a = (k * 0.75 + pool) * (0.55 + 0.9 * n) * edge * uJet / (1.0 + uGap * 0.14);
  gl_FragColor = vec4(vec3(0.86, 0.93, 1.0) * a, a);
}`,
    }))
    m.rotation.x = -Math.PI / 2
    m.position.y = PAD_TOP
    m.frustumCulled = false
    return m
  }, [])
  const frame = useMemo(() => ({ n: 0 }), [])
  useFrame((s) => {
    mesh.visible = lit(frame.n++) && rig.warp < 0.5
    if (!mesh.visible) return
    const u = (mesh.material as THREE.ShaderMaterial).uniforms, c = Math.cos(rig.yaw), n = Math.sin(rig.yaw)
    u.uTime.value = s.clock.elapsedTime
    u.uJet.value = rig.vtol
    u.uGap.value = Math.max(0, HOVER + rig.lift - PAD_TOP)
    u.uShip.value.set(rig.shipX, rig.shipZ)
    JETS.forEach(([x, , z], i) => u.uSpot.value[i].set(rig.shipX + x * c + z * n, rig.shipZ - x * n + z * c))
  })
  useLayoutEffect(() => () => { mesh.geometry.dispose(); (mesh.material as THREE.Material).dispose() }, [mesh])
  return <primitive object={mesh} />
}
