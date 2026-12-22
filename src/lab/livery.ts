import * as THREE from 'three'
import type { ShipModel } from '../config/shipModel'
import { DecalGeometry } from 'three/examples/jsm/geometries/DecalGeometry.js'

// Aerospace livery for stealth_starship.glb, painted in the shader from body-space position: the GLB is one mesh with
// an atlas UV layout, so bands can't be painted per part. Body space: x across (wings at |x| 1.5-3.7), y up (0-2),
// z nose -3.7 to tail +3.7. The shape figures below were measured on this model; re-measure if the model changes.
//
// Leading edge of the wing/forebody, z at each |x| (0.25 m steps from a top-down vertex scan).
const LE: [number, number][] = [[0, -3.7], [0.5, -2.1], [0.75, -1.15], [1.25, -0.8], [1.75, -0.09], [2.25, 0.49], [2.5, 0.99], [3.6, 1.2]]
const leGlsl = `float zLE(float ax){
  ${LE.slice(1).map(([x, z], i) => `if (ax < ${x.toFixed(2)}) return mix(${LE[i][1].toFixed(2)}, ${z.toFixed(2)}, (ax - ${LE[i][0].toFixed(2)}) / ${(x - LE[i][0]).toFixed(2)});`).join('\n  ')}
  return ${LE[LE.length - 1][1].toFixed(2)};
}`

// sRGB hex -> linear, for colours mixed inside the shader.
const lin = (hex: string) => new THREE.Color(hex).toArray().map((v) => v.toFixed(4)).join(', ')

export type LiveryUniforms = ReturnType<typeof liveryUniforms>
export const liveryUniforms = () => ({
  uMode: { value: 0 }, // 0 = obsidian-titanium finish, 1 = armour livery
  uArmour: { value: new THREE.Vector3() },
  uGlow: { value: new THREE.Vector3() },
  uHot: { value: new THREE.Vector3() },
  uCanopy: { value: new THREE.Vector3() },
  uTime: { value: 0 },
  uThr: { value: 0.12 },
})

// The armour livery (src/config/shipLiveries.ts) is the crimson skin's layout with its colours as uniforms, so every
// livery shares one program and switching is a uniform lerp: no recompile, no reload.
const armourGlsl = `
  // read the GLB's metal/rough maps before they are overwritten: glass is metallic and smooth
  float aCanopy = smoothstep(0.55, 0.85, metalnessFactor) * (1.0 - smoothstep(0.15, 0.42, roughnessFactor));
  float sx = vB.x, ax = abs(sx), z = vB.z;
  vec3 sn = normalize(vBN);
  float topMask = smoothstep(-0.08, 0.3, sn.y);
  float bellyMask = smoothstep(0.05, -0.35, sn.y);
  float sweep = z - ax * 0.92;
  float diagA = z * 0.72 + ax * 0.68;
  float diagB = z * 0.48 - ax * 0.88;
  float weave = sin(sx * 165.0 + z * 165.0) * sin(sx * 165.0 - z * 165.0);
  float brush = 0.5 + 0.5 * sin(sx * 280.0 + sin(z * 16.0) * 1.4);
  vec2 plateCoord = vec2(ax * 1.9, sweep * 1.2);
  vec2 plateF = fract(plateCoord);
  float plateRnd = shipHash(floor(plateCoord));
  float aSeam = 1.0 - smoothstep(0.01, 0.032, min(min(plateF.x, 1.0 - plateF.x), min(plateF.y, 1.0 - plateF.y)));

  float armWing = smoothstep(1.92, 1.98, ax) * smoothstep(-1.55, -1.48, diagB) * (1.0 - smoothstep(0.65, 0.72, diagB));
  float armLead = smoothstep(-2.45, -2.38, sweep) * (1.0 - smoothstep(-1.62, -1.55, sweep)) * smoothstep(0.45, 0.75, ax);
  float armBridge = (1.0 - smoothstep(0.62, 0.68, ax)) * smoothstep(-2.2, -2.1, z) * (1.0 - smoothstep(-0.45, -0.38, z)) * smoothstep(0.1, 0.25, sn.y);
  float armAft = smoothstep(0.85, 0.92, ax) * (1.0 - smoothstep(1.65, 1.72, ax)) * smoothstep(1.7, 1.78, z) * (1.0 - smoothstep(3.05, 3.12, z));
  float armMask = clamp(max(max(armWing, armLead), max(armBridge, armAft)), 0.0, 1.0);

  float chromeFacet = smoothstep(0.12, 0.16, diagA) * (1.0 - smoothstep(0.75, 0.79, diagA)) * (1.0 - armMask);
  float chromeSpine = (1.0 - smoothstep(0.28, 0.36, ax)) * smoothstep(0.25, 0.55, sn.y) * smoothstep(-0.4, 0.1, z) * (1.0 - smoothstep(2.4, 2.75, z));
  float chromeShoulder = smoothstep(0.48, 0.56, ax) * (1.0 - smoothstep(0.82, 0.9, ax)) * smoothstep(0.22, 0.45, sn.y) * smoothstep(-1.2, -0.5, z);
  float chromeMask = clamp(max(chromeFacet, max(chromeSpine, chromeShoulder)), 0.0, 1.0) * (1.0 - armMask);

  float stripeA = smoothstep(0.04, 0.014, abs(ax - 0.44)) * smoothstep(-2.4, -1.8, z) * (1.0 - smoothstep(2.4, 2.8, z)) * topMask;
  float stripeB = smoothstep(0.038, 0.012, abs(sweep + 1.48)) * smoothstep(0.6, 0.85, ax) * (1.0 - smoothstep(2.85, 3.1, ax)) * topMask;
  float stripeMask = clamp(max(stripeA, stripeB), 0.0, 1.0);

  vec3 obsidian = vec3(0.024, 0.027, 0.035) + vec3(0.006) * plateRnd + vec3(0.005) * weave;
  vec3 armour = uArmour + uArmour * vec3(0.136, 0.25, 0.21) * plateRnd;
  vec3 brushedChrome = vec3(0.68, 0.73, 0.80) + vec3(0.06) * plateRnd + vec3(0.04) * brush;
  aCol = mix(obsidian, brushedChrome, chromeMask);
  aCol = mix(aCol, armour, armMask);
  aCol = mix(aCol, vec3(0.92, 0.95, 1.0), stripeMask);
  aCol *= 1.0 - aSeam * 0.65;

  aRough = mix(0.24 + 0.06 * plateRnd - 0.04 * weave, 0.15 + 0.05 * brush, chromeMask);
  aRough = mix(aRough, 0.17, armMask);
  aRough = mix(aRough, 0.12, stripeMask);
  aRough = clamp(aRough + aSeam * 0.35 + bellyMask * 0.06, 0.06, 0.82);
  aMetal = mix(0.75, 0.96, chromeMask);
  aMetal = mix(aMetal, 0.88, armMask);
  aMetal = mix(aMetal, 0.3, stripeMask);

  aCol = mix(aCol, uCanopy, aCanopy);
  aRough = mix(aRough, 0.035, aCanopy);
  aMetal = mix(aMetal, 0.98, aCanopy);
  lvCanopy = aCanopy;
`

const glowGlsl = `
if (uMode > 0.001) {
  float eAx = abs(vB.x), eZ = vB.z;
  vec3 eN = normalize(vBN);
  float eTop = smoothstep(-0.08, 0.3, eN.y);
  float eBelly = smoothstep(0.05, -0.35, eN.y);
  float eSweep = eZ - eAx * 0.92;
  float leadNeon = smoothstep(0.058, 0.014, abs(eSweep + 2.38)) * smoothstep(0.28, 0.65, eAx) * (1.0 - smoothstep(3.35, 3.65, eAx));
  float pulseWave = 0.62 + 0.38 * sin(eZ * 4.8 - uTime * 6.5);
  float spineNeon = smoothstep(0.042, 0.01, abs(eAx - 0.25)) * smoothstep(-1.3, -0.8, eZ) * (1.0 - smoothstep(3.0, 3.35, eZ)) * eTop * pulseWave;
  float circuitNeon = smoothstep(0.038, 0.009, abs(eSweep + 0.88)) * smoothstep(0.75, 1.05, eAx) * (1.0 - smoothstep(2.85, 3.15, eAx)) * eTop;
  float outerChevron = smoothstep(0.034, 0.008, abs(eZ - 1.95 - (eAx - 1.8) * 0.55)) * smoothstep(1.65, 1.95, eAx) * (1.0 - smoothstep(3.0, 3.25, eAx)) * eTop;
  float wingtipNeon = smoothstep(2.92, 3.10, eAx) * (1.0 - smoothstep(0.03, 0.07, abs(eN.y))) * smoothstep(0.45, 0.85, eZ) * (1.0 - smoothstep(2.9, 3.25, eZ));
  float cowlGrille = 0.5 + 0.5 * sin(eAx * 42.0);
  float aftVents = smoothstep(2.45, 2.62, eZ) * (1.0 - smoothstep(3.32, 3.52, eZ)) * smoothstep(0.25, 0.42, eAx) * (1.0 - smoothstep(1.58, 1.75, eAx)) * smoothstep(0.1, 0.45, eN.y) * smoothstep(0.55, 0.88, cowlGrille);
  float bellyNeon = smoothstep(0.048, 0.012, abs(eAx - 0.68)) * smoothstep(-1.8, -1.2, eZ) * (1.0 - smoothstep(2.4, 2.8, eZ)) * eBelly;
  float bellyCross = smoothstep(0.04, 0.01, abs(eSweep + 1.55)) * smoothstep(0.55, 0.85, eAx) * (1.0 - smoothstep(2.5, 2.8, eAx)) * eBelly;
  float thrBoost = 1.0 + min(uThr, 2.4) * 0.85;
  float breath = 0.88 + 0.12 * sin(uTime * 2.8);
  float neonMask = clamp(leadNeon * 1.25 + spineNeon * 1.3 + circuitNeon * 1.05 + outerChevron * 1.1 + wingtipNeon * 1.4 + bellyNeon * 1.2 + bellyCross * 1.0, 0.0, 2.0);
  totalEmissiveRadiance += uMode * (1.0 - lvCanopy) * thrBoost * (uGlow * neonMask * breath + uHot * aftVents * 1.35);
}
`

export function applyLivery(mat: THREE.MeshPhysicalMaterial, toBody: THREE.Matrix4, u: LiveryUniforms) {
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u, { uToBody: { value: toBody } })
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nuniform mat4 uToBody; varying vec3 vB; varying vec3 vBN;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvB = (uToBody * vec4(position, 1.0)).xyz; vBN = normalize(mat3(uToBody) * objectNormal);')
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
varying vec3 vB; varying vec3 vBN;
uniform float uMode; uniform vec3 uArmour; uniform vec3 uGlow; uniform vec3 uHot; uniform vec3 uCanopy; uniform float uTime; uniform float uThr;
${leGlsl}
float hair(float v, float w){ return 1.0 - smoothstep(0.0, w, abs(v)); }
float shipHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }`)
      .replace('#include <metalnessmap_fragment>', `#include <metalnessmap_fragment>
float lvCanopy = 0.0;
{
  vec3 aCol = vec3(0.0); float aRough = 0.0, aMetal = 0.0;
  if (uMode > 0.001) {${armourGlsl}}
  lvCanopy *= uMode;
  float ax = abs(vB.x);
  float up = smoothstep(0.3, 0.7, vBN.y);
  float d = dot(diffuseColor.rgb, vec3(0.3333));
  float detail = clamp(d / 0.0097, 0.45, 1.9);              // keep the model's painted grime, normalised
  vec3 col = vec3(${lin('#12151C')}) * detail;
  float rough = 0.46, metal = 0.78; // satin: glossier reads as chrome at the hub camera's grazing angle

  // panel seams: a body-space grid that roughens and darkens slightly, so light breaks across the plates
  float seam = max(hair(fract(vB.z * 1.35 + 0.5) - 0.5, 0.012), hair(fract(ax * 1.35) - 0.5, 0.012)) * up;
  col *= 1.0 - 0.45 * seam; rough += 0.22 * seam;

  float le = vB.z - zLE(ax);
  float wing = smoothstep(1.55, 1.8, ax);
  // ceramic white leading-edge band and a fairing chevron behind it; brushed titanium hairlines between
  float white = wing * up * smoothstep(0.02, 0.05, le) * (1.0 - smoothstep(0.24, 0.27, le));
  float silver = wing * up * (hair(le - 0.31, 0.012) + hair(le - 0.36, 0.008));
  // dorsal spine: titanium-silver trim down the centreline behind the canopy
  silver += hair(ax - 0.0, 0.07) * up * step(-0.2, vB.z) * step(vB.z, 2.3) * step(1.25, vB.y);
  // canopy: smoked obsidian glass on the forward ridge
  float glass = up * step(ax, 0.42) * smoothstep(-2.7, -2.5, vB.z) * (1.0 - smoothstep(-0.5, -0.3, vB.z)) * step(1.22, vB.y);
  // engine block and cowlings: raw machined titanium
  float cowl = smoothstep(2.25, 2.4, vB.z) * step(ax, 1.6);

  col = mix(col, vec3(${lin('#606A7A')}) * clamp(detail, 0.7, 1.3), cowl); rough = mix(rough, 0.34, cowl); metal = mix(metal, 0.92, cowl);
  col = mix(col, vec3(${lin('#BAC4D2')}), clamp(silver, 0.0, 1.0)); rough = mix(rough, 0.24, clamp(silver, 0.0, 1.0)); metal = mix(metal, 0.9, clamp(silver, 0.0, 1.0));
  col = mix(col, vec3(${lin('#EAEFF6')}), white); rough = mix(rough, 0.5, white); metal = mix(metal, 0.05, white);
  col = mix(col, vec3(${lin('#090D14')}), glass); rough = mix(rough, 0.08, glass); metal = mix(metal, 0.96, glass);
  diffuseColor.rgb = mix(col, aCol, uMode);
  roughnessFactor = mix(rough, aRough, uMode);
  metalnessFactor = mix(metal, aMetal, uMode);
}`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n${glowGlsl}`)
      // the armour livery's clearcoat fades in with it; the obsidian finish has none
      .replace('#include <lights_physical_fragment>', `#include <lights_physical_fragment>
#ifdef USE_CLEARCOAT
  material.clearcoat *= uMode;
#endif`)
  }
  mat.customProgramCacheKey = () => 'tekron-livery-2'
  mat.needsUpdate = true
}

// "TEKRON" stencil and a small serial, drawn once the display face is ready (Michroma, loaded by the page CSS).
function stencil(lines: { text: string; size: number; y: number; track: number }[], w: number, h: number, plate = false) {
  const c = document.createElement('canvas')
  c.width = w; c.height = h
  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.anisotropy = 8
  const draw = () => {
    const x = c.getContext('2d')!
    x.clearRect(0, 0, w, h)
    if (plate) { // dark gunmetal cut-out panel with a hairline frame, so the stencil reads over any livery band
      x.fillStyle = 'rgba(12, 15, 21, 0.94)'
      x.fillRect(0, 0, w, h)
      x.strokeStyle = 'rgba(234, 239, 246, 0.55)'
      x.lineWidth = 3
      x.strokeRect(10, 10, w - 20, h - 20)
    }
    x.fillStyle = '#fff'
    x.textBaseline = 'middle'
    x.textAlign = 'center'
    for (const l of lines) {
      let size = l.size
      const set = () => { x.font = `400 ${size}px Michroma, sans-serif`; x.letterSpacing = `${l.track * size / l.size}px` }
      set()
      while (x.measureText(l.text).width > w * (plate ? 0.86 : 0.96) && size > 8) { size -= 2; set() } // fit the plate
      x.fillText(l.text, w / 2, l.y)
    }
    tex.needsUpdate = true
  }
  draw()
  void document.fonts.load('400 64px Michroma').then(draw)
  return tex
}

const decalMat = (map: THREE.Texture) => new THREE.MeshStandardMaterial({
  map, color: '#eaeff6', roughness: 0.48, metalness: 0.08, transparent: true, depthWrite: false,
  polygonOffset: true, polygonOffsetFactor: -4,
})

// Projects a marking onto the hull at the surface found from `from` along `dir`, its text running along `run`. Up is
// normal x run, so it reads the right way round from the hub camera on the ship's right (+x) side; never mirrored.
function mark(meshes: THREE.Mesh[], from: THREE.Vector3, dir: THREE.Vector3, run: THREE.Vector3, size: THREE.Vector3, map: THREE.Texture) {
  const hit = new THREE.Raycaster(from, dir.normalize()).intersectObjects(meshes, false)[0]
  if (!hit?.face) return []
  const n = hit.face.normal.clone().transformDirection(hit.object.matrixWorld)
  const t = run.clone().projectOnPlane(n).normalize()
  const b = new THREE.Vector3().crossVectors(n, t)
  const rot = new THREE.Euler().setFromRotationMatrix(new THREE.Matrix4().makeBasis(t, b, n))
  const mat = decalMat(map)
  // a hull split by material needs the marking cut from every part it crosses
  return meshes.map((mesh) => facing(new DecalGeometry(mesh, hit.point, rot, size), n))
    .filter((g) => g.getAttribute('position').count > 0)
    .map((g) => { const m = new THREE.Mesh(g, mat); m.renderOrder = 1; return m })
}

// Keep only triangles facing the projector, so a marking can never print mirrored onto a far surface.
function facing(g: THREE.BufferGeometry, n: THREE.Vector3) {
  const p = g.getAttribute('position'), uv = g.getAttribute('uv'), nn = g.getAttribute('normal')
  const keep: number[] = []
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3()
  for (let i = 0; i < p.count; i += 3) {
    a.fromBufferAttribute(p, i); b.fromBufferAttribute(p, i + 1); c.fromBufferAttribute(p, i + 2)
    if (b.sub(a).cross(c.sub(a)).normalize().dot(n) > 0.2) keep.push(i, i + 1, i + 2)
  }
  const out = new THREE.BufferGeometry()
  for (const [k, attr, size] of [['position', p, 3], ['uv', uv, 2], ['normal', nn, 3]] as const) {
    const arr = new Float32Array(keep.length * size)
    keep.forEach((v, j) => { for (let s = 0; s < size; s++) arr[j * size + s] = (attr.array as Float32Array)[v * size + s] })
    out.setAttribute(k, new THREE.BufferAttribute(arr, size))
  }
  g.dispose()
  return out
}

// Built while the model sits at the body origin, so the decal geometry lands in body space and rides the hull.
export function markings(meshes: THREE.Mesh[], { marks: at, flankPlate }: ShipModel) {
  const wing = stencil([{ text: 'TEKRON', size: 150, y: 112, track: 26 }, { text: 'TK-3.0  //  03', size: 34, y: 212, track: 14 }], 1024, 260, true)
  const flank = stencil([{ text: 'TEKRON // 3.0', size: 64, y: 64, track: 12 }], 1024, 128, flankPlate)
  const v = (p: [number, number, number]) => new THREE.Vector3(...p)
  return [
    // wing: a gunmetal plate on the flat skin of the right wing, reading tail to nose
    ...at.wing.flatMap((w) => mark(meshes, v(w.from), v([0, -1, 0]), v([0, 0, -1]), v(w.size), wing)),
    // flank: along the right side of the forebody, tail to nose
    ...at.flank.flatMap((f) => mark(meshes, v(f.from), v([-1, 0, 0]), v([0, 0, -1]), v(f.size), flank)),
  ]
}
