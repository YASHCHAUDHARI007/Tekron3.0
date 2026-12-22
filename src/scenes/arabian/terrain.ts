import { ARABIAN_EVENTS } from '../../data/arabianEvents'

// One height function for everything: the dune mesh, the baked shadow map, palace plateaus, prop placement and the
// carpet's ground clearance. Pure maths, no three.js, so the worker can import it.

export const CENTER = { x: 0, z: -110 } // middle of the playable square
export const HALF = 425 // playable half-size (850 m across)
export const LANDING = { x: 11, z: 13 } // the starship's sand plateau, behind the traveller
// Low sun ahead and to the left: rakes the dunes and lights the palace fronts at a grazing angle.
export const SUN = (() => {
  const az = (-97 * Math.PI) / 180, el = (13 * Math.PI) / 180 // azimuth clockwise from -Z
  return { x: Math.sin(az) * Math.cos(el), y: Math.sin(el), z: -Math.cos(az) * Math.cos(el) }
})()

const P = new Uint8Array(512)
{
  let s = 850 // fixed seed: the same desert for everyone
  const rnd = () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646
  const a = Array.from({ length: 256 }, (_, i) => i)
  for (let i = 255; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]] }
  for (let i = 0; i < 512; i++) P[i] = a[i & 255]
}
const G = Array.from({ length: 16 }, (_, i) => [Math.cos((i / 16) * Math.PI * 2), Math.sin((i / 16) * Math.PI * 2)])

// gradient noise, about -0.7..0.7
export function noise(x: number, y: number) {
  const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi
  const u = fx * fx * fx * (fx * (fx * 6 - 15) + 10), v = fy * fy * fy * (fy * (fy * 6 - 15) + 10)
  const X = xi & 255, Y = yi & 255
  const g = (ix: number, iy: number, dx: number, dy: number) => { const h = G[P[P[(X + ix) & 255] + ((Y + iy) & 255)] & 15]; return h[0] * dx + h[1] * dy }
  const a = g(0, 0, fx, fy), b = g(1, 0, fx - 1, fy), c = g(0, 1, fx, fy - 1), d = g(1, 1, fx - 1, fy - 1)
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v
}
const smooth = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t) }

// Barchan profile over one wavelength: a long convex windward climb, a sharp crest, a short steep slip face.
const CREST = 0.72
function barchan(p: number) {
  const f = p - Math.floor(p)
  if (f < CREST) { const t = f / CREST; return t * t * (2.1 - 1.1 * t) }
  const t = (f - CREST) / (1 - CREST)
  return (1 - t) * (1 - t) * (1 + 0.9 * t)
}
// one dune train: crests lie across the wind, wander with low noise and swell and die along their length
function train(x: number, z: number, wind: number, len: number, wander: number, seed: number) {
  const c = Math.cos(wind), s = Math.sin(wind)
  const along = x * c + z * s, across = -x * s + z * c
  const warp = noise(across / (len * 2.1) + seed, along / (len * 5) + seed) * wander + noise(across / (len * 0.8) - seed, along / (len * 2.4)) * wander * 0.28
  const swell = smooth(-0.42, 0.4, noise(along / (len * 2.6) + seed * 3.1, across / (len * 1.9) - seed * 1.7))
  return barchan(along / len + warp) * (0.18 + 0.82 * swell)
}

function dunes(x: number, z: number) {
  let h = noise(x / 310 + 7.3, z / 310 - 2.1) * 15
  h += train(x, z, 0.42, 118, 1.5, 2.7) * 13.5
  h += train(x, z, 0.12, 47, 1.25, 9.1) * 3.6 * smooth(-0.3, 0.35, noise(x / 160 - 4, z / 160))
  h += noise(x / 21, z / 21) * 0.55
  // eroded ranges ring the basin, far enough out to sit in the haze
  const r = Math.hypot(x - CENTER.x, z - CENTER.z)
  if (r > 640) {
    const k = smooth(640, 1700, r)
    let a = 1, f = 1 / 760, ridge = 0
    for (let i = 0; i < 4; i++) { ridge += (1 - Math.min(1, Math.abs(noise(x * f + i * 17.7, z * f - i * 9.2)) * 2.3)) * a; a *= 0.42; f *= 2.1 }
    // worn plateaus: the tops are planed off, so the skyline steps instead of spiking
    ridge /= 1.7
    const mesa = smooth(0.42, 0.62, ridge) * 0.6 + ridge * 0.55
    h += k * (10 + mesa * 125)
  }
  return h
}

type Pad = { x: number; z: number; r: number; blend: number; h: number }
// Palaces stand on broad rises so they crown the dunes instead of sinking behind them.
const PADS: Pad[] = [
  { x: 2, z: 3, r: 24, blend: 48, h: 0 },
  ...ARABIAN_EVENTS.map((e, i) => ({ x: e.x, z: e.z, r: 58, blend: 78, h: [13, 16, 14][i] })),
]

export function getTerrainHeight(x: number, z: number) {
  let h = dunes(x, z)
  for (const p of PADS) {
    const d = Math.hypot(x - p.x, z - p.z)
    if (d >= p.r + p.blend) continue
    const k = 1 - smooth(p.r, p.r + p.blend, d)
    // a flattened pad keeps a breath of relief, so it still reads as sand
    h += (p.h + (p.h ? 0 : noise(x / 9, z / 9) * 0.16 + noise(x / 26, z / 26) * 0.35) - h) * k
  }
  return h
}

// ---- grids shared by the worker and the mesh ----
export const MAP = 1024 // baked map resolution over the playable square
const INNER = 2.2 // vertex spacing inside the square
// Axis positions: uniform inside the square, stretching geometrically out to the ranges.
export function axis(center: number) {
  const n = Math.round((HALF * 2) / INNER)
  const mid = Array.from({ length: n + 1 }, (_, i) => -HALF + (i * HALF * 2) / n)
  const out: number[] = []
  for (let d = INNER, x = HALF; x < 3000;) { d = Math.min(d * 1.09, 46); x += d; out.push(x) }
  return Float32Array.from([...out.map((v) => -v).reverse(), ...mid, ...out].map((v) => v + center))
}

export type Baked = { xs: Float32Array; zs: Float32Array; heights: Float32Array; normals: Float32Array; map: Float32Array }

export function bake(): Baked {
  const xs = axis(CENTER.x), zs = axis(CENTER.z)
  const nx = xs.length, nz = zs.length
  const heights = new Float32Array(nx * nz), normals = new Float32Array(nx * nz * 3)
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) heights[j * nx + i] = getTerrainHeight(xs[i], zs[j])
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    const a = Math.max(0, i - 1), b = Math.min(nx - 1, i + 1), c = Math.max(0, j - 1), d = Math.min(nz - 1, j + 1)
    const sx = (heights[j * nx + b] - heights[j * nx + a]) / (xs[b] - xs[a]), sz = (heights[d * nx + i] - heights[c * nx + i]) / (zs[d] - zs[c])
    const l = 1 / Math.hypot(sx, 1, sz)
    normals.set([-sx * l, l, -sz * l], (j * nx + i) * 3)
  }
  // map texel: height, sun visibility, slope x, slope z
  const n = MAP, cell = (HALF * 2) / n, H = new Float32Array(n * n), map = new Float32Array(n * n * 4)
  const X = (i: number) => CENTER.x - HALF + (i + 0.5) * cell, Z = (j: number) => CENTER.z - HALF + (j + 0.5) * cell
  let top = -Infinity
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const h = getTerrainHeight(X(i), Z(j)); H[j * n + i] = h; if (h > top) top = h }
  const flat = Math.hypot(SUN.x, SUN.z), dx = SUN.x / flat, dz = SUN.z / flat, rise = SUN.y / flat
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const h0 = H[j * n + i]
    // march toward the sun; the closest miss over distance gives a penumbra that softens with throw
    let vis = 1
    for (let s = 1.5; s < 260; s *= 1.09) {
      const y = h0 + 0.05 + s * cell * rise
      if (y > top) break
      const u = i + dx * s, v = j + dz * s, iu = Math.floor(u), iv = Math.floor(v)
      if (iu < 0 || iv < 0 || iu >= n - 1 || iv >= n - 1) break
      const fu = u - iu, fv = v - iv, k = iv * n + iu
      const g = (H[k] * (1 - fu) + H[k + 1] * fu) * (1 - fv) + (H[k + n] * (1 - fu) + H[k + n + 1] * fu) * fv
      vis = Math.min(vis, 0.5 + ((y - g) / (s * cell)) * 14)
      if (vis <= 0) { vis = 0; break }
    }
    const a = Math.max(0, i - 1), b = Math.min(n - 1, i + 1), c = Math.max(0, j - 1), d = Math.min(n - 1, j + 1)
    const o = (j * n + i) * 4
    map[o] = h0; map[o + 1] = vis
    map[o + 2] = (H[j * n + b] - H[j * n + a]) / ((b - a) * cell)
    map[o + 3] = (H[d * n + i] - H[c * n + i]) / ((d - c) * cell)
  }
  return { xs, zs, heights, normals, map }
}
