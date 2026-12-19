import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'

const vertex = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`

const fragment = /* glsl */ `
uniform float uTime;
uniform float uSpeed;
uniform float uIntensity;
uniform vec3 uColorA;
uniform vec3 uColorB;
varying vec2 vUv;

float hash(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}
float vnoise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x),
             mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}
float fbm(vec2 p) {
  float v = 0.0, a = 0.5;
  for (int i = 0; i < 4; i++) {
    v += a * vnoise(p);
    p = p * 2.03 + 11.7;
    a *= 0.5;
  }
  return v;
}

void main() {
  float t = uTime;
  float around = vUv.x;
  float along = vUv.y * 40.0 - t * (0.4 + uSpeed * 6.0);
  // swirl: the angular coordinate drifts with depth and time
  float ang = around + sin(vUv.y * 6.0 + t * 0.2) * 0.04 + t * 0.02;
  // streaks: high frequency around, stretched along the axis
  float streak = fbm(vec2(ang * 48.0, along * 0.35));
  float bands = smoothstep(0.55, 0.95, streak);
  float cloud = fbm(vec2(ang * 6.0, along * 0.12) + t * 0.05);
  float mixer = clamp(cloud * 1.3 + sin(along * 0.2) * 0.15, 0.0, 1.0);
  vec3 base = mix(uColorA, uColorB, mixer * 0.18);
  vec3 col = uColorA * 0.5 + base * cloud * 0.55;
  col += mix(uColorB, vec3(1.0), 0.25) * bands * uIntensity * 0.8;
  // fade toward the far end so the vanishing point reads as a glow
  float far = smoothstep(1.0, 0.3, vUv.y);
  col = mix(col, uColorB * 1.2, (1.0 - far) * 0.35 * uIntensity);
  gl_FragColor = vec4(col, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`

type Props = {
  colorA?: THREE.ColorRepresentation
  colorB?: THREE.ColorRepresentation
  speed?: number
  intensity?: number
}

// Open cylinder the camera sits inside, looking down -Z. Reusable as a backdrop or a warp window.
export default function ChronoTunnel({ colorA = '#10133a', colorB = '#5ce1ff', speed = 0.15, intensity = 0.6 }: Props) {
  const mat = useRef<THREE.ShaderMaterial>(null)
  const uniforms = useMemo(
    () => ({
      uTime: { value: 0 },
      uSpeed: { value: speed },
      uIntensity: { value: intensity },
      uColorA: { value: new THREE.Color(colorA) },
      uColorB: { value: new THREE.Color(colorB) },
    }),
    // created once; later prop changes are eased in useFrame
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  )
  const tA = useMemo(() => new THREE.Color(colorA), [colorA])
  const tB = useMemo(() => new THREE.Color(colorB), [colorB])
  const geo = useMemo(() => {
    const g = new THREE.CylinderGeometry(6, 6, 120, 96, 1, true)
    g.rotateX(-Math.PI / 2) // axis along Z; uv.y runs from +Z (0) to -Z (1)
    return g
  }, [])
  useEffect(() => () => geo.dispose(), [geo])

  useFrame((state, delta) => {
    const u = uniforms
    u.uTime.value = state.clock.elapsedTime
    u.uSpeed.value = THREE.MathUtils.damp(u.uSpeed.value, speed, 3, delta)
    u.uIntensity.value = THREE.MathUtils.damp(u.uIntensity.value, intensity, 3, delta)
    u.uColorA.value.lerp(tA, 1 - Math.exp(-3 * delta))
    u.uColorB.value.lerp(tB, 1 - Math.exp(-3 * delta))
  })

  return (
    <mesh geometry={geo} position={[0, 0, -55]} frustumCulled={false} renderOrder={-1}>
      <shaderMaterial
        ref={mat}
        uniforms={uniforms}
        vertexShader={vertex}
        fragmentShader={fragment}
        side={THREE.BackSide}
        depthWrite={false}
      />
    </mesh>
  )
}
