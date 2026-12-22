// The three Arabian Nights events and where their palaces stand. Metres; the landing site is the origin, the
// traveller faces -Z. These are placeholder events until the real 0850 line-up is confirmed.
export type PalaceId = 'mirage' | 'sandsteel' | 'astrolabe'

export interface ArabianEvent {
  id: PalaceId
  palace: string
  event: string
  kind: string
  summary: string
  model: string
  x: number
  z: number
  yaw: number // gate (+Z in the model) turned toward the landing site
}

const at = (dist: number, bearing: number) => {
  const a = (bearing * Math.PI) / 180 // clockwise from -Z
  const x = Math.sin(a) * dist, z = -Math.cos(a) * dist
  return { x, z, yaw: Math.atan2(-x, -z) }
}

export const ARABIAN_EVENTS: ArabianEvent[] = [
  { id: 'mirage', palace: 'Palace of Algorithms', event: 'Code Mirage', kind: 'Algorithmic trial', summary: 'Timed algorithm problems under the turquoise domes.', model: '/models/arabian/palace_mirage.glb', ...at(210, -37) },
  { id: 'sandsteel', palace: 'Citadel of Sand & Steel', event: 'Automata Souk', kind: 'Robotics and hardware clash', summary: 'Bring a machine, trade parts, and send it into the yard.', model: '/models/arabian/citadel_sandsteel.glb', ...at(245, 3) },
  { id: 'astrolabe', palace: 'Observatory of the Astrolabe', event: 'Astral Hackathon', kind: '24-hour buildathon', summary: 'One day and one night to build something under the brass rings.', model: '/models/arabian/observatory_astrolabe.glb', ...at(230, 41) },
]
export const GATE_RANGE = 32 // metres from a gate at which its registration banner opens
