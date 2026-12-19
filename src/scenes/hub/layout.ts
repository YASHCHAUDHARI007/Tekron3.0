import { timeMachineAt, type Rect } from '../../art/TimeMachine'

// Tech Plaza, 2026: world layout shared by the art (plaza.tsx) and the scene logic (Hub.tsx).
export const W = 2400
export const H = 2200

export const TMP = timeMachineAt(1200, 700)
export const SPAWN = { x: 1200, y: 1930 }
export const IRA = { x: 1110, y: 1790 }

export type BuildingDef = { x: number; w: number; base: number; roofH: number; faceH: number; name: string; tone: 0 | 1 }
export const BUILDINGS: BuildingDef[] = [
  { x: 170, w: 460, base: 860, roofH: 150, faceH: 250, name: 'Innovation lab', tone: 0 },
  { x: 1770, w: 460, base: 860, roofH: 150, faceH: 250, name: 'Library', tone: 1 },
  { x: 170, w: 400, base: 1560, roofH: 140, faceH: 240, name: 'Studio', tone: 1 },
  { x: 1830, w: 400, base: 1560, roofH: 140, faceH: 240, name: 'Canteen', tone: 0 },
]

export const FOUNTAIN = { x: 800, y: 1330 }
export const STAGE = { x: 1600, y: 1400, w: 320 }
export const KIOSKS = [
  { x: 880, y: 1850 },
  { x: 1520, y: 1850 },
  { x: 720, y: 1090 },
]
export const BENCHES = [
  { x: 700, y: 1520 },
  { x: 900, y: 1520 },
  { x: 1500, y: 1590 },
  { x: 1700, y: 1590 },
  { x: 330, y: 1030 },
  { x: 480, y: 1030 },
  { x: 1930, y: 1030 },
  { x: 2090, y: 1030 },
]
export const PLANTERS = [
  { x: 270, y: 945 }, { x: 560, y: 945 }, { x: 1840, y: 945 }, { x: 2130, y: 945 },
  { x: 270, y: 1645 }, { x: 540, y: 1645 }, { x: 1900, y: 1645 }, { x: 2150, y: 1645 },
]
export const TREE_PLANTERS = [
  { x: 640, y: 1850 },
  { x: 1760, y: 1850 },
]
// banner lamps along the avenue: [x, y]
export const LAMPS: [number, number][] = [1960, 1740, 1520, 1300, 1080, 900].flatMap((y) => [[1028, y], [1372, y]] as [number, number][])
export const BOLLARDS: [number, number][] = [
  ...[250, 340, 430, 520, 610].map((x) => [x, 905] as [number, number]),
  ...[1830, 1920, 2010, 2100, 2190].map((x) => [x, 905] as [number, number]),
  ...[230, 320, 410, 500].map((x) => [x, 1605] as [number, number]),
  ...[1890, 1980, 2070, 2160].map((x) => [x, 1605] as [number, number]),
]

export type TreeDef = { x: number; y: number; s: number; v: 0 | 1 }
const h = (n: number) => Math.abs(Math.sin(n * 91.7) * 43758.5453) % 1
export const EDGE_TREES: TreeDef[] = (() => {
  const t: TreeDef[] = []
  const add = (x: number, y: number, s: number, i: number) => t.push({ x: x + (h(i) - 0.5) * 30, y: y + (h(i + 3) - 0.5) * 20, s: s * (0.92 + h(i + 5) * 0.2), v: h(i + 9) > 0.5 ? 1 : 0 })
  let i = 0
  for (let x = 40; x < W; x += 150) add(x, x > 820 && x < 1580 ? 150 : 215, x > 820 && x < 1580 ? 0.85 : 1, i++)
  for (let y = 380; y < 2150; y += 170) add(60, y, 1.05, i++)
  for (let y = 380; y < 2150; y += 170) add(W - 60, y, 1.05, i++)
  for (let x = 40; x < W; x += 150) if (x < 1000 || x > 1400) add(x, 2185, 1.05, i++)
  return t
})()
export const EDGE_BUSHES: { x: number; y: number }[] = [1020, 1110, 1200, 1290, 1380].map((x) => ({ x, y: 2160 }))

const rect = (x: number, y: number, w: number, hh: number): Rect => ({ x, y, w, h: hh })
export const SOLIDS: Rect[] = [
  rect(0, 0, W, 230),
  rect(0, 0, 170, H),
  rect(W - 170, 0, 170, H),
  rect(0, 2090, W, 110),
  ...BUILDINGS.map((b) => rect(b.x, b.base - b.roofH - b.faceH, b.w, b.roofH + b.faceH)),
  ...TMP.solids,
  rect(640, 230, 220, 470), // west garden
  rect(1540, 230, 220, 470), // east garden
  rect(FOUNTAIN.x - 140, FOUNTAIN.y - 80, 280, 170),
  rect(STAGE.x - STAGE.w / 2, STAGE.y - 140, STAGE.w, 140),
  ...KIOSKS.map((k) => rect(k.x - 46, k.y - 26, 92, 26)),
  ...BENCHES.map((b) => rect(b.x - 70, b.y - 24, 140, 24)),
  ...PLANTERS.map((p) => rect(p.x - 85, p.y - 26, 170, 26)),
  ...TREE_PLANTERS.map((p) => rect(p.x - 60, p.y - 26, 120, 26)),
  rect(IRA.x - 24, IRA.y - 12, 48, 12), // Ira herself
]
