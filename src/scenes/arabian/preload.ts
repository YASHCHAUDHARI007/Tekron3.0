import { useGLTF } from '@react-three/drei'
import { ARABIAN_EVENTS } from '../../data/arabianEvents'
import { loadTerrain } from './Desert'

// Warp preload: runs when the era picker opens, so the desert is usually ready when the whiteout peaks.
export default function preload() {
  void import('../ArabianNightsScene')
  void loadTerrain().catch(() => {}) // the page asks again and reports it
  for (const n of ['oil_lamp', 'genie', 'flying_carpet', 'desert_props']) useGLTF.preload(`/models/arabian/${n}.glb`)
  for (const e of ARABIAN_EVENTS) useGLTF.preload(e.model)
}
