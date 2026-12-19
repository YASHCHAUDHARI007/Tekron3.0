// Mutable animation state: GSAP tweens it, useFrame and the DOM overlays read it. Never React state.
export const rig = {
  yaw: Math.PI - 0.55, // ship heading; nose is local -Z
  bank: 0,
  shake: 0,
  glow: 1, // engine emissive multiplier: idle ~1, ignition flare ~4
  burst: 0.15, // exhaust streak intensity 0..1
  warp: 0, // 0 hangar, 1 tunnel
  speed: 0, // tunnel scroll speed
  glitch: 0,
  labZ: 0, // hangar rushes toward the camera while warping away
  zoom: 0, // 0 hub framing, 1 hero framing (era select)
  chase: 0, // 1 once the camera sits behind the ship in the tunnel
  era: 0, // tint selector for the tunnel: 0 arabian, 1 retro, 2 future
}

export function resetRig() {
  Object.assign(rig, { yaw: Math.PI - 0.55, bank: 0, shake: 0, glow: 1, burst: 0.15, warp: 0, speed: 0, glitch: 0, labZ: 0, zoom: 0, chase: 0 })
}

export const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches

