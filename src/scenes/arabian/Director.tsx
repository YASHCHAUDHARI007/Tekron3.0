import { useFrame, useThree } from '@react-three/fiber'
import gsap from 'gsap'
import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { ARABIAN_EVENTS, GATE_RANGE, type PalaceId } from '../../data/arabianEvents'
import { arabianAudio } from '../../lib/arabianAudio'
import { isHolding, leave } from '../../lab/cinematic'
import { portalClip } from '../../lab/portalClip'
import { reducedMotion, resetRig, rig, setVtolIntensity } from '../../lab/rig'
import { useApp } from '../../store/useApp'
import { solidTop } from './obstacles'
import { gates } from './Palaces'
import { carpetAt, mound } from './sand'
import { actions, flight, resetArabian, useArabian, type Stage } from './stage'
import { descend, HOLD, LAND_WASH, parkShip, resetDescent, TOUCH } from './descent'
import { EYE, FLOOR, LAMP_REST, PARKED, PORTAL, carpet, clearSparks, damp, emit, genie, lamp, magic, ripple, ship, sky, spout, step, tale, veil } from './tale'
import { CENTER, getTerrainHeight } from './terrain'

const v = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z)
const UP = v(0, 1, 0), DEG = Math.PI / 180
const m4 = new THREE.Matrix4(), q1 = new THREE.Quaternion(), q2 = new THREE.Quaternion(), e1 = new THREE.Euler(0, 0, 0, 'YXZ')
const a = v(), b = v(), c = v()

// ---- arrival (seconds): the flight is descent.ts, then the camera glides to the traveller's place ----
const LANDED = HOLD + 2.1
// ---- going home (seconds): out along the parked ship's own nose, so it never has to turn round ----
const LIFT = 1.0, BURN = 1.9, BREACH = 4.13
const BOARD = 30, UNBOARD = 32 // metres from the parked ship: the offer to fly home appears, and goes
const EYE_STOP = 24 // the chase camera never comes nearer the sky portal than about this
const THROUGH = 28 // metres past the portal's face by which hull and flames are all inside
const JETS = 0.6, OFF_WASH = { peak: 0.6, cut: 1.75 } // belly jets light; their sand wash runs until she is about 7 m up
const OUT = v(PARKED.x - 16, FLOOR + 62, PARKED.z + 122), BEND = v(PARKED.x, PARKED.y + 5, PARKED.z + 36)
const WATCH = v(PARKED.x - 8.5, getTerrainHeight(PARKED.x - 8.5, PARKED.z - 13) + 0.95, PARKED.z - 13) // low in the sand behind her
const FACE = WATCH.clone().sub(OUT).normalize() // the way the take-off's portal looks: back at the ship
const LOW = v(-4, getTerrainHeight(-4, 28) + 2.2, 28) // the arrival's tripod

const GOLD = [2.6, 1.5, 0.5] as const, TEAL = [0.4, 2.2, 2.1] as const, SAND = [0.86, 0.5, 0.27] as const
const SEAT = v(0, 1.08, 1.2) // the traveller's eye, seated at the back of the carpet
const HOVER = v(0, FLOOR + 0.72, -2.95) // where the carpet unrolls
const GENIE_AT = v(0.2, FLOOR + 0.55, -5.2) // x is set to stand behind his sprite on this screen
const MIN_CLEAR = 2.2, CEILING = 105, CRUISE = 17, BOOST = 38, BOUNDS = 395

const clampPitch = (p: number) => Math.min(0.62, Math.max(-0.75, p))
const typing = (t: EventTarget | null) => t instanceof Element && !!t.closest('input, textarea, select, dialog, [role=dialog]')
const wrapPi = (x: number) => Math.atan2(Math.sin(x), Math.cos(x))
const rnd = (s: number) => (Math.random() - 0.5) * 2 * s

const FRESH = { heat: 0, wisp: 0, vortex: 0, form: 0, unroll: 0, spin: 0, glow: 0 }

// known: the traveller has done the lamp ritual before, so the story ends with them already on the carpet.
// warped: they came through the portal, so the ship still flies in first.
export default function Director({ known, warped }: { known: boolean; warped: boolean }) {
  const { camera, gl, size } = useThree()
  const cam = camera as THREE.PerspectiveCamera
  const calm = useMemo(reducedMotion, [])
  const s = useRef({
    keys: new Set<string>(), down: false, touch: false, moved: 0, px: 0, py: 0, ptrX: 0, ptrY: 0,
    vel: v(), roll: 0, tiltF: 0, yaw: 0, yawRate: 0, from: v(), fromQ: new THREE.Quaternion(), holdR: false, lastRub: 0, cues: 0, trail: 0, parX: 0, parY: 0, gift: 0, known, fromYaw: 0, fromPitch: 0, near: true, look: v(), lookV: v(),
  }).current

  const go = (stage: Stage) => {
    tale.t = 0; s.cues = 0
    s.from.copy(cam.position); s.fromQ.copy(cam.quaternion)
    useArabian.setState({ stage })
  }

  useEffect(() => {
    resetArabian(); resetRig(); clearSparks()
    Object.assign(tale, { t: 0, warm: true, portal: 0, wash: -1, blast: LAND_WASH, ...FRESH })
    sky.at.copy(PORTAL); sky.faces.set(-9, 1, 22)
    s.known = known
    mound.value = known ? -1 : 1; carpetAt.value.set(0, -100, 0, 0)
    rig.yaw = 0; rig.throttle = 1.5
    resetDescent(); s.look.copy(PORTAL); s.lookV.set(0, 0, 0)
    if (known && !warped) useArabian.setState({ stage: 'flight', docked: true, welcome: true })
    Object.assign(flight, { x: HOVER.x, y: HOVER.y, z: HOVER.z, yaw: 0, pitch: -0.1, speed: 0, boost: 0 })
    const stage = () => useArabian.getState().stage

    const register = () => useArabian.setState((st) => (st.gate && !st.registered.includes(st.gate) ? { registered: [...st.registered, st.gate] } : st))
    actions.skip = () => { if (useArabian.getState().leaving) leave('arabian-nights', 0.3, true); else if (stage() === 'arrival') { tale.t = Math.max(tale.t, LANDED); arabianAudio.sandBrush() } }
    actions.pickUp = () => { if (stage() === 'buried') go('raise') }
    actions.dialogueDone = () => { if (stage() === 'genie') { useArabian.setState({ speaking: false }); go('mount') } }
    actions.key = (code, down) => { if (down) s.keys.add(code); else s.keys.delete(code) }
    actions.teleport = (id: PalaceId) => {
      if (stage() !== 'flight' || useArabian.getState().leaving) return
      const e = ARABIAN_EVENTS.find((x) => x.id === id)!
      const jump = () => {
        const g = gates[id]
        flight.x = g.x + Math.sin(e.yaw) * 23; flight.z = g.z + Math.cos(e.yaw) * 23
        flight.y = Math.max(getTerrainHeight(flight.x, flight.z) + 3.2, g.y + 1.5)
        flight.yaw = s.yaw = e.yaw // the gate faces +Z in its own frame, so the traveller looks back along it
        flight.pitch = 0.04
        s.vel.set(0, 0, 0)
      }
      arabianAudio.genieWhoosh()
      underVeil(jump)
    }
    const underVeil = (f: () => void) => {
      gsap.killTweensOf(veil.el)
      gsap.timeline().to(veil.el, { autoAlpha: 1, duration: 0.28, ease: 'power2.in' }).call(f).to(veil.el, { autoAlpha: 0, duration: 0.7, ease: 'power2.out' }, '+=0.08')
    }
    actions.replay = () => {
      if (stage() !== 'flight' || useArabian.getState().leaving) return
      arabianAudio.genieWhoosh()
      underVeil(() => {
        Object.assign(tale, FRESH)
        mound.value = 1; carpetAt.value.set(0, -100, 0, 0);
        s.known = false; s.keys.clear()
        useArabian.setState({ docked: false, open: false, gate: null, aboard: false, rub: 0, speaking: false, granted: false, welcome: false })
        go('buried')
      })
    }
    actions.depart = () => {
      if (tale.warm || stage() === 'arrival' || useArabian.getState().leaving || isHolding()) return
      free(); release()
      gsap.killTweensOf(veil.el); gsap.set(veil.el, { autoAlpha: 0 })
      if (calm) { leave('arabian-nights'); return }
      useApp.getState().set({ phase: 'return', chat: false, profile: false })
      e1.setFromQuaternion(cam.quaternion); s.fromYaw = e1.y; s.fromPitch = e1.x
      s.from.copy(cam.position); s.cues = 0; tale.t = 0; tale.portal = 0; tale.blast = OFF_WASH
      sky.at.copy(OUT); sky.faces.copy(WATCH)
      s.near = s.from.distanceTo(WATCH) < 60
      if (!s.near) gsap.timeline().to(veil.el, { autoAlpha: 1, duration: 0.24, ease: 'power2.in' }).to(veil.el, { autoAlpha: 0, duration: 0.5, ease: 'power2.out' }, '+=0.06')
      arabianAudio.flightWind(0)
      portalClip.plane.setFromNormalAndCoplanarPoint(FACE, OUT)
      useArabian.setState({ leaving: true, open: false, speaking: false })
    }

    const onKey = (e: KeyboardEvent) => {
      if (typing(e.target) || e.metaKey || e.ctrlKey || e.altKey || useArabian.getState().leaving) return
      const st = stage()
      if (st === 'flight' && (e.code === 'Space' || e.code.startsWith('Arrow'))) e.preventDefault() // Space climbs; it never presses a focused button or scrolls
      if (e.repeat) return
      if (e.code === 'KeyE') { if (st === 'buried') actions.pickUp(); else if (st === 'flight') { if (useArabian.getState().gate) register(); else if (useArabian.getState().aboard) actions.depart() } }
      if (e.code === 'KeyR' && st === 'rub') s.holdR = true
      s.keys.add(e.code)
    }
    const onUp = (e: KeyboardEvent) => {
      if (stage() === 'flight' && e.code === 'Space' && !typing(e.target)) e.preventDefault()
      s.keys.delete(e.code)
      if (e.code === 'KeyR') s.holdR = false
    }
    const release = () => { s.keys.clear(); s.holdR = false; s.down = false }
    const el = gl.domElement
    const locked = () => document.pointerLockElement === el
    const onDown = (e: PointerEvent) => { s.down = true; s.touch = e.pointerType !== 'mouse'; s.moved = 0; s.px = e.clientX; s.py = e.clientY }
    const onMove = (e: PointerEvent) => {
      s.ptrX = (e.clientX / innerWidth) * 2 - 1; s.ptrY = (e.clientY / innerHeight) * 2 - 1
      const dx = locked() ? e.movementX : e.clientX - s.px, dy = locked() ? e.movementY : e.clientY - s.py
      s.px = e.clientX; s.py = e.clientY
      if (!s.down && !locked()) return
      s.moved += Math.abs(dx) + Math.abs(dy)
      const st = stage()
      if (st === 'rub') rub(Math.hypot(dx, dy) / Math.min(1100, innerWidth * 1.5), dx)
      else if (st === 'flight') {
        const k = locked() ? 0.0022 : s.touch ? 0.0052 : 0.0036
        // drag pulls the world, captured mouse steers the eye
        flight.yaw += dx * k * (locked() ? -1 : 1); flight.pitch = clampPitch(flight.pitch + dy * k * (locked() ? -1 : 1))
      }
    }
    const onRelease = () => {
      if (s.down && !s.touch && s.moved < 5 && stage() === 'flight' && !locked()) void Promise.resolve(el.requestPointerLock?.()).catch(() => {}) // refused just after Esc: drag still works
      s.down = false
    }
    // the drawer, the crew dossier and the login console all need the cursor back
    const free = () => { if (locked()) document.exitPointerLock() }
    const offA = useArabian.subscribe((st, p) => { if (st.open && !p.open) { free(); release() } })
    const offB = useApp.subscribe((st, p) => { if ((st.chat && !p.chat) || (st.profile && !p.profile)) { free(); release() } })
    addEventListener('keydown', onKey); addEventListener('keyup', onUp); addEventListener('blur', release)
    el.addEventListener('pointerdown', onDown); addEventListener('pointermove', onMove); addEventListener('pointerup', onRelease); addEventListener('pointercancel', onRelease)
    el.style.touchAction = 'none'
    return () => {
      offA(); offB(); free(); clearSparks()
      gsap.killTweensOf(veil.el)
      removeEventListener('keydown', onKey); removeEventListener('keyup', onUp); removeEventListener('blur', release)
      el.removeEventListener('pointerdown', onDown); removeEventListener('pointermove', onMove); removeEventListener('pointerup', onRelease); removeEventListener('pointercancel', onRelease)
      actions.skip = actions.pickUp = actions.dialogueDone = () => {}
      actions.key = actions.teleport = () => {}
      actions.replay = actions.depart = () => {}
      resetArabian() // the rig is the lab's to reset: by now it may be staging the landing
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- wires the scene once
  }, [])

  function rub(amount: number, dx: number) {
    const st = useArabian.getState()
    if (st.stage !== 'rub') return
    tale.heat = Math.min(1, tale.heat + Math.min(amount, 0.06) * 0.33)
    tale.spin += (Math.max(-1, Math.min(1, dx / 40)) - tale.spin) * 0.3
    arabianAudio.rubChime(tale.heat)
    if (Math.random() < 0.8) {
      a.copy(lamp.position).add(b.set(rnd(0.16), rnd(0.07), 0.06 + rnd(0.05)))
      emit(a, dx * 0.004 + rnd(0.15), 0.12 + Math.random() * 0.25, rnd(0.12), { life: 0.9 + Math.random() * 0.9, size: 0.006 + Math.random() * 0.009, color: GOLD, glow: 1 })
    }
    if (tale.heat >= 1) { useArabian.setState({ rub: 1 }); s.gift = 0; besideSprite(); go('genie') }
    else if (performance.now() - s.lastRub > 50) { s.lastRub = performance.now(); useArabian.setState({ rub: tale.heat }) }
  }

  // The smoke rises where the sprite will stand (.chit-figure: right edge, or centred on a phone).
  function besideSprite() {
    const { width: w, height: h } = size, wide = w > 760
    const tall = Math.min(Math.max(440, Math.min(h * 0.74, 760)), h - 110)
    const x = wide ? ((w - 22 - (tall * 161) / 262 / 2) / w) * 2 - 1 : 0
    GENIE_AT.x = x * Math.tan((62 * DEG) / 2) * (w / h) * (cam.position.z - GENIE_AT.z)
  }

  const cue = (n: number, at: number, f: () => void) => { if (s.cues === n && tale.t >= at) { s.cues++; f() } }
  const aim = (from: THREE.Vector3, to: THREE.Vector3, out: THREE.Quaternion) => out.setFromRotationMatrix(m4.lookAt(from, to, UP))
  const face = (pitch: number, yaw = 0) => q2.setFromEuler(e1.set(pitch, yaw, 0))
  const fov = (f: number, k = 1) => {
    // keep the horizontal view wide enough on a phone held upright
    const want = size.width < size.height ? Math.min(82, f * 1.22) : f
    if (Math.abs(cam.fov - want) > 0.01) { cam.fov += (want - cam.fov) * k; cam.updateProjectionMatrix() }
  }
  // lamp poses in front of the traveller
  const held = (out: THREE.Vector3, x: number, y: number, z: number) => out.set(x, y, z).applyQuaternion(cam.quaternion).add(cam.position)

  useFrame((state, rawDt) => {
    const dt = Math.min(rawDt, 0.05), now = state.clock.elapsedTime
    const st = useArabian.getState(), stage = st.stage
    if (tale.warm) { warmUp(); return }
    tale.t += dt
    const t = tale.t

    // a little life in the held camera: the look follows the pointer a few degrees
    s.parX += (s.ptrX - s.parX) * damp(3, dt); s.parY += (s.ptrY - s.parY) * damp(3, dt)
    const lookX = -s.parX * 0.075, lookY = -s.parY * 0.05, breathe = calm ? 0 : Math.sin(now * 1.1) * 0.008

    if (st.leaving) { depart(t, dt, now); return }
    if (stage === 'arrival') {
      if (calm && t < LANDED) tale.t = LANDED
      const T = tale.t, down = T - TOUCH
      descend(T, dt)
      if (T > 3.4 && T < TOUCH) for (let i = 0; i < 5; i++) { // loose grains race out under the blast, never high enough to veil the hull
        const w = Math.random() * 6.28, r = 2 + Math.random() * 2, sp = 9 + Math.random() * 7
        a.set(PARKED.x + Math.cos(w) * r, 0, PARKED.z + Math.sin(w) * r); a.y = getTerrainHeight(a.x, a.z) + 0.08
        emit(a, Math.cos(w) * sp, 0.6 + Math.random() * 2.6, Math.sin(w) * sp, { life: 0.5 + Math.random() * 0.6, size: 0.012 + Math.random() * 0.02, color: SAND, glow: 0, gravity: -6 })
      }
      // camera: a tripod low on the slope that follows the ship in with a little lag, then glides to the traveller's place
      a.copy(ship.position); a.y += 1.9 - 1.5 * step(2.4, 3.6, T) * (1 - step(4.1, TOUCH, T)) // drops its eye to take in the lit sand
      b.copy(a).sub(s.look).multiplyScalar(81).addScaledVector(s.lookV, -18) // critically damped
      s.lookV.addScaledVector(b, dt); s.look.addScaledVector(s.lookV, dt)
      const g = step(HOLD, LANDED - 0.1, T)
      aim(LOW, s.look, q1)
      if (s.known) boardCarpet(now)
      const seat = s.known ? c.copy(SEAT).add(carpet.position) : EYE
      cam.position.lerpVectors(LOW, seat, g)
      cam.quaternion.slerpQuaternions(q1, s.known ? face(-0.1) : face(-0.27 + lookY * g, lookX * g), g)
      if (!calm) {
        const shake = Math.exp(-ship.position.distanceTo(LOW) / 14) * 0.02 * rig.vtol
        cam.position.x += Math.sin(now * 47) * shake; cam.position.y += Math.sin(now * 61 + 1) * shake
        if (down > 0) cam.position.y -= 0.09 * Math.sin(down * 32) * Math.exp(-down * 13) // the thud comes up through the sand
      }
      fov(THREE.MathUtils.lerp(54 - 8 * step(2.4, TOUCH, T), s.known ? 66 : 60, g))
      if (!s.known) restLamp()
      if (T >= LANDED) { if (s.known) { useArabian.setState({ docked: true, welcome: true }); go('flight') } else go('buried') }
    } else if (stage === 'buried' || stage === 'raise' || stage === 'rub') {
      parkShip()
      const rise = stage === 'buried' ? 0 : stage === 'raise' ? step(0.15, 1.9, t) : 1
      cam.position.copy(EYE); cam.position.y += breathe
      cam.quaternion.copy(face(THREE.MathUtils.lerp(-0.27, -0.07, rise) + lookY, lookX))
      fov(60)
      restLamp()
      if (stage === 'buried') {
        if (Math.random() < dt * 9) emit(a.copy(LAMP_REST).add(b.set(rnd(0.25), 0.02, rnd(0.2))), rnd(0.05), 0.12 + Math.random() * 0.16, rnd(0.05), { life: 2 + Math.random() * 1.4, size: 0.006 + Math.random() * 0.008, color: Math.random() < 0.25 ? TEAL : GOLD, glow: 1 })
        tale.glow = 1.1 + Math.sin(now * 2.1) * 0.5
      } else {
        // out of the sand, up in an arc, to rest between the traveller's hands
        held(a, 0, -0.1 + breathe, -0.78)
        lamp.scale.setScalar(1.4 - 0.4 * rise)
        lamp.position.lerp(a, rise); lamp.position.y += Math.sin(rise * Math.PI) * 0.16
        q1.setFromEuler(e1.set(0.16 + tale.spin * 0.1, 0.32 + tale.spin * 0.42, tale.spin * 0.12 + Math.sin(now * 0.9) * 0.02)).premultiply(cam.quaternion)
        lamp.quaternion.slerp(q1, rise)
        tale.spin *= 1 - damp(4, dt)
        mound.value = 1 - step(0.1, 0.9, stage === 'raise' ? t : 9) * 0.78
        tale.glow = 0.5 + tale.heat * 2.2
      }
      if (stage === 'raise') {
        cue(0, 0, () => arabianAudio.sandBrush()); cue(1, 0.3, () => arabianAudio.sandBrush()); cue(2, 0.65, () => arabianAudio.sandBrush())
        if (t < 1.6) for (let i = 0; i < 9; i++) emit(a.copy(lamp.position).add(b.set(rnd(0.17), -0.04 + rnd(0.05), rnd(0.09))), rnd(0.28), rnd(0.2), rnd(0.28), { life: 0.5 + Math.random() * 0.45, size: 0.004 + Math.random() * 0.007, color: SAND, glow: 0, gravity: -6.5 })
        if (t >= 1.95) go('rub')
      }
      if (stage === 'rub') {
        if (s.holdR) rub(dt * 0.9, Math.sin(now * 9) * 26)
        tale.wisp = tale.heat * 0.85
      }
    } else if (stage === 'genie' || stage === 'mount') {
      parkShip()
      const out = stage === 'mount'
      cam.position.copy(EYE); cam.position.y += breathe
      // the gift: once he has said so (or the traveller cannot wait), the carpet unrolls at their feet
      if (st.granted || out) {
        if (s.gift === 0) arabianAudio.carpetWhoosh()
        s.gift += dt
        tale.unroll = calm ? 1 : step(0.05, 1.25, s.gift)
        ripple.amp = 0.5 + 0.5 * step(0.8, 1.8, s.gift); ripple.speed = 0.15
        carpet.position.copy(HOVER); carpet.position.y += Math.sin(now * 1.4) * 0.03
        carpet.quaternion.identity()
        if (tale.unroll > 0.9) carpetAt.value.set(carpet.position.x, carpet.position.y, carpet.position.z, 0)
        if (s.gift < 1.4) for (let i = 0; i < 5; i++) emit(a.set(rnd(1.1), FLOOR + 0.78, HOVER.z + THREE.MathUtils.lerp(1.8, -1.8, tale.unroll) + rnd(0.15)), rnd(0.7), 0.4 + Math.random() * 1.2, -0.5 + rnd(0.5), { life: 0.6 + Math.random() * 0.9, size: 0.012 + Math.random() * 0.022, color: GOLD, glow: 1 })
      }
      const tilt = THREE.MathUtils.lerp(THREE.MathUtils.lerp(-0.07, 0.08, out ? 1 : step(0.2, 1.8, t)), -0.1, step(0.1, 1.5, s.gift))
      cam.quaternion.copy(face(tilt + lookY, lookX))
      fov(62, damp(3, dt))
      mound.value = 0.22
      if (!out) {
        cue(0, 0, () => arabianAudio.genieWhoosh()); cue(1, 1.2, () => arabianAudio.registerChime())
        // the lamp sinks to one side so nothing blocks the genie
        held(a, 0, -0.1, -0.78); held(b, -0.72, -0.33, -1.05); lamp.position.lerpVectors(a, b, step(0.1, 1.4, t))
        q1.setFromEuler(e1.set(0.1, 0.3 + step(0.1, 1.4, t) * 0.5, Math.sin(now * 0.9) * 0.03)).premultiply(cam.quaternion)
        lamp.quaternion.slerp(q1, damp(6, dt))
        tale.heat = 1 - step(1.5, 4, t) * 0.65
        tale.wisp = 0.85 * (1 - step(2.2, 4, t))
        tale.vortex = step(0.1, 0.9, t) * (1 - step(1.9, 3.6, t) * 0.88)
        tale.form = step(0.9, 2.9, t)
        genie.copy(GENIE_AT)
        if (t < 2.8) for (let i = 0; i < 3; i++) { // threads of light from the lamp into the column
          const l = Math.random(); a.lerpVectors(spout, c.copy(GENIE_AT).setY(FLOOR + 1.2 + Math.random() * 2.4), l); a.y += Math.sin(l * Math.PI) * 0.35
          emit(a, rnd(0.4), rnd(0.4), -1.2, { life: 0.5 + Math.random() * 0.8, size: 0.01 + l * 0.045, color: Math.random() < 0.5 ? TEAL : GOLD, glow: 1 })
        }
        tale.glow = 7 * step(0, 0.5, t) * (1 - 0.4 * step(1.8, 3.2, t))
        if (t > 1.1 && !st.speaking) useArabian.setState({ speaking: true }) // out of the thick of the smoke
      } else {
        // the genie streams away to the corner of the eye, the traveller steps on
        const fly = step(0, 0.9, t) // with the sprite's own shrink into the launcher (Stage's exit, .ar-emerge)
        held(b, 0.92 * 1.7 * Math.tan((cam.fov * DEG) / 2) * cam.aspect, -0.86 * 1.7 * Math.tan((cam.fov * DEG) / 2), -1.7)
        genie.lerpVectors(a.copy(GENIE_AT).setY(FLOOR + 1.9), b, fly); genie.y += Math.sin(fly * Math.PI) * 0.9
        tale.form = 1 - step(0.6, 1.6, t); tale.vortex = 0.12 * (1 - step(0, 0.5, t))
        if (fly > 0.02 && fly < 0.995) for (let i = 0; i < 8; i++) emit(a.copy(genie).add(b.set(rnd(0.5), rnd(1.1), rnd(0.4)).multiplyScalar(1 - 0.93 * fly)), rnd(0.3), rnd(0.3), rnd(0.3), { life: 0.7 + Math.random() * 0.8, size: 0.012 + 0.04 * (1 - fly), color: Math.random() < 0.65 ? TEAL : GOLD, glow: 1 })
        if (t > 0.85 && !st.docked) useArabian.setState({ docked: true })
        tale.glow = 3 * (1 - step(1, 2.4, t)) + 1.2
        // step aboard
        const on = step(2.0, 3.7, t)
        cam.position.lerp(b.copy(SEAT).add(carpet.position), on); cam.position.y += Math.sin(on * Math.PI) * 0.12
        held(a, -0.72, -0.33, -1.05); lamp.position.lerpVectors(a, b.set(0.62, 0.12, -0.95).add(carpet.position), step(1.7, 3.2, t))
        lamp.quaternion.slerp(q1.setFromEuler(e1.set(0, 0.5, 0)), damp(3, dt))
        tale.wisp = 0; tale.heat = 0.3 * (1 - step(1, 3, t))
        if (t >= 3.8) {
          Object.assign(flight, { x: carpet.position.x, y: carpet.position.y, z: carpet.position.z, yaw: 0, pitch: -0.1, speed: 0 })
          s.yaw = 0; s.vel.set(0, 0, 0)
          go('flight')
        }
      }
    } else fly(dt, now)
    magic.copy(stage === 'genie' ? a.copy(GENIE_AT).setY(FLOOR + 2.3).add(b.set(0, 0, 1.6)) : stage === 'flight' ? carpet.position : lamp.position)
    if (stage !== 'genie') magic.y += 0.35
  }, -1)

  function restLamp() {
    lamp.position.copy(LAMP_REST); lamp.scale.setScalar(1.4) // larger while half buried, so it reads at a glance
    lamp.quaternion.setFromEuler(e1.set(0.34, 0.55, 0.3)) // half sunk, spout lifting out of the sand
  }
  // a returning traveller's carpet, already open and waiting, with the lamp aboard
  function boardCarpet(now: number) {
    tale.unroll = 1; ripple.amp = 0.75; ripple.speed = 0.15
    carpet.position.copy(HOVER); carpet.position.y += Math.sin(now * 1.3) * 0.05
    carpet.quaternion.identity()
    carpetAt.value.set(HOVER.x, HOVER.y, HOVER.z, 0)
    lamp.scale.setScalar(1)
    lamp.position.set(0.62, 0.12, -0.95).add(carpet.position)
    lamp.quaternion.setFromEuler(e1.set(0, 0.5, 0))
  }
  // The way home. The camera drops into the sand behind the parked ship as a portal opens ahead of her nose; she lifts,
  // burns for it, and the white takes over at the threshold.
  function depart(T: number, dt: number, now: number) {
    cue(0, BREACH, () => leave('arabian-nights', 0.36))
    tale.form *= 1 - damp(6, dt); tale.vortex *= 1 - damp(6, dt); tale.wisp *= 1 - damp(6, dt); tale.glow *= 1 - damp(4, dt)

    parkShip()
    tale.portal = step(0.3, 1.5, T)
    rig.settle = 1 - step(0.5, 1.3, T)
    // the belly jets lift her straight off the sand, then hand over to the rear engines for the climb
    const lit = Math.min(1, Math.max(0, (T - JETS) / 0.7))
    setVtolIntensity(lit * (2 - lit) * (1 - step(BURN, BURN + 0.65, T)))
    tale.wash = T < JETS + 0.1 || T > 3.7 ? -1 : T - JETS - 0.1
    rig.throttle += 0.35 * step(0.5, 1.15, T) + 2.1 * step(BURN, BURN + 0.75, T)
    const up = 7 * step(LIFT, 2.6, T), u = Math.pow(Math.max(0, (T - BURN) / (4.15 - BURN)), 2.4), w = 1 - u
    q1.copy(ship.quaternion)
    ship.position.set(0, 0, 0).addScaledVector(PARKED, w * w).addScaledVector(BEND, 2 * w * u).addScaledVector(OUT, u * u)
    ship.position.y += up - 7 * u // the climb is folded into the run-in, so she still meets the portal dead centre
    a.set(0, 0, 0).addScaledVector(PARKED, -w).addScaledVector(BEND, w - u).addScaledVector(OUT, u).normalize() // heading
    aim(ship.position, b.copy(ship.position).add(a), q2)
    ship.quaternion.slerpQuaternions(q1, q2, step(1.7, 2.9, T))
    const past = -portalClip.plane.distanceToPoint(ship.position) // metres her middle is beyond the portal's face
    portalClip.on = past > -20; portalClip.gone = past > THROUGH
    const sway = step(LIFT, 1.6, T) * (1 - step(2.6, 3.4, T))
    ship.quaternion.multiply(q1.setFromEuler(e1.set(0.13 * sway, 0, Math.sin(now * 2.3) * 0.035 * sway)))
    if (T > LIFT - 0.15 && T < 2.5) for (let i = 0; i < 6; i++) {
      const r = Math.random() * 6.28, d = 2 + Math.random() * 2.5, sp = 8 + Math.random() * 11
      emit(b.set(PARKED.x + Math.cos(r) * d, FLOOR + 0.1, PARKED.z + Math.sin(r) * d), Math.cos(r) * sp, 0.6 + Math.random() * 2.8, Math.sin(r) * sp, { life: 0.8 + Math.random(), size: 0.02 + Math.random() * 0.03, color: SAND, glow: 0, gravity: -5 })
    }

    // camera: watches from the sand, then falls in behind and a little below her
    const chase = step(2.1, 3.3, T), g = s.near ? step(0, 0.95, T) : T < 0.27 ? 0 : 1
    b.copy(ship.position).addScaledVector(a, -15); b.y = Math.max(b.y - 2.4, getTerrainHeight(b.x, b.z) + 1)
    cam.position.lerpVectors(WATCH, b, chase)
    // she goes in alone: the camera eases to a stop on the desert side of the portal
    const gap = portalClip.plane.distanceToPoint(cam.position)
    cam.position.addScaledVector(FACE, Math.max(0, EYE_STOP + 5 * Math.log1p(Math.exp((gap - EYE_STOP) / 5)) - gap))
    c.copy(ship.position); c.y += 3.2 * (1 - chase); c.addScaledVector(a, 24 * chase)
    aim(cam.position, c, cam.quaternion)
    if (g < 1) { // turned by heading and pitch, never through a roll
      e1.setFromQuaternion(cam.quaternion)
      cam.quaternion.setFromEuler(e1.set(THREE.MathUtils.lerp(s.fromPitch, e1.x, g), s.fromYaw + wrapPi(e1.y - s.fromYaw) * g, 0))
      cam.position.lerpVectors(s.from, WATCH, g)
    }
    const shake = 0.022 * step(0.6, 1.3, T) + 0.05 * step(2.6, BREACH, T)
    cam.position.x += Math.sin(now * 47) * shake; cam.position.y += Math.sin(now * 61 + 1) * shake
    fov(g < 1 ? cam.fov + (50 - cam.fov) * damp(6, dt) : 50 + 28 * step(2.2, BREACH + 0.15, T))
  }

  function fly(dt: number, now: number) {
    const K = s.keys, has = (...k: string[]) => (k.some((x) => K.has(x)) ? 1 : 0)
    tale.unroll = 1; tale.form = 0; tale.vortex = 0; tale.wisp = 0
    parkShip()
    // steering: A/D and left/right turn, the mouse turns too
    const turn = has('KeyA', 'ArrowLeft') - has('KeyD', 'ArrowRight')
    s.yawRate += (turn * 1.05 - s.yawRate) * damp(4, dt)
    flight.yaw += s.yawRate * dt
    const boost = has('ShiftLeft', 'ShiftRight')
    flight.boost += (boost - flight.boost) * damp(3, dt)
    const go = has('KeyW', 'ArrowUp') - has('KeyS', 'ArrowDown') * 0.55, lift = has('Space') - has('KeyC', 'ControlLeft', 'ControlRight')
    const top = CRUISE + (BOOST - CRUISE) * flight.boost, cp = Math.cos(flight.pitch)
    a.set(-Math.sin(flight.yaw) * cp, Math.sin(flight.pitch + 0.1) * (go > 0 ? 1 : 0.4), -Math.cos(flight.yaw) * cp).multiplyScalar(go * top)
    a.y += lift * 10
    s.vel.lerp(a, damp(go || lift ? 1.9 : 1.25, dt))
    // the desert's edge pushes back softly
    const ex = flight.x - CENTER.x, ez = flight.z - CENTER.z, er = Math.hypot(ex, ez)
    if (er > BOUNDS) { const p = (er - BOUNDS) * 1.6; s.vel.x -= (ex / er) * p * dt * 6; s.vel.z -= (ez / er) * p * dt * 6 }

    // slide along walls: try each axis on its own
    const body = 1.5, blocked = (x: number, z: number) => {
      for (const [ox, oz] of [[0, 0], [body, 0], [-body, 0], [0, body], [0, -body]]) if (solidTop(x + ox, z + oz) > flight.y - 0.5) return true
      return false
    }
    const nx = flight.x + s.vel.x * dt, nz = flight.z + s.vel.z * dt, stuck = blocked(flight.x, flight.z)
    if (stuck) flight.y += 14 * dt // lifted clear rather than trapped
    if (stuck || !blocked(nx, flight.z)) flight.x = nx; else s.vel.x *= 0.2
    if (stuck || !blocked(flight.x, nz)) flight.z = nz; else s.vel.z *= 0.2
    flight.y += s.vel.y * dt
    // skim: the lowest height looks a little ahead so the carpet rides over crests
    const look = 0.35
    const ground = Math.max(getTerrainHeight(flight.x, flight.z), getTerrainHeight(flight.x + s.vel.x * look, flight.z + s.vel.z * look)) + MIN_CLEAR
    let floor = ground
    const roof = solidTop(flight.x, flight.z); if (roof <= flight.y - 0.5) floor = Math.max(floor, roof + 1.2)
    if (flight.y < floor) { flight.y += (floor - flight.y) * damp(9, dt); if (s.vel.y < 0) s.vel.y *= 0.6 }
    flight.y = Math.max(flight.y, getTerrainHeight(flight.x, flight.z) + 0.7)
    if (flight.y > CEILING) { flight.y = CEILING; s.vel.y = Math.min(0, s.vel.y) }
    flight.speed = Math.hypot(s.vel.x, s.vel.z)

    // the cloth follows the heading a beat late and leans into it
    const lag = wrapPi(flight.yaw - s.yaw), before = s.yaw
    s.yaw += lag * damp(5.5, dt)
    const rate = (s.yaw - before) / dt
    s.roll += (Math.max(-12, Math.min(12, rate * 11)) * DEG - s.roll) * damp(4.5, dt)
    const fwd = -Math.sin(s.yaw) * s.vel.x - Math.cos(s.yaw) * s.vel.z
    s.tiltF += (Math.max(-0.2, Math.min(0.2, s.vel.y * 0.013 - fwd * 0.0022)) - s.tiltF) * damp(3.5, dt)
    const bob = calm ? 0 : Math.sin(now * 1.3) * 0.05
    carpet.position.set(flight.x, flight.y + bob, flight.z)
    carpet.quaternion.setFromEuler(e1.set(s.tiltF, s.yaw, s.roll))
    carpetAt.value.set(carpet.position.x, carpet.position.y, carpet.position.z, s.yaw)
    const windy = Math.min(1, flight.speed / BOOST)
    ripple.speed = 0.15 + windy * 0.85; ripple.amp = 0.75 + windy * 0.75

    cam.position.copy(SEAT).applyQuaternion(q1.setFromEuler(e1.set(s.tiltF * 0.55, s.yaw, s.roll * 0.4))).add(carpet.position)
    cam.quaternion.setFromEuler(e1.set(flight.pitch, flight.yaw, s.roll * 0.42))
    if (!calm && flight.boost > 0.05) { const k = flight.boost * windy * 0.006; cam.position.x += Math.sin(now * 43) * k; cam.position.y += Math.sin(now * 57) * k }
    fov(66 + windy * 5 + flight.boost * windy * 11, damp(5, dt))
    lamp.position.set(0.62, 0.12, -0.95).applyQuaternion(carpet.quaternion).add(carpet.position)
    lamp.quaternion.setFromEuler(e1.set(0, 0.5, 0)).premultiply(carpet.quaternion)
    tale.glow = 0.9; tale.heat = 0.12

    // stardust streams off both rear corners
    s.trail += dt * (4 + windy * 46)
    while (s.trail > 1) {
      s.trail--
      const side = Math.random() < 0.5 ? -1 : 1
      a.set(side * (0.9 + Math.random() * 0.25), 0.02, -1.6 + Math.random() * 2.6).applyQuaternion(carpet.quaternion).add(carpet.position)
      emit(a, s.vel.x * 0.55 + rnd(0.3), s.vel.y * 0.4 + rnd(0.25) + 0.15, s.vel.z * 0.55 + rnd(0.3), { life: 0.9 + Math.random() * 1.2, size: 0.01 + Math.random() * 0.018, color: Math.random() < 0.2 ? TEAL : GOLD, glow: 1 })
    }
    arabianAudio.flightWind(windy)

    // nearest gate, with a little hysteresis so the banner never flickers at the edge
    const st = useArabian.getState()
    let gate: PalaceId | null = null
    for (const e of ARABIAN_EVENTS) {
      const g = gates[e.id], d = Math.hypot(g.x - flight.x, g.z - flight.z)
      if (d <= GATE_RANGE + (st.gate === e.id ? 4 : 0) && flight.y - g.y < 34) gate = e.id
    }
    if (gate !== st.gate) useArabian.setState({ gate })
    const far = PARKED.distanceTo(carpet.position), aboard = !gate && far < (st.aboard ? UNBOARD : BOARD)
    if (aboard !== st.aboard) useArabian.setState({ aboard })
  }

  // Behind the cover: look every way once with everything visible, so shaders, textures and shadows are on the GPU.
  const frame = useRef(0)
  function warmUp() {
    const f = frame.current++
    if (s.known) boardCarpet(0); else restLamp()
    parkShip()
    genie.copy(GENIE_AT); carpet.position.copy(HOVER)
    cam.position.copy(EYE).setY(EYE.y + 3)
    cam.quaternion.copy(face(f % 2 ? 0.1 : -0.12, -(f === 8 ? 3 : f) * (Math.PI / 4)))
    portalClip.on = f === 8; portalClip.plane.constant = 1e4 // a second look at the ship, as the portal will cut it
    setVtolIntensity(0.01) // draws the belly jets too
    if (f >= 9) { tale.warm = false; portalClip.on = false; setVtolIntensity(0); tale.t = 0; rig.settle = 0; rig.throttle = 1.5; useArabian.setState({ ready: true }) }
  }
  return null
}
