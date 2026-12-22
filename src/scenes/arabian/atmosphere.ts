import * as THREE from 'three'
import { SUN, noise } from './terrain'

export const sunDir = new THREE.Vector3(SUN.x, SUN.y, SUN.z)
export const time = { value: 0 } // one clock uniform shared by every shader in the era

// The sky and the haze are the same function: distant dunes, palaces and ranges dissolve into exactly the colour
// that is behind them, whichever way the traveller looks.
export const SKY = /* glsl */ `
const vec3 SUN_DIR = vec3(${SUN.x.toFixed(5)}, ${SUN.y.toFixed(5)}, ${SUN.z.toFixed(5)});
vec3 skyColor(vec3 d){
  float y = max(d.y, 0.0);
  vec2 az = normalize(d.xz + 1e-5), saz = normalize(SUN_DIR.xz);
  float toSun = dot(az, saz) * 0.5 + 0.5;
  vec3 zenith = vec3(0.010, 0.016, 0.060);
  vec3 upper = vec3(0.040, 0.046, 0.150);
  vec3 violet = mix(vec3(0.120, 0.080, 0.190), vec3(0.330, 0.130, 0.160), toSun);
  vec3 amber = mix(vec3(0.430, 0.185, 0.130), vec3(1.150, 0.430, 0.120), toSun * toSun);
  vec3 molten = mix(vec3(0.560, 0.270, 0.150), vec3(2.100, 0.900, 0.260), pow(toSun, 3.0));
  vec3 c = mix(molten, amber, smoothstep(0.0, 0.075, y));
  c = mix(c, violet, smoothstep(0.04, 0.24, y));
  c = mix(c, upper, smoothstep(0.16, 0.48, y));
  c = mix(c, zenith, smoothstep(0.4, 0.95, y));
  float s = max(dot(d, SUN_DIR), 0.0);
  c += vec3(1.0, 0.42, 0.13) * (pow(s, 9.0) * 0.42 + pow(s, 60.0) * 0.9);
  return c;
}
// ground-hugging dust: thick in the troughs, thinning with height
float hazeAmount(vec3 p, vec3 cam){
  vec3 v = p - cam; float dist = length(v);
  float k = 0.028, dy = v.y;
  float h = abs(dy) < 0.05 ? exp(-k * max(cam.y, -8.0)) : (exp(-k * max(cam.y, -8.0)) - exp(-k * max(p.y, -8.0))) / (k * dy);
  float d = dist * (0.00105 * clamp(h, 0.0, 1.6) + 0.00032);
  return 1.0 - exp(-d * (1.0 + d * 0.55));
}
vec3 applyHaze(vec3 col, vec3 p, vec3 cam){
  vec3 d = normalize(p - cam);
  vec3 h = skyColor(normalize(vec3(d.x, 0.035 + max(d.y, 0.0) * 0.6, d.z)));
  return mix(col, h * 0.86, hazeAmount(p, cam));
}`

// Tileable RGBA noise (four independent fields) with mips, so shader detail filters cleanly at any distance.
export const noiseTex = (() => {
  const n = 256, d = new Uint8Array(n * n * 4)
  const wrap = (x: number, y: number, f: number, o: number) => {
    const u = (x / n) * f, v = (y / n) * f, a = x / n, b = y / n // blend four copies so the edges meet
    const s = (i: number, j: number) => noise(u - i * f + o, v - j * f + o * 1.7)
    return (s(0, 0) * (1 - a) + s(1, 0) * a) * (1 - b) + (s(0, 1) * (1 - a) + s(1, 1) * a) * b
  }
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) for (let c = 0; c < 4; c++) {
    const o = 11.3 + c * 31.7
    const v = wrap(x, y, 6, o) + wrap(x, y, 13, o + 5) * 0.55 + wrap(x, y, 29, o + 9) * 0.32 + wrap(x, y, 61, o + 2) * 0.18
    d[(y * n + x) * 4 + c] = Math.max(0, Math.min(255, 128 + v * 125))
  }
  const t = new THREE.DataTexture(d, n, n)
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.magFilter = THREE.LinearFilter
  t.minFilter = THREE.LinearMipmapLinearFilter
  t.generateMipmaps = true
  t.anisotropy = 4
  t.needsUpdate = true
  return t
})()

type Patch = { vertexHead?: string; vertex?: string; fragmentHead?: string; normal?: string; color?: string; rough?: string; emissive?: string; direct?: string; end?: string; uniforms?: Record<string, THREE.IUniform>; key: string }

// Adds world position, the haze and optional chunks to a built-in material.
export function desertMaterial<T extends THREE.Material>(mat: T, p: Patch): T {
  mat.customProgramCacheKey = () => `desert-${p.key}`
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { uTime: time, uNoise: { value: noiseTex } }, p.uniforms)
    s.vertexShader = s.vertexShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vWP; varying vec3 vWN; uniform float uTime; uniform sampler2D uNoise;\n${p.vertexHead ?? ''}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n${p.vertex ?? ''}`)
      .replace('#include <project_vertex>', `#include <project_vertex>
        vec4 wp0 = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          wp0 = instanceMatrix * wp0;
        #endif
        vWP = (modelMatrix * wp0).xyz;
        #ifndef FLAT_SHADED
          vWN = inverseTransformDirection(transformedNormal, viewMatrix);
        #endif`)
    let f = s.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vWP; varying vec3 vWN; uniform float uTime; uniform sampler2D uNoise;\n${SKY}\n${p.fragmentHead ?? ''}`)
      .replace('#include <color_fragment>', `#include <color_fragment>\n${p.color ?? ''}`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>\n${p.rough ?? ''}`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n${p.normal ?? ''}`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n${p.emissive ?? ''}`)
      .replace('#include <opaque_fragment>', `${p.end ?? ''}\n#include <opaque_fragment>\ngl_FragColor.rgb = applyHaze(gl_FragColor.rgb, vWP, cameraPosition);`)
    // baked sun visibility multiplies the shadow map, so it only ever touches the sun
    if (p.direct) {
      f = f.replace('#include <lights_fragment_begin>', THREE.ShaderChunk.lights_fragment_begin.replace(
        'getDirectionalLightInfo( directionalLight, directLight );',
        `getDirectionalLightInfo( directionalLight, directLight );\n${p.direct}`))
    }
    s.fragmentShader = f
  }
  return mat
}

const dome = new THREE.SphereGeometry(1, 64, 40)
export function skyMesh(forEnv: boolean) {
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, depthTest: false, toneMapped: false,
    uniforms: { uTime: time, uNoise: { value: noiseTex }, uEnv: { value: forEnv ? 1 : 0 } },
    vertexShader: 'varying vec3 vD; void main(){ vD = position; vec4 p = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.0); gl_Position = p.xyww; }',
    fragmentShader: /* glsl */ `
varying vec3 vD; uniform float uTime, uEnv; uniform sampler2D uNoise;
${SKY}
float hash(vec3 p){ p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float stars(vec3 d, float scale, float cut){
  vec3 q = d * scale, c = floor(q); float h = hash(c);
  if (h < cut) return 0.0;
  vec3 o = vec3(hash(c + 3.1), hash(c + 7.7), hash(c + 1.9)) * 0.6 + 0.2;
  float r = length(fract(q) - o);
  float tw = 0.65 + 0.35 * sin(uTime * (1.5 + h * 3.0) + h * 400.0);
  return smoothstep(0.11, 0.0, r) * tw * (0.3 + 2.2 * pow(fract(h * 91.7), 5.0));
}
const vec3 MOON = normalize(vec3(0.46, 0.50, -0.73));
void main(){
  vec3 d = normalize(vD);
  vec3 c = skyColor(d);
  if (uEnv > 0.5) { // environment capture: warm sand bounce below the horizon, a tight sun for the brass
    vec3 sand = vec3(0.34, 0.165, 0.085);
    c = mix(c, sand, smoothstep(0.02, -0.12, d.y));
    c += vec3(26.0, 13.0, 5.0) * smoothstep(0.985, 0.998, dot(d, SUN_DIR));
    gl_FragColor = vec4(c, 1.0); return;
  }
  float night = smoothstep(0.14, 0.6, d.y);
  c += vec3(0.86, 0.90, 1.0) * (stars(d, 62.0, 0.90) * 1.3 + stars(d, 130.0, 0.88) * 0.8 + stars(d, 240.0, 0.90) * 0.45) * night;
  // faint river of stars across the zenith
  vec3 ax = normalize(vec3(0.5, 0.25, 0.8));
  float band = exp(-pow(dot(d, ax) * 3.2, 2.0));
  float dust = texture2D(uNoise, d.xz * 0.9 + d.y * 0.3).r * texture2D(uNoise, d.zx * 2.3).g;
  c += vec3(0.055, 0.050, 0.085) * band * smoothstep(0.15, 0.5, dust) * night;
  // streaks of high cloud catching the last light
  vec2 cp = d.xz / (d.y + 0.16);
  float cl = texture2D(uNoise, cp * vec2(0.035, 0.16) + vec2(uTime * 0.0006, 0.0)).r * 0.6 + texture2D(uNoise, cp * vec2(0.11, 0.43) + 0.3).g * 0.4;
  float veil = smoothstep(0.50, 0.74, cl) * smoothstep(0.03, 0.14, d.y) * smoothstep(0.62, 0.24, d.y);
  float lit = pow(max(dot(normalize(d.xz), normalize(SUN_DIR.xz)) * 0.5 + 0.5, 0.0), 2.0);
  c = mix(c, mix(vec3(0.17, 0.10, 0.19), vec3(1.5, 0.56, 0.22), lit), veil * 0.55);
  // crescent moon: a lit disc with an offset bite, plus earthshine
  float m = acos(clamp(dot(d, MOON), -1.0, 1.0)) / 0.021;
  vec3 mx = normalize(cross(vec3(0.0, 1.0, 0.0), MOON)), my = cross(MOON, mx);
  vec2 mp = vec2(dot(d, mx), dot(d, my)) / 0.021;
  float disc = smoothstep(1.0, 0.95, m), bite = smoothstep(0.96, 1.04, length(mp - vec2(0.42, 0.24)));
  c = mix(c, vec3(0.05, 0.055, 0.09), disc * 0.7);
  c += vec3(1.7, 1.55, 1.25) * disc * bite;
  c += vec3(0.20, 0.19, 0.22) * exp(-m * 0.55);
  // the sun, low and swollen in the dust
  float s = dot(d, SUN_DIR);
  // kept small: a wide lens stretches a large disc into an oval near the edge of the frame
  c += vec3(9.0, 4.2, 1.3) * smoothstep(0.99972, 0.99986, s) + vec3(1.7, 0.72, 0.2) * exp(-acos(clamp(s, -1.0, 1.0)) * 26.0);
  gl_FragColor = vec4(c, 1.0);
}`,
  })
  const m = new THREE.Mesh(dome, mat)
  m.frustumCulled = false
  m.renderOrder = -10
  if (forEnv) mat.vertexShader = 'varying vec3 vD; void main(){ vD = position; gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(position, 1.0); }'
  return m
}
