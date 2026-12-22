import * as THREE from 'three'

// The portal's face as a cutting plane: the ship is only drawn on the side the plane's normal points to, so it goes in
// (and comes out) slice by slice. Ship.tsx puts it on every ship material while `on`. `gone`: all of it is through.
export const portalClip = { plane: new THREE.Plane(), on: false, gone: false }
const planes = [portalClip.plane]

export function clipShip(materials: Iterable<THREE.Material>) {
  const p = portalClip.on ? planes : null
  for (const m of materials) m.clippingPlanes = p
}
