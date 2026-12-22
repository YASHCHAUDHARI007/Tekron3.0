// Which starship flies. To go back to the original ship, set SHIP to STEALTH (last line).
type P3 = [number, number, number]

export type ShipModel = {
  url: string
  span: number // largest horizontal dimension in scene units
  yaw: number // turns the model's nose onto -Z (toward the portal)
  paint: 'atlas' | 'slots' // atlas: one mesh painted in the shader (livery.ts); slots: named materials (slotLivery.ts)
  // Everything below is in body space: x across, y up from the lowest point, +z = tail, centred on x and z.
  nozzles: P3[] // exit plane centres
  bell: number[] // inner radius per nozzle
  recess: number // plumes start this far inside the bell, so the fire comes out of the metal
  disc: { z: number; scale: number } // glow disc: offset from the exit plane, size against the bell
  wash: number // strength of the lights close to the hull: hangar spotlights and engine glow
  wakes: P3[]
  nav: P3[] // position lights: wingtips, dorsal
  marks: Record<'wing' | 'flank', { from: P3; size: P3 }[]> // ray origins (down, and in from the right) and decal boxes
  flankPlate: boolean // dark backing behind the side lettering, for hulls whose flank takes the livery colour
  credit?: { text: string; href: string } // licence line in the footer
}

export const STEALTH: ShipModel = {
  url: '/models/stealth_starship.glb',
  span: 7.4,
  yaw: -Math.PI / 2, // flies along its local -X
  paint: 'atlas',
  // raycast from the rendered model, mirrored
  nozzles: [[-0.36, 1.65, 3.66], [0.36, 1.65, 3.66], [-1.1, 1.3, 3.05], [1.1, 1.3, 3.05], [-1.38, 0.58, 2.93], [1.38, 0.58, 2.93]],
  // from a vertex slice just inside each exit plane: main pair, mid pair, outboard pair
  bell: [0.16, 0.16, 0.115, 0.115, 0.095, 0.095],
  recess: 0.12,
  disc: { z: 0.012, scale: 1.1 },
  wash: 1,
  wakes: [[-1.38, 0.58, 3.1], [1.38, 0.58, 3.1]],
  nav: [[-3.56, 0.22, 1.72], [3.56, 0.22, 1.72], [0, 2.0, 2.75]],
  marks: { wing: [{ from: [2.55, 4, 2.12], size: [1.08, 0.27, 1.1] }], flank: [{ from: [5, 1.05, -1.55], size: [1.3, 0.16, 0.32] }] },
  flankPlate: false,
  // required by the model's CC BY 4.0 licence
  credit: { text: 'Stealth Starship by normo, CC BY 4.0', href: 'https://sketchfab.com/3d-models/stealth-starship-fb7156783f3e4b6bb9f5272a981f47ee' },
}

// Measured on the GLB in its own units (12 across, nose +Z), then scaled to the span.
const SPAN = 9.2, K = SPAN / 11.997
const at = (x: number, y: number, z: number): P3 => [x * K, (y + 2.3523) * K, (-z - 0.6562) * K] // symmetric in x, so +x is its right side here
const pair = (x: number, y: number, z: number) => [at(-x, y, z), at(x, y, z)]
export const CANDIDATE: ShipModel = {
  url: '/models/candidate_starfighter.glb',
  span: SPAN,
  yaw: Math.PI,
  paint: 'slots',
  nozzles: [...pair(1.15, 0.12, -3.19), ...pair(1.44, -0.88, -3.26), ...pair(1.06, -1.88, -3.19)], // upper pods, flank engines, lower pods
  bell: [0.215, 0.215, 0.295, 0.295, 0.215, 0.215].map((r) => r * K),
  recess: 0.17 * K, // the pods' inner wall is 0.19 deep
  disc: { z: -0.07 * K, scale: 0.98 }, // sits down in the bell, so the metal lip stays clean
  wash: 0.35, // its flat lower wing and tail plate sit square to them
  wakes: pair(1.44, -0.88, -3.3),
  nav: [...pair(5.97, -0.49, -2.58), at(0, 0.8, -2.72)],
  // the upper wing reads from above (flight, landing), the lower one from the hangar camera
  marks: {
    wing: [{ from: at(2.78, 3, -0.98), size: [0.9, 0.23, 0.25] }, { from: at(2.78, -1.3, -0.98), size: [0.9, 0.23, 0.25] }],
    flank: [{ from: at(8, -0.75, 1.0), size: [1.35, 0.17, 0.4] }],
  },
  flankPlate: true,
}

export const SHIP: ShipModel = CANDIDATE
