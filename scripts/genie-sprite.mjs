// assets/genie/genie-raw.png -> public/images/genie-sprite.png (full body) and genie-avatar.png (256 px launcher).
// The black backdrop is flood-filled from the outer border only, so his black hair, beard and outlines stay solid.
// Usage: node scripts/genie-sprite.mjs [preview.png]   (needs ImageMagick `magick`)
import { execFileSync } from 'node:child_process'

const SRC = 'assets/genie/genie-raw.png', SPRITE = 'public/images/genie-sprite.png', AVATAR = 'public/images/genie-avatar.png'
const magick = (args, input) => execFileSync('magick', args, { input, maxBuffer: 1 << 26 })
const [W, H] = magick(['identify', '-format', '%w %h', SRC]).toString().split(' ').map(Number)
const px = magick([SRC, '-depth', '8', 'rgba:-']) // the blank two thirds on the right are already transparent
const lum = (d, i) => Math.max(d[i], d[i + 1], d[i + 2])

const bg = new Uint8Array(W * H), q = []
const dark = (p) => px[p * 4 + 3] < 128 || lum(px, p * 4) <= 18
const seed = (x, y) => { const p = y * W + x; if (x >= 0 && y >= 0 && x < W && y < H && !bg[p] && dark(p)) { bg[p] = 1; q.push(p) } }
for (let x = 0; x < W; x++) { seed(x, 0); seed(x, H - 1) }
for (let y = 0; y < H; y++) { seed(0, y); seed(W - 1, y) }
const spread = () => { for (const p of q.splice(0)) { const x = p % W, y = (p / W) | 0; seed(x - 1, y); seed(x + 1, y); seed(x, y - 1); seed(x, y + 1) } if (q.length) spread() }
spread()
// the backdrop also shows through closed gaps: beside his arm and inside the smoke's loops. All lie below hair and beard.
const seen = new Uint8Array(W * H)
for (let s = 100 * W; s < W * H; s++) {
  if (seen[s] || bg[s] || !dark(s)) continue
  const part = [s]; seen[s] = 1
  for (const p of part) for (const n of [p - 1, p + 1, p - W, p + W]) if (n >= 100 * W && n < W * H && !seen[n] && !bg[n] && dark(n)) { seen[n] = 1; part.push(n) }
  if (part.length >= (s > 200 * W ? 4 : 14)) { console.log(`gap of ${part.length}px at ${s % W},${(s / W) | 0}`); for (const p of part) bg[p] = 1 }
}

// one-pixel anti-halo round the smoke and sparkles (below the belt; the hair above keeps its hard black edge)
const near = (p) => { const x = p % W; return (x && bg[p - 1]) || (x < W - 1 && bg[p + 1]) || bg[p - W] || bg[p + W] }
let [x0, y0, x1, y1] = [W, H, 0, 0]
for (let p = 0; p < W * H; p++) {
  const i = p * 4, y = (p / W) | 0, x = p % W
  if (bg[p]) { px.fill(0, i, i + 4); continue }
  if (y > 175 && near(p)) {
    const a = Math.min(1, lum(px, i) / 110)
    for (let c = 0; c < 3; c++) px[i + c] = Math.min(255, px[i + c] / a)
    px[i + 3] = Math.round(a * 255)
  }
  if (px[i + 3] > 40) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y) }
}
const raw = ['-size', `${W}x${H}`, '-depth', '8', 'rgba:-']
magick([...raw, '-crop', `${x1 - x0 + 1}x${y1 - y0 + 1}+${x0}+${y0}`, '+repage', '-strip', SPRITE], px)

// head and shoulders, 64 px square enlarged exactly four times, on a midnight sky
const stars = [[20, 34], [48, 92], [30, 168], [222, 40], [236, 120], [70, 22], [200, 18], [14, 118], [240, 196]]
magick(['-size', '256x256', 'radial-gradient:#1d2748-#05060c',
  '-fill', '#f6dfa8', ...stars.flatMap(([x, y], i) => ['-draw', `rectangle ${x},${y} ${x + (i % 3 ? 1 : 3)},${y + (i % 3 ? 1 : 3)}`]),
  '(', SPRITE, '-crop', `64x64+${104 - 32 - x0}+${22 - y0}`, '+repage', '-filter', 'point', '-resize', '400%', ')', '-composite', '-strip', AVATAR])
if (process.argv[2]) magick(['-size', '1400x1120', 'pattern:checkerboard', '(', SPRITE, '-filter', 'point', '-resize', '400%', ')', '-composite', '(', '-size', '680x1120', 'xc:#9a9a9a', '(', SPRITE, '-filter', 'point', '-resize', '400%', ')', '-composite', ')', '-geometry', '+700+0', '-composite', process.argv[2]])
console.log(`sprite ${x1 - x0 + 1}x${y1 - y0 + 1}`)
