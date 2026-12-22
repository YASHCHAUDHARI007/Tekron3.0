import * as THREE from 'three'
import { desertMaterial } from './atmosphere'
import { MAP_GLSL, terrainMap } from './sand'

// Material library for the palaces and props. The GLBs carry only material names; the tiling PBR sets live in
// public/textures/arabian and are shared by every model that uses them.
const DIR = '/textures/arabian/'
const loader = new THREE.TextureLoader()
const cache = new Map<string, THREE.Texture>()
export const pending: Promise<unknown>[] = []

function tex(file: string, srgb: boolean) {
  let t = cache.get(file)
  if (!t) {
    let done = () => {}
    pending.push(new Promise<void>((r) => { done = r }))
    t = loader.load(DIR + file, () => done(), undefined, () => { console.warn(`texture missing: ${file}`); done() })
    t.wrapS = t.wrapT = THREE.RepeatWrapping
    t.anisotropy = 8
    t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace
    t.flipY = false
    cache.set(file, t)
  }
  return t
}

const SUNLIT = { fragmentHead: MAP_GLSL, direct: 'directLight.color *= sunVisible(vWP);', uniforms: { uTerrain: terrainMap } }
// bounce from sunlit sand fills the undersides of arches and cornices
const BOUNCE = 'totalEmissiveRadiance += diffuseColor.rgb * vec3(0.30, 0.17, 0.115); totalEmissiveRadiance += diffuseColor.rgb * vec3(0.30, 0.135, 0.055) * smoothstep(0.35, -1.0, vWN.y) * exp(-max(vWP.y - 12.0, 0.0) * 0.035);'

type Opt = { color?: string; rough?: number; metal?: number; normal?: number; env?: number }
function pbr(set: string, o: Opt = {}) {
  return desertMaterial(new THREE.MeshStandardMaterial({
    map: tex(`${set}_color.webp`, true), normalMap: tex(`${set}_normal.webp`, false),
    roughnessMap: tex(`${set}_orm.webp`, false), metalnessMap: tex(`${set}_orm.webp`, false),
    aoMap: tex(`${set}_orm.webp`, false),
    color: o.color ?? '#ffffff', roughness: o.rough ?? 1, metalness: o.metal ?? 1, vertexColors: true,
    normalScale: new THREE.Vector2(o.normal ?? 1, o.normal ?? 1), envMapIntensity: o.env ?? 1,
  }), { key: 'pbr', ...SUNLIT, emissive: BOUNCE })
}

const WIND = /* glsl */ `
#ifdef USE_INSTANCING
  vec3 iw = (modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
#else
  vec3 iw = (modelMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
#endif`

const make: Record<string, () => THREE.Material> = {
  sandstone_blocks: () => pbr('sandstone_blocks', { metal: 0, normal: 1.25 }),
  sandstone_plain: () => pbr('sandstone_plain', { metal: 0 }),
  ivory_stone: () => pbr('ivory_stone', { metal: 0, color: '#fff3e2' }),
  glaze_turquoise: () => pbr('glaze_turquoise', { rough: 0.85, env: 1.3 }),
  gold_leaf: () => pbr('gold_leaf', { env: 1.5 }),
  bronze_dark: () => pbr('bronze_dark', { env: 1.3 }),
  wood_door: () => pbr('wood_door', { metal: 0 }),
  lattice: () => pbr('lattice', { metal: 0 }),
  prop_brass: () => desertMaterial(new THREE.MeshStandardMaterial({ color: '#b98a45', roughness: 0.34, metalness: 1, vertexColors: true, envMapIntensity: 1.4 }), { key: 'plain', ...SUNLIT }),
  prop_dry: () => desertMaterial(new THREE.MeshStandardMaterial({ color: '#a98650', roughness: 1, vertexColors: true, side: THREE.DoubleSide }), {
    key: 'dry', ...SUNLIT, vertex: `${WIND}\ntransformed.x += sin(uTime * 2.3 + iw.x + iw.z) * 0.05 * max(position.y, 0.0);`,
  }),
  prop_glass: () => desertMaterial(new THREE.MeshStandardMaterial({ color: '#331400', emissive: '#ff8a2e', emissiveIntensity: 3.2, roughness: 0.3 }), { key: 'plain2', ...SUNLIT }),
  prop_coal: () => desertMaterial(new THREE.MeshStandardMaterial({ color: '#160a06', roughness: 1 }), {
    key: 'coal', ...SUNLIT, emissive: 'float cg = texture2D(uNoise, vWP.xz * 1.7 + vWP.y).r; float cf = texture2D(uNoise, vWP.xz * 0.6 + uTime * 0.05).g; totalEmissiveRadiance += vec3(5.0, 1.15, 0.18) * smoothstep(0.42, 0.7, cg) * (0.5 + cf);',
  }),
  glow_warm: () => desertMaterial(new THREE.MeshStandardMaterial({ color: '#1a0c04', roughness: 1 }), {
    key: 'glow', ...SUNLIT, emissive: 'float wf = texture2D(uNoise, floor(vWP.xz / 3.0) * 0.137 + uTime * 0.011).r; float wl = texture2D(uNoise, vec2(vWP.x + vWP.z, vWP.y * 0.7) * 0.055 + uTime * vec2(0.003, 0.012)).g; totalEmissiveRadiance += vec3(2.7, 0.98, 0.22) * (0.5 + 0.6 * wf) * mix(0.28, 1.45, smoothstep(0.3, 0.72, wl)); // lamplight pooling behind the screens',
  }),
  cloth_banner: () => desertMaterial(new THREE.MeshStandardMaterial({ color: '#7d1420', roughness: 0.62, side: THREE.DoubleSide, vertexColors: false }), {
    key: 'banner', ...SUNLIT,
    // v = 0 at the pole: the free end whips, the hoist stays put
    vertex: 'float bw = uv.y * uv.y; vec3 bp = (modelMatrix * vec4(position, 1.0)).xyz; float bph = bp.x * 0.35 + bp.y * 0.55 + bp.z * 0.3; transformed += normal * (sin(uTime * 3.1 - uv.y * 6.0 + bph) * 0.34 + sin(uTime * 5.3 - uv.y * 11.0 + bph * 1.7) * 0.12) * bw;',
  }),
  palm_trunk: () => { const m = pbr('palm_trunk', { metal: 0, normal: 1.3 }); m.vertexColors = false; return m }, // its vertex colours are sway data
  palm_leaf: () => {
    const m = desertMaterial(new THREE.MeshStandardMaterial({
      map: tex('palm_leaf_color.webp', true), normalMap: tex('palm_leaf_normal.webp', false), alphaTest: 0.45, side: THREE.DoubleSide,
      roughness: 0.62, vertexColors: true, color: '#ffffff',
    }), {
      key: 'leaf', ...SUNLIT,
      vertex: `${WIND}
        float sw = color.g; float ph = iw.x * 0.31 + iw.z * 0.17;
        transformed.x += (sin(uTime * 0.9 + ph) * 0.35 + sin(uTime * 2.7 + ph * 3.0 + position.y * 1.3 + position.x) * 0.16) * sw;
        transformed.y += sin(uTime * 2.1 + ph + position.x * 1.7 + position.z) * 0.12 * sw;
        transformed.z += sin(uTime * 1.3 + ph * 2.0 + position.x) * 0.16 * sw;`,
      // vertex colour is data here: R = occlusion, G = sway weight
      color: `#ifdef USE_MAP
        diffuseColor = vec4(texture2D(map, vMapUv).rgb * mix(0.35, 1.0, vColor.r), texture2D(map, vMapUv).a);
      #endif`,
      // sun glowing through the leaflets from behind
      end: 'float back = pow(max(dot(normalize(vWP - cameraPosition), SUN_DIR), 0.0), 2.0) * sunVisible(vWP); outgoingLight += diffuseColor.rgb * vec3(1.5, 0.85, 0.25) * back * 1.4;',
    })
    return m
  },
  rock: () => rock(),
  prop_stone: () => pbr('prop_stone', { metal: 0 }),
  prop_iron: () => desertMaterial(new THREE.MeshStandardMaterial({ color: '#2a2422', roughness: 0.55, metalness: 0.9, vertexColors: true }), { key: 'plain', ...SUNLIT }),
  prop_char: () => desertMaterial(new THREE.MeshStandardMaterial({ color: '#120d0b', roughness: 1, vertexColors: true }), { key: 'plain', ...SUNLIT }),
}

// Triplanar strata: the bands run level through every spire, whatever its UVs.
function rock() {
  return desertMaterial(new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.95, metalness: 0, vertexColors: true }), {
    key: 'rock',
    uniforms: { uTerrain: terrainMap, uRC: { value: tex('rock_color.webp', true) }, uRN: { value: tex('rock_normal.webp', false) } },
    fragmentHead: `${MAP_GLSL}\nuniform sampler2D uRC, uRN;\nvec3 rN;`,
    color: /* glsl */ `
  vec3 rn0 = normalize(vWN); vec3 bw = pow(abs(rn0), vec3(5.0)); bw /= bw.x + bw.y + bw.z;
  vec3 q = vWP / 6.0;
  vec3 cx = texture2D(uRC, q.zy).rgb, cy = texture2D(uRC, q.xz).rgb, cz = texture2D(uRC, q.xy).rgb;
  vec3 far = texture2D(uRC, vec2(q.x + q.z, q.y) * 0.21).rgb;
  vec3 rc = (cx * bw.x + cy * bw.y + cz * bw.z) * mix(vec3(1.0), far * 2.1, 0.45);
  rc = mix(vec3(dot(rc, vec3(0.3, 0.55, 0.15))), rc, 0.68) * vec3(0.98, 0.90, 0.84); // sun-bleached
  // wind-blown sand collects on every ledge and climbs the foot
  float ledge = smoothstep(0.62, 0.9, rn0.y) * 0.75;
  float foot = 1.0 - smoothstep(0.0, 3.2, vWP.y - texture2D(uTerrain, terrainUv(vWP.xz)).r);
  rc = mix(rc, vec3(0.64, 0.35, 0.165), max(ledge, foot * 0.6));
  diffuseColor.rgb = rc * vColor.rgb;
  vec3 nx = texture2D(uRN, q.zy).xyz * 2.0 - 1.0, ny = texture2D(uRN, q.xz).xyz * 2.0 - 1.0, nz = texture2D(uRN, q.xy).xyz * 2.0 - 1.0;
  rN = normalize(rn0 + 1.25 * (vec3(0.0, nx.y, nx.x) * bw.x + vec3(ny.x, 0.0, ny.y) * bw.y + vec3(nz.x, nz.y, 0.0) * bw.z));`,
    normal: 'normal = normalize((viewMatrix * vec4(rN, 0.0)).xyz);',
    direct: SUNLIT.direct,
    emissive: BOUNCE,
  })
}

const lib = new Map<string, THREE.Material>()
export function material(name: string): THREE.Material {
  const key = name.replace(/\.\d+$/, '')
  let m = lib.get(key)
  if (!m) {
    const f = make[key] ?? (key.startsWith('rock') ? make.prop_rock : null)
    if (!f) { if (import.meta.env.DEV) console.warn(`no material for "${name}"`); return lib.get('sandstone_plain') ?? material('sandstone_plain') }
    m = f()
    lib.set(key, m)
  }
  return m
}
