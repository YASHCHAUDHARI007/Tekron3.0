// One-time: assets/chitrangda/chitrangda-sheet.webp -> chitrangda-clean.png (white background to alpha).
// Flood-fills near-white from the outer border only, so white clothing inside the figure stays opaque.
// Usage: node scripts/chitrangda-sprite.mjs [preview.png]   (needs ImageMagick `magick`)
import { execFileSync } from 'node:child_process'
import { readFileSync, unlinkSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const W = 1728, H = 576, FRAMES = 3, FW = W / FRAMES
const src = 'assets/chitrangda/chitrangda-sheet.webp', out = 'assets/chitrangda/chitrangda-clean.png'
const raw = join(tmpdir(), 'chit.rgba')
execFileSync('magick', [src, '-depth', '8', `rgba:${raw}`])
const px = readFileSync(raw)
unlinkSync(raw)

const white = (i) => px[i] > 240 && px[i + 1] > 240 && px[i + 2] > 240 && Math.max(px[i], px[i + 1], px[i + 2]) - Math.min(px[i], px[i + 1], px[i + 2]) < 20

// Horizontal extent of the figure (non-white pixels) per frame; bottom seeds stay outside it.
const ext = Array.from({ length: FRAMES }, () => [Infinity, -Infinity])
for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
  if (!white((y * W + x) * 4)) { const f = Math.floor(x / FW); ext[f][0] = Math.min(ext[f][0], x); ext[f][1] = Math.max(ext[f][1], x) }
}

const bg = new Uint8Array(W * H)
const q = []
const seed = (x, y) => { const p = y * W + x; if (!bg[p] && white(p * 4)) { bg[p] = 1; q.push(p) } }
for (let x = 0; x < W; x++) {
  seed(x, 0)
  const [lo, hi] = ext[Math.floor(x / FW)]
  if (x < lo || x > hi) seed(x, H - 1)
}
for (let y = 0; y < H; y++) { seed(0, y); seed(W - 1, y) }
for (let h = 0; h < q.length; h++) {
  const p = q[h], x = p % W, y = (p / W) | 0
  if (x > 0) seed(x - 1, y)
  if (x < W - 1) seed(x + 1, y)
  if (y > 0) seed(x, y - 1)
  if (y < H - 1) seed(x, y + 1)
}

// Enclosed pure-white pockets between hair locks (above the crop top, outside the face) are background too.
const seen = new Uint8Array(W * H)
const pure = (n) => px[n * 4] >= 244 && px[n * 4 + 1] >= 244 && px[n * 4 + 2] >= 244
for (let s0 = 0; s0 < W * 245; s0++) {
  if (bg[s0] || seen[s0] || !pure(s0)) continue
  const comp = [s0]; seen[s0] = 1
  let sx = 0, ok = true
  for (let h = 0; h < comp.length && ok; h++) {
    const p = comp[h], x = p % W, y = (p / W) | 0
    sx += x
    if (comp.length > 800 || y >= 275) { ok = false; break }
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      if (x + dx < 0 || x + dx >= W) continue
      const n = (y + dy) * W + x + dx
      if (n < 0 || seen[n] || bg[n] || !pure(n)) continue
      seen[n] = 1; comp.push(n)
    }
  }
  const lx = (sx / comp.length) % FW
  if (ok && (lx < 210 || lx > 345)) for (const p of comp) bg[p] = 1
}

// Feather: 2px ring around removed background, alpha from how white the pixel is.
const alpha = new Float32Array(W * H).fill(1)
let ring = []
for (let p = 0; p < W * H; p++) if (bg[p]) { alpha[p] = 0; ring.push(p) }
for (const strength of [0.9, 0.5]) {
  const next = []
  for (const p of ring) {
    const x = p % W, y = (p / W) | 0
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx, ny = y + dy
      if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue
      const n = ny * W + nx
      if (alpha[n] !== 1 || bg[n]) continue
      const m = Math.min(px[n * 4], px[n * 4 + 1], px[n * 4 + 2])
      const w = Math.max(0, Math.min(1, (m - 200) / 55))
      alpha[n] = 1 - w * strength
      next.push(n)
    }
  }
  ring = next
}
for (let p = 0; p < W * H; p++) px[p * 4 + 3] = Math.round(alpha[p] * 255)

writeRaw()
function writeRaw() {
  const tmp = join(tmpdir(), 'chit-out.rgba')
  import('node:fs').then(({ writeFileSync }) => {
    writeFileSync(tmp, px)
    execFileSync('magick', ['-size', `${W}x${H}`, '-depth', '8', `rgba:${tmp}`, out])
    unlinkSync(tmp)
    if (process.argv[2]) execFileSync('magick', ['-size', `${W}x${H}`, 'xc:#10133a', out, '-composite', process.argv[2]])
    console.log('wrote', out)
  })
}
