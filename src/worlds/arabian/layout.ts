import type { Rect } from '../../engine/player'

// Arabian Nights, year 1001: world layout shared by the art and the config.
export const W = 3200
export const H = 2600
export const WALL_Y = 440 // front face of the palace wall; walkable ground starts below

export const LANDING = { x: 1600, y: 1020 } // time machine cradle front-centre (door faces south)
export const PLAZA = { x: 1600, y: 1700, rx: 560, ry: 320 }
export const OASIS = { x: 2640, y: 1930, rx: 330, ry: 180 }
export const CAMEL = { x: 1600, y: 1720 }

export type PavSpec = { id: string; x: number; y: number; w: number; h: number }
// entrance point (x, y); building base line is y - 40; w x h is the footprint of the art above it
export const PAV: Record<'code' | 'bots' | 'mirage' | 'arena', PavSpec> = {
  code: { id: 'an-code-djinn', x: 560, y: 1280, w: 400, h: 380 },
  bots: { id: 'an-bazaar-bots', x: 1600, y: 2440, w: 480, h: 330 },
  mirage: { id: 'an-mirage', x: 2650, y: 1560, w: 380, h: 400 },
  arena: { id: 'an-sultans-arena', x: 620, y: 2300, w: 540, h: 310 },
}
export const pavSolid = (p: PavSpec): Rect => ({ x: p.x - p.w / 2 + 14, y: p.y - 40 - p.h + 70, w: p.w - 28, h: p.h - 70 })

export const STALLS = [
  { x: 1200, y: 1500, v: 0 },
  { x: 2000, y: 1500, v: 1 },
  { x: 1200, y: 1930, v: 2 },
  { x: 2000, y: 1930, v: 3 },
  { x: 2330, y: 1600, v: 1 },
  { x: 870, y: 1560, v: 3 },
]
export const stallSolid = (s: { x: number; y: number }): Rect => ({ x: s.x - 100, y: s.y - 120, w: 200, h: 120 })

export const TORCHES: [number, number][] = [
  [1470, 1100], [1730, 1100], // ship ramp
  [1380, 478], [1820, 478], // palace gate
  [1010, 1700], [2190, 1700], // plaza west / east
  [1470, 1400], [1730, 1400], // plaza north
  [1480, 2060], [1720, 2060], // plaza south
  [980, 1280], [2290, 1560], // path posts
]

export const CRATES: { x: number; y: number; k: 0 | 1 | 2 }[] = [
  { x: 1090, y: 1540, k: 0 }, { x: 1300, y: 1560, k: 1 }, { x: 1890, y: 1560, k: 2 }, { x: 2110, y: 1540, k: 1 },
  { x: 1090, y: 1950, k: 2 }, { x: 1310, y: 1980, k: 0 }, { x: 1890, y: 1980, k: 1 }, { x: 2100, y: 1960, k: 0 },
  { x: 2200, y: 1660, k: 2 }, { x: 980, y: 1620, k: 1 }, { x: 1500, y: 1250, k: 0 }, { x: 1700, y: 1240, k: 2 },
]

const h = (n: number) => Math.abs(Math.sin(n * 91.7 + 3.1) * 43758.5453) % 1

export type PalmDef = { x: number; y: number; s: number; v: 0 | 1 }
export const PALMS: PalmDef[] = (() => {
  const t: PalmDef[] = []
  let i = 0
  const add = (x: number, y: number, s = 1) => t.push({ x: x + (h(i) - 0.5) * 40, y: y + (h(i + 1) - 0.5) * 30, s: s * (0.9 + h(i + 2) * 0.25), v: h(i + 3) > 0.5 ? 1 : 0 }) && i++
  for (let y = 540; y < H - 120; y += 190) {
    add(70, y, 1.15)
    add(W - 70, y + 60, 1.15)
  }
  for (let x = 250; x < W - 200; x += 260) add(x, H - 60, 1.1)
  for (let x = 120; x < W - 100; x += 320) add(x, 520, 0.9)
  // oasis ring and a few shade palms
  ;[[2330, 1880], [2380, 2060], [2900, 1850], [2960, 2030], [2650, 2150], [2480, 1790], [2800, 1790]].forEach(([x, y]) => add(x, y, 1))
  ;[[900, 940], [2250, 900], [1000, 2100], [2250, 2260], [1160, 1260], [2040, 1260], [380, 1680], [2850, 1250], [1900, 2330], [1300, 2330]].forEach(([x, y]) => add(x, y, 1))
  return t
})()

export type RockDef = { x: number; y: number; s: number; v: 0 | 1 }
export const ROCKS: RockDef[] = [
  [200, 640, 1.3], [120, 1100, 1.1], [260, 1500, 1.4], [180, 2000, 1.2], [300, 2440, 1.3], [3020, 700, 1.3], [3100, 1200, 1.2],
  [2960, 1560, 1.4], [3060, 2200, 1.2], [2800, 2480, 1.3], [1300, 2520, 1], [1950, 2520, 1.1], [760, 740, 0.9], [2480, 760, 1],
].map(([x, y, s], i) => ({ x, y, s, v: (i % 2) as 0 | 1 }))

// the palace wall, map edges, the oasis and every stall, torch and statue
export const SOLIDS: Rect[] = [
  { x: 0, y: 0, w: W, h: WALL_Y + 30 },
  { x: 0, y: 0, w: 150, h: H },
  { x: W - 150, y: 0, w: 150, h: H },
  { x: 0, y: H - 110, w: W, h: 110 },
  { x: OASIS.x - OASIS.rx + 40, y: OASIS.y - 70, w: OASIS.rx * 2 - 80, h: 140 },
  { x: OASIS.x - 200, y: OASIS.y - OASIS.ry + 10, w: 400, h: OASIS.ry * 2 - 20 },
  { x: CAMEL.x - 100, y: CAMEL.y - 70, w: 200, h: 70 },
  ...STALLS.map(stallSolid),
  ...TORCHES.map(([x, y]) => ({ x: x - 14, y: y - 12, w: 28, h: 12 })),
  ...ROCKS.filter((r) => r.x > 200 && r.x < W - 200).map((r) => ({ x: r.x - 60 * r.s, y: r.y - 40 * r.s, w: 120 * r.s, h: 40 * r.s })),
  ...PALMS.filter((p) => p.x > 150 && p.x < W - 150 && p.y < H - 110).map((p) => ({ x: p.x - 20, y: p.y - 14, w: 40, h: 14 })),
]
