import * as THREE from 'three'
import { desertMaterial } from './atmosphere'
import { CENTER, HALF, MAP } from './terrain'

// height, sun visibility, slope x, slope z over the playable square; filled when the worker answers
export const terrainMap = { value: null as THREE.DataTexture | null }
export const carpetAt = { value: new THREE.Vector4(0, -100, 0, 0) } // x, y, z, heading: its shadow on the sand
export const mound = { value: 1 } // 1 = the lamp's mound stands, 0 = it has slumped, negative = no lamp was ever buried

export function setTerrainMap(data: Float32Array) {
  const half = new Uint16Array(data.length)
  for (let i = 0; i < data.length; i++) half[i] = THREE.DataUtils.toHalfFloat(data[i])
  const t = new THREE.DataTexture(half, MAP, MAP, THREE.RGBAFormat, THREE.HalfFloatType)
  t.magFilter = THREE.LinearFilter
  t.minFilter = THREE.LinearMipmapLinearFilter
  t.generateMipmaps = true
  t.anisotropy = 8
  t.needsUpdate = true
  terrainMap.value = t
}

export const MAP_GLSL = /* glsl */ `
uniform sampler2D uTerrain;
vec2 terrainUv(vec2 p){ return (p - vec2(${CENTER.x.toFixed(1)}, ${CENTER.z.toFixed(1)}) + ${HALF.toFixed(1)}) / ${(HALF * 2).toFixed(1)}; }
float inMap(vec2 uv){ vec2 e = smoothstep(vec2(0.0), vec2(0.012), uv) * smoothstep(vec2(0.0), vec2(0.012), 1.0 - uv); return e.x * e.y; }
float sunVisible(vec3 p){ // the baked dune shadow, released above the ground so tall things catch the light
  vec2 uv = terrainUv(p.xz); vec4 t = texture2D(uTerrain, uv);
  return mix(1.0, mix(t.g, 1.0, smoothstep(1.5, 14.0, p.y - t.r)), inMap(uv));
}`

// Sand: macro colour by slope and height, wind ripples at three scales, quartz glints, a grazing velvet sheen.
export function sandMaterial() {
  return desertMaterial(new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.93, metalness: 0 }), {
    key: 'sand',
    uniforms: { uTerrain: terrainMap, uCarpet: carpetAt },
    fragmentHead: /* glsl */ `${MAP_GLSL}
uniform vec4 uCarpet;
float carpetShade(vec3 p){ // follow the sun ray up to the carpet's height and see if it hits the cloth; softer when higher
  float h = uCarpet.y - p.y; if (h < 0.0) return 1.0;
  vec2 q = p.xz + SUN_DIR.xz / SUN_DIR.y * h - uCarpet.xz;
  float c = cos(uCarpet.w), s = sin(uCarpet.w); q = abs(vec2(c * q.x - s * q.y, s * q.x + c * q.y));
  float b = 0.10 + h * 0.055;
  return 1.0 - 0.85 * smoothstep(1.1 + b, 1.1 - b, q.x) * smoothstep(1.7 + b, 1.7 - b, q.y) / (1.0 + h * 0.03);
}
vec3 gN; float gRip; float gLee; float gSun;
// Asymmetric wind ripples: gentle up, sharp down, crests that fork and wander.
float rippleH(vec2 p, float len, float wander, float seed){
  vec2 w = vec2(0.94, 0.34);
  float n = texture2D(uNoise, p / (len * 46.0) + seed).r - 0.5, n2 = texture2D(uNoise, p / (len * 21.0) - seed).g - 0.5;
  float f = fract(dot(p, w) / len + n * wander * 1.5 + n2 * wander * 0.20);
  return f < 0.68 ? smoothstep(0.0, 0.68, f) : 1.0 - smoothstep(0.68, 1.0, f);
}
vec2 rippleSlope(vec2 p, float len, float wander, float seed, float amp, float dist){
  float px = dist * 0.0016; // metres per pixel, roughly
  float fade = 1.0 - smoothstep(len * 0.10, len * 0.42, px);
  if (fade <= 0.0) return vec2(0.0);
  float e = max(len * 0.055, px);
  float h = rippleH(p, len, wander, seed);
  return vec2(rippleH(p + vec2(e, 0.0), len, wander, seed) - h, rippleH(p + vec2(0.0, e), len, wander, seed) - h) / e * amp * fade;
}
float h31(vec3 p){ p = fract(p * vec3(443.897, 441.423, 437.195)); p += dot(p, p.yzx + 19.19); return fract((p.x + p.y) * p.z); }`,
    color: /* glsl */ `
  float dist = length(vWP - cameraPosition);
  vec2 tuv = terrainUv(vWP.xz); float inside = inMap(tuv);
  vec4 tm = texture2D(uTerrain, tuv);
  vec3 baseN = normalize(vWN);
  vec3 mapN = normalize(vec3(-tm.b, 1.0, -tm.a));
  // near the traveller the mesh normal wins, so the lamp's mound keeps its own shape
  baseN = normalize(mix(baseN, mapN, inside * smoothstep(14.0, 40.0, dist)));
  gSun = mix(1.0, tm.g, inside) * carpetShade(vWP);
  float slope = 1.0 - baseN.y;
  gLee = smoothstep(0.10, 0.20, slope) * smoothstep(-0.1, 0.35, dot(normalize(baseN.xz + 1e-5), vec2(0.94, 0.34)));
  float patchy = texture2D(uNoise, vWP.xz / 61.0).b;
  float ripK = (1.0 - 0.85 * gLee) * mix(0.45, 1.15, smoothstep(0.3, 0.7, patchy));
  vec2 rs = rippleSlope(vWP.xz, 0.165, 4.6, 0.13, 0.0085, dist) + rippleSlope(vWP.xz * 1.02 + 7.0, 1.35, 1.9, 0.57, 0.017, dist) + rippleSlope(vWP.xz, 7.4, 2.2, 0.31, 0.13, dist) * 0.8;
  // loose grain close up
  float grainK = 1.0 - smoothstep(3.0, 16.0, dist);
  vec2 g1 = texture2D(uNoise, vWP.xz * 3.1).rg - 0.5, g2 = texture2D(uNoise, vWP.xz * 11.0).ba - 0.5;
  rs = rs * ripK + (g1 * 0.10 + g2 * 0.26) * grainK;
  gRip = rippleH(vWP.xz, 0.165, 4.6, 0.13) * (1.0 - smoothstep(4.0, 26.0, dist)) * ripK;
  gN = normalize(baseN + vec3(-rs.x, 0.0, -rs.y));
  vec3 lit = vec3(0.660, 0.430, 0.235), deep = vec3(0.500, 0.285, 0.150), pale = vec3(0.780, 0.560, 0.345);
  float macro = texture2D(uNoise, vWP.xz / 190.0 + 0.2).r, fine = texture2D(uNoise, vWP.xz / 13.0).g;
  vec3 sand = mix(lit, deep, smoothstep(0.42, 0.68, macro) * 0.6 + gLee * 0.25);
  sand = mix(sand, pale, smoothstep(0.35, 1.0, gRip) * 0.22 + smoothstep(0.5, 0.75, fine) * 0.14);
  // individual grains: dark heavy minerals settle in the ripple troughs
  float gr = texture2D(uNoise, vWP.xz * 17.0).r * 0.5 + texture2D(uNoise, vWP.zx * 41.0).g * 0.5;
  sand *= mix(1.0, 0.72 + gr * 0.56, grainK);
  sand *= mix(1.0, 0.80, (1.0 - gRip) * (1.0 - smoothstep(3.0, 20.0, dist)) * 0.5);
  diffuseColor.rgb = sand;`,
    normal: 'normal = normalize((viewMatrix * vec4(gN, 0.0)).xyz);',
    direct: 'directLight.color *= gSun;',
    end: /* glsl */ `
  vec3 V = normalize(cameraPosition - vWP);
  float sunL = max(dot(gN, SUN_DIR), 0.0) * gSun;
  // forward-scattering sheen: dunes between the eye and the sun glow along their edges
  float rim = pow(1.0 - max(dot(gN, V), 0.0), 4.0) * pow(max(dot(-V, SUN_DIR) * 0.5 + 0.5, 0.0), 3.0);
  outgoingLight += vec3(1.0, 0.46, 0.16) * rim * (0.25 + gSun) * 0.55;
  // quartz glints: each cell holds one facet that fires only when it mirrors the sun; cells grow with distance so
  // they stay about a pixel wide and never crawl
  vec3 H = normalize(V + SUN_DIR); float glint = 0.0;
  float lod = clamp(log2(max(dist, 1.5) * 0.22), 0.0, 6.0), l0 = floor(lod);
  for (int i = 0; i < 2; i++) {
    float size = 0.0065 * exp2(l0 + float(i));
    vec2 c = floor(vWP.xz / size); float k = i == 0 ? 1.0 - fract(lod) : fract(lod);
    float r = h31(vec3(c, l0 + float(i)));
    vec3 facet = normalize(gN * 1.1 + (vec3(h31(vec3(c, 3.0)), h31(vec3(c, 5.0)), h31(vec3(c, 9.0))) - 0.5) * 1.7);
    vec2 q = fract(vWP.xz / size) - 0.5;
    glint += step(0.80, r) * pow(max(dot(facet, H), 0.0), 220.0) * smoothstep(0.5, 0.15, length(q)) * k;
  }
  outgoingLight += vec3(1.0, 0.76, 0.46) * glint * 13.0 * gSun * smoothstep(0.0, 0.06, sunL) * (1.0 - smoothstep(60.0, 170.0, dist));`,
  })
}
