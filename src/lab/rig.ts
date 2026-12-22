// Mutable animation state: GSAP tweens it, useFrame reads it. Never React state.
const IDLE = {
  zoom: 0, // 0 hub framing, 1 low hero framing (era select)
  chase: 0, // 0 era framing, 1 camera behind the ship
  push: 0, // push-in toward the exit portal; negative pulls the chase camera back
  fov: 40,
  shake: 0,
  camX: 1.1, // chase camera side offset (right of the tail)
  camY: 0, // chase camera height offset; negative = low hero angle
  jitter: 0, // high-G hull vibration during hyper build-up 0..1
  roll: 0, // set per frame by the wormhole: bank into its curve (radians)
  turn: 0, // set per frame by the wormhole: signed yaw rate, bends the wake trails
  dim: 0, // hangar lights: 0 full, 1 dimmed for ignition
  yaw: -0.55, // ship heading; 0 = nose straight at the portal (-Z); idle shows the flank to the hub camera
  pitch: 0,
  bank: 0,
  lift: 0, // hover height above the pad
  shipX: 0, // sideways swing of the landing turn
  shipZ: 0, // travel down the runway toward the portal
  throttle: 0.15, // thruster flame: 0.15 idle pilot glow, ~1 lift-off, 1.8-2.5 full burn
  vtol: 0, // belly jets that carry the ship off the ground and back down to it, 0..1
  puff: 0, // brake shock-puff at the nozzles 0..1
  stretch: 1, // relativistic stretch along the travel axis
  pinch: 1, // transverse squeeze
  portal: 0, // 0 dormant, 1 ignited
  warp: 0, // 0 lab, 1 black tunnel
  speed: 0, // warp amount after the breach: 0.15 cruising, 1 at peak acceleration
  ring: 0, // snap-brake shockwave 0..1
  exit: 0, // white exit portal 0 far/closed .. 1 filling the frame
  settle: 0, // 1 = landed on the ground: no hover wobble, engines cold (desert landing only)
  dock: 0, // 1 = the low camera that watches the ship come home
  wave: 0, // light ring thrown off the portal rim as the ship comes through 0..1
  era: 0,
}
export const rig = { ...IDLE }
export const setVtolIntensity = (k: number) => { rig.vtol = Math.min(1, Math.max(0, k)) }
export const resetRig = () => Object.assign(rig, IDLE)
// The ship back on its pad after an era borrowed the rig; the lab camera's own zoom is left to whoever is tweening it.
export const parkRig = () => { const { zoom, fov } = rig; Object.assign(rig, IDLE, { zoom, fov }) }
export const HOVER = 1.15 // ship rest height above the deck at idle
export const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches
