import * as THREE from 'three'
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

export function applyLivery(mat: THREE.MeshStandardMaterial, toBody: THREE.Matrix4) {
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uToBody = { value: toBody }
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nuniform mat4 uToBody; varying vec3 vB; varying vec3 vBN;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvB = (uToBody * vec4(position, 1.0)).xyz; vBN = normalize(mat3(uToBody) * objectNormal);')
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vB; varying vec3 vBN;\n${leGlsl}
float hair(float v, float w){ return 1.0 - smoothstep(0.0, w, abs(v)); }`)
      .replace('#include <metalnessmap_fragment>', `#include <metalnessmap_fragment>
{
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
  diffuseColor.rgb = col;
  roughnessFactor = rough;
  metalnessFactor = metal;
}`)
  }
  mat.customProgramCacheKey = () => 'tekron-livery'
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
function mark(mesh: THREE.Mesh, from: THREE.Vector3, dir: THREE.Vector3, run: THREE.Vector3, size: THREE.Vector3, map: THREE.Texture) {
  const hit = new THREE.Raycaster(from, dir.normalize()).intersectObject(mesh, false)[0]
  if (!hit?.face) return null
  const n = hit.face.normal.clone().transformDirection(mesh.matrixWorld)
  const t = run.clone().projectOnPlane(n).normalize()
  const b = new THREE.Vector3().crossVectors(n, t)
  const rot = new THREE.Euler().setFromRotationMatrix(new THREE.Matrix4().makeBasis(t, b, n))
  const m = new THREE.Mesh(facing(new DecalGeometry(mesh, hit.point, rot, size), n), decalMat(map))
  m.renderOrder = 1
  return m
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
export function markings(mesh: THREE.Mesh) {
  mesh.updateWorldMatrix(true, false)
  const out: THREE.Mesh[] = []
  const wing = stencil([{ text: 'TEKRON', size: 150, y: 112, track: 26 }, { text: 'TK-3.0  //  03', size: 34, y: 212, track: 14 }], 1024, 260, true)
  const flank = stencil([{ text: 'TEKRON // 3.0', size: 64, y: 64, track: 12 }], 1024, 128)
  // wing: a gunmetal plate on the flat aft skin of the right wing (a crease runs ahead of it), reading tail to nose
  const a = mark(mesh, new THREE.Vector3(2.55, 4, 2.12), new THREE.Vector3(0, -1, 0), new THREE.Vector3(0, 0, -1), new THREE.Vector3(1.08, 0.27, 1.1), wing)
  // flank: along the right side of the forebody, tail to nose
  const b = mark(mesh, new THREE.Vector3(5, 1.05, -1.55), new THREE.Vector3(-1, 0, 0), new THREE.Vector3(0, 0, -1), new THREE.Vector3(1.3, 0.16, 0.32), flank)
  for (const m of [a, b]) if (m) out.push(m)
  return out
}
