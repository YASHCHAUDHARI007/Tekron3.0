// Hull liveries for the starship. `black` is the default obsidian-titanium finish. The other four share the armour
// layout from the crimson skin (candy-metal armour plates, brushed chrome facets, white pinstripes, HDR accent lines,
// clearcoat) and differ only in these colours. Shader colours are linear RGB; accent and glow go above 1 (HDR).
export type LiveryId = 'black' | 'red' | 'blue' | 'yellow' | 'green'

export type Livery = {
  name: string
  armour: [number, number, number] // candy-metal armour plates
  glow: [number, number, number] // accent lines
  hot: [number, number, number] // aft vent cores
  canopy: [number, number, number] // smoked canopy tint
  light: string // under-hull fill light
}

export const LIVERIES: Record<LiveryId, Livery> = {
  black: {
    name: 'Obsidian',
    armour: [0, 0, 0], glow: [0, 0, 0], hot: [0, 0, 0], canopy: [0, 0, 0], light: '#000000',
  },
  red: {
    name: 'Crimson',
    armour: [0.44, 0.016, 0.038], glow: [3.85, 0.06, 0.16], hot: [4.2, 0.45, 0.55], canopy: [0.045, 0.012, 0.022], light: '#ff1a38',
  },
  blue: {
    name: 'Cobalt',
    armour: [0.018, 0.06, 0.42], glow: [0.12, 0.6, 3.9], hot: [0.6, 1.4, 4.2], canopy: [0.012, 0.02, 0.048], light: '#2a6bff',
  },
  yellow: {
    name: 'Solar',
    armour: [0.52, 0.27, 0.012], glow: [3.9, 2.1, 0.12], hot: [4.2, 3.0, 0.9], canopy: [0.042, 0.03, 0.01], light: '#ffaa1c',
  },
  green: {
    name: 'Emerald',
    armour: [0.016, 0.28, 0.11], glow: [0.14, 3.6, 1.1], hot: [0.9, 4.2, 1.8], canopy: [0.01, 0.04, 0.026], light: '#1fe07e',
  },
}

export const LIVERY_ORDER: LiveryId[] = ['black', 'red', 'blue', 'yellow', 'green']
export const LIVERY_KEY = 'tekron-ship-livery'

export function savedLivery(): LiveryId {
  try {
    const v = localStorage.getItem(LIVERY_KEY)
    return v && v in LIVERIES ? (v as LiveryId) : 'black'
  } catch {
    return 'black'
  }
}
