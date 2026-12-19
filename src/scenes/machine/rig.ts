import * as THREE from 'three'

// Mutable scene state: GSAP tweens these numbers, useFrame reads them. Never React state.
export type ShipInfo = { length: number; stern: number; eye: THREE.Vector3; engines: THREE.Vector3[] }

export const makeRig = () => ({
  ready: false,
  time: 0,
  cam: new THREE.Vector3(9, 4.2, 95),
  look: new THREE.Vector3(0, 3, 0),
  fov: 42,
  shipPos: new THREE.Vector3(0, 0, 0),
  pitch: 0,
  roll: 0,
  door: 0,
  flame: 0,
  shake: 0,
  inside: false,
  tunnel: false,
  glitch: 0.25,
  tint: [new THREE.Vector3(0.9, 0.6, 0.2), new THREE.Vector3(0.3, 0.9, 0.8)] as THREE.Vector3[],
  info: { length: 13, stern: 6.5, eye: new THREE.Vector3(0, 3.3, -1.2), engines: [new THREE.Vector3(-3, 2.3, 6.7), new THREE.Vector3(3, 2.3, 6.7)] } as ShipInfo,
})
export type Rig = ReturnType<typeof makeRig>

export const hexVec = (h: string) => new THREE.Vector3(...[1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255) as [number, number, number])
