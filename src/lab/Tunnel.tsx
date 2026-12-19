import { useFrame } from '@react-three/fiber'
import { useLayoutEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { rig } from './rig'

const frag = /* glsl */ `
uniform float uTime, uWarp, uSpeed, uGlitch, uEra, uPx;
varying vec2 vUv; varying float vZ;
float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
vec3 pal(float h){
  vec3 cobalt = vec3(0.06, 0.25, 1.0), orange = vec3(1.0, 0.42, 0.05), cyan = vec3(0.1, 0.92, 1.0);
  vec3 a = h < 0.4 ? cobalt : (h < 0.7 ? cyan : orange);
  vec3 tint = uEra < 0.5 ? vec3(1.0, 0.75, 0.2) : (uEra < 1.5 ? vec3(1.0, 0.6, 0.3) : vec3(0.75, 0.3, 1.0));
  return mix(a, a * tint * 1.3, 0.28);
}
vec3 streaks(float u, float z, float cols, float dens, float rate, float seed){
  float col = floor(u * cols); float h = hash(vec2(col, seed));
  float lat = 1.0 - smoothstep(0.06, 0.3, abs(fract(u * cols) - 0.5));
  float s = fract(z * dens * (0.6 + h) - uTime * uSpeed * rate * (0.5 + h) + h * 9.0);
  float len = 0.08 + 0.35 * hash(vec2(col, seed + 3.0));
  float m = pow(smoothstep(1.0 - len, 1.0, s), 2.0) * step(s, 0.997) * lat * step(0.35, h);
  return pal(hash(vec2(col, seed + 7.0))) * m * (1.0 + 2.0 * h);
}
vec3 field(float u, float z){
  return streaks(u, z, 64.0, 0.05, 6.0, 1.0) + streaks(u, z, 110.0, 0.09, 9.0, 5.0) * 0.8 + streaks(u, z, 28.0, 0.02, 3.5, 9.0) * 1.2;
}
void main(){
  float u = vUv.x, z = vZ;
  float row = floor(gl_FragCoord.y / (6.0 * uPx));
  float tick = floor(uTime * 14.0);
  float jolt = step(1.0 - 0.22 * uGlitch, hash(vec2(row, tick))) * (hash(vec2(row + 3.0, tick)) - 0.5) * 0.12;
  float burst = step(0.82, hash(vec2(floor(uTime * 3.0), 4.0))) * uGlitch;
  u += jolt;
  float split = (0.0008 + 0.0035 * burst) * uGlitch;
  vec3 c = 0.7 * vec3(field(u + split, z).r, field(u, z).g, field(u - split, z).b);
  float ring = pow(smoothstep(0.55, 1.0, fract(z * 0.035 - uTime * uSpeed * 0.9)), 6.0);
  c += vec3(1.0, 0.4, 0.08) * ring * 0.55 + vec3(0.05, 0.3, 0.9) * ring * 0.4;
  float depth = smoothstep(-210.0, -20.0, z);
  c += vec3(0.0015, 0.004, 0.016);
  c *= mix(0.25, 1.0, depth);
  c += vec3(0.7, 0.9, 1.0) * burst * 0.02;
  gl_FragColor = vec4(c, uWarp);
  #include <colorspace_fragment>
}`
const vert = /* glsl */ `varying vec2 vUv; varying float vZ; void main(){ vUv = uv; vZ = position.y - 100.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`

export default function Tunnel() {
  const mesh = useRef<THREE.Mesh>(null)
  const mat = useMemo(
    () => new THREE.ShaderMaterial({
      vertexShader: vert, fragmentShader: frag, side: THREE.BackSide, transparent: true, depthWrite: false,
      uniforms: { uTime: { value: 0 }, uWarp: { value: 0 }, uSpeed: { value: 0 }, uGlitch: { value: 0 }, uEra: { value: 0 }, uPx: { value: 1 } },
    }),
    [],
  )
  useLayoutEffect(() => () => mat.dispose(), [mat])
  useFrame((s) => {
    const u = mat.uniforms
    u.uTime.value = s.clock.elapsedTime
    u.uWarp.value = rig.warp
    u.uSpeed.value = rig.speed
    u.uGlitch.value = rig.glitch
    u.uEra.value = rig.era
    u.uPx.value = s.gl.getPixelRatio()
    mesh.current!.visible = rig.warp > 0.001
  })
  return (
    <mesh ref={mesh} position={[0, 1.55, -100]} rotation-x={Math.PI / 2} material={mat} renderOrder={5} frustumCulled={false}>
      <cylinderGeometry args={[11, 11, 240, 96, 1, true]} />
    </mesh>
  )
}
