import * as THREE from 'three'
import { rig, setVtolIntensity } from '../../lab/rig'
import { HEADING, PARKED, PORTAL, REST, SHIP_SCALE, TILT, ship, step, tale } from './tale'

// The starship's arrival as one continuous flight: a banked glide out of the sky portal, a nose-up flare that spends all
// the forward speed, a vertical descent on the belly jets, and touchdown. Seconds since the portal opened.
export const TOUCH = 5.1, HOLD = 6.2 // hull on the sand; then the ship holds still while the dust clears
const FLARE = 2.2, HOVER = 4.0, GATE = 13.5 // m above the pad where the flare begins
const WASH = 2.85, CUT = TOUCH + 0.05 // the jets reach the sand below 10 m; engines off
const STANDBY = 0.06 // pilot glow left in the six rear nozzles
const DEG = Math.PI / 180, SLOPE = Math.tan(16.5 * DEG)

// Ground track: leaves the portal across the plateau and curves onto the parked heading.
const TRACK = new THREE.CubicBezierCurve3(
  PORTAL.clone().setY(0), new THREE.Vector3(PORTAL.x + 34, 0, PORTAL.z + 42),
  new THREE.Vector3(PARKED.x, 0, PARKED.z).addScaledVector(HEADING, -46), new THREE.Vector3(PARKED.x, 0, PARKED.z),
)
TRACK.arcLengthDivisions = 800
const LENGTH = TRACK.getLength()

// Distance covered. The flare is easeOutQuart over its last 16 m; the glide before it is the cubic that meets it with
// the same speed and the same braking.
const BRAKE = 16, SPAN = HOVER - FLARE, V = (4 * BRAKE) / SPAN, A = (-12 * BRAKE) / SPAN ** 2
const J = (V * FLARE - (A / 2) * FLARE ** 2 - (LENGTH - BRAKE)) / FLARE ** 3
const travel = (T: number) => {
  const b = FLARE - T
  return b > 0 ? LENGTH - BRAKE - V * b + (A / 2) * b * b + J * b ** 3 : LENGTH - BRAKE * Math.max(0, 1 + b / SPAN) ** 4
}

// Quintic through two ends with given position, speed and acceleration.
const quintic = (x0: number, v0: number, a0: number, x1: number, v1: number, a1: number, D: number) => {
  const s = v0 * D, b = (a0 * D * D) / 2, p = x1 - x0 - s - b, q = v1 * D - s - 2 * b, r = (a1 * D * D - 2 * b) / 2
  return (t: number) => { const k = t / D; return x0 + s * k + b * k * k + (10 * p - 4 * q + r) * k ** 3 + (7 * q - 15 * p - 2 * r) * k ** 4 + (6 * p - 3 * q + r) * k ** 5 }
}
// Height above the parked position: glide slope, then arrested by the flare, then down on the jets into the ground cushion.
const LAND = 0.08, SINK = -1.6 // first contact stands this far proud of where the sand finally packs
const flareY = quintic(GATE, -V * SLOPE, -A * SLOPE, 5.4, -5.4, 0, SPAN)
const downY = quintic(5.4, -5.4, 0, LAND, SINK, 3, TOUCH - HOVER)
const height = (T: number) => {
  if (T < FLARE) return GATE + (LENGTH - BRAKE - travel(T)) * SLOPE
  if (T < HOVER) return flareY(T - FLARE)
  if (T < TOUCH) return downY(T - HOVER)
  // the weight comes off the jets: down 0.18 m, back up 0.10, still after about half a second
  const t = T - TOUCH, e = Math.exp(-6 * t)
  return e * (LAND * Math.cos(11 * t) + ((SINK + 6 * LAND) / 11) * Math.sin(11 * t)) - 16.5 * t * t * Math.exp(-12 * t)
}

const att = { p: 0, pv: 0, r: 0, rv: 0 } // pitch and roll, critically damped toward what the pilot asks for
const q = new THREE.Quaternion(), e = new THREE.Euler(0, 0, 0, 'YXZ'), at = new THREE.Vector3(), dir = new THREE.Vector3(), m = new THREE.Matrix4()
const ORIGIN = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0), LEVEL = new THREE.Quaternion()
export function resetDescent() { Object.assign(att, { p: -8 * DEG, pv: 0, r: 0, rv: 0 }) }

export function descend(T: number, dt: number) {
  // attitude
  const level = 0.5 + 0.5 * Math.cos(Math.PI * Math.min(1, Math.max(0, (T - HOVER) / 0.6)))
  const pitch = (-8 + 23 * step(1.9, 2.7, T)) * level, roll = -13.5 * step(0.1, 0.8, T) * (1 - step(1.5, 2.8, T)) // leans into the right-hand turn
  const w = 9
  att.pv += (w * w * (pitch * DEG - att.p) - 2 * w * att.pv) * dt; att.p += att.pv * dt
  att.rv += (w * w * (roll * DEG - att.r) - 2 * w * att.rv) * dt; att.r += att.rv * dt
  const air = step(FLARE, 2.8, T) * (1 - step(4.4, TOUCH, T)) * 0.4 * DEG // the hover shivers on its own jets
  const t = T - TOUCH, nod = t > 0 ? -1.5 * DEG * Math.sin(11 * t) * Math.exp(-6 * t) * 2.04 : 0
  e.set(att.p + nod + air * Math.sin(T * 31) * Math.sin(T * 13.7), 0, att.r + air * Math.sin(T * 27 + 1) * Math.sin(T * 11.3))

  // place
  const u = Math.min(1, Math.max(0, travel(T) / LENGTH))
  TRACK.getPointAt(u, at); TRACK.getTangentAt(u, dir)
  ship.position.set(at.x, PARKED.y + height(T), at.z)
  ship.scale.setScalar(SHIP_SCALE * (0.15 + 0.85 * step(0, 0.45, T)))
  ship.quaternion.setFromRotationMatrix(m.lookAt(ORIGIN, dir, UP)).multiply(q.setFromEuler(e))
  ship.quaternion.premultiply(q.slerpQuaternions(LEVEL, TILT, step(HOVER, TOUCH, T))) // lies along the sand by contact

  // engines
  rig.throttle = T < TOUCH ? 1.5 - 1.35 * step(1.0, 3.1, T) : 0.15 + (STANDBY - 0.15) * step(TOUCH, TOUCH + 0.5, T)
  rig.settle = 0.5 * step(1.8, 2.6, T) + 0.5 * step(4.3, TOUCH, T)
  setVtolIntensity(step(FLARE, 3.1, T) * (1 - step(TOUCH, TOUCH + 0.45, T)))
  tale.wash = T < WASH || T > CUT + 1.4 ? -1 : T - WASH
  tale.portal = (0.85 + 0.15 * step(0, 0.5, T)) * (1 - step(5.2, 6.15, T))
}
export const LAND_WASH = { peak: 4.45 - WASH, cut: CUT - WASH } // engine cut-off and full blast (2.5 m up), on the wash's own clock

export function parkShip() {
  ship.position.copy(PARKED); ship.quaternion.copy(REST); ship.scale.setScalar(SHIP_SCALE)
  rig.settle = 1; rig.throttle = STANDBY; setVtolIntensity(0); tale.portal = 0; tale.wash = -1
}
