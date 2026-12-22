import * as THREE from 'three'
import type { LiveryUniforms } from './livery'

// Paint for a ship whose GLB names its materials: armor, armor_light, armor_dark (stripes), gunmetal, trim, void
// (intakes), canopy, ring, nozzle. Liveries recolour the armour and the glass; everything else keeps its finish.
const ARMOUR: Record<string, number> = { armor: 1, armor_light: 1.7 } // livery colour gain per slot
const ENV: Record<string, number> = { armor: 1.7, armor_light: 1.7, armor_dark: 1.5, gunmetal: 1.7, trim: 1.6, canopy: 1.9, nozzle: 1, void: 0.2 }

export type Slot = { mat: THREE.MeshPhysicalMaterial; base: THREE.Color }

export function slot(src: THREE.MeshStandardMaterial): Slot {
  const n = src.name, plated = n.startsWith('armor')
  const mat = new THREE.MeshPhysicalMaterial({
    name: n, color: src.color, roughness: src.roughness, metalness: src.metalness,
    roughnessMap: src.roughnessMap, metalnessMap: src.metalnessMap, aoMap: src.aoMap,
    envMapIntensity: ENV[n] ?? 1, clearcoat: plated ? 0.35 : n === 'canopy' ? 1 : 0, clearcoatRoughness: plated ? 0.22 : 0.04,
  })
  if (n === 'ring') { mat.color.set('#ffffff'); mat.emissive.set('#ffffff'); mat.emissiveIntensity = 2.2 }
  return { mat, base: mat.color.clone() }
}

const c = new THREE.Color()
export function tintSlots(slots: Slot[], u: LiveryUniforms, env: THREE.Texture | null) {
  for (const { mat, base } of slots) {
    mat.envMap = env // envMapIntensity only applies to a material's own map, not to scene.environment
    const gain = ARMOUR[mat.name], to = gain ? u.uArmour.value : mat.name === 'canopy' ? u.uCanopy.value : null
    if (to) mat.color.copy(base).lerp(c.setRGB(to.x, to.y, to.z).multiplyScalar(gain ?? 1), u.uMode.value)
    if (gain) mat.clearcoat = 0.35 + 0.45 * u.uMode.value
  }
}
