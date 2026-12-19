import gsap from 'gsap'
import { AnimatePresence, motion } from 'framer-motion'
import { useEffect, useMemo, useRef, useState } from 'react'
import { AVATAR_ANCHOR, AVATAR_SIZE, Avatar, type AvatarMotion } from '../art/avatars/Avatar'
import TimeMachine, { TM_SIZE, timeMachineAt } from '../art/TimeMachine'
import { createCamera, follow, shake, snap, swoop } from '../engine/camera'
import Diorama from '../engine/Diorama'
import { input } from '../engine/input'
import { damp } from '../engine/loop'
import { Particles } from '../engine/particles'
import { createBody, stepBody, type Area } from '../engine/player'
import type { FestEvent } from '../lib/api'
import { useGame } from '../store/useGame'
import Dialogue from '../ui/Dialogue'
import EventSheet from '../ui/EventSheet'
import Joystick from '../ui/Joystick'
import Prompt from '../ui/Prompt'
import { ERAS } from './eras'
import type { GuideMotion, WorldConfig } from './types'
import { Waypoint, useEdgeArrow } from './Waypoint'
import WorldHud from './WorldHud'
import './world.css'

// The shared world shell: landing cinematic, walking, the guide + companion flow, pavilions, mount and waypoint
// navigation, return to the time machine. An era is a WorldConfig (art + characters); nothing here is era specific.

const SCALE = 0.6 // avatar size, same as the hub
const NEAR_R = 120 // pavilion entrance and door proximity
const ARRIVE_R = 100
const touch = matchMedia('(pointer: coarse)').matches
const ease = (p: number) => 1 - (1 - p) * (1 - p)

type Mode = 'cine' | 'play' | 'tele' | 'board'
type Stage = null | 'intro' | 'menu' | 'events' | 'how'
type Pending = null | 'board' | { pav: number }

export default function World({ config }: { config: WorldConfig }) {
  const { w: W, h: H, era } = config
  const ER = ERAS[era]
  const user = useGame((s) => s.user)
  const go = useGame((s) => s.go)
  const events = useGame((s) => s.events)
  const met = useGame((s) => !!s.met[era])
  const meet = useGame((s) => s.meet)
  const setNavMode = useGame((s) => s.setNavMode)
  const openEvent = useGame((s) => s.openEvent)
  const sheetId = useGame((s) => s.activeEventId)

  const tm = useMemo(() => timeMachineAt(config.landing.x, config.landing.y), [config])
  const area = useMemo<Area>(() => ({ w: W, h: H, solids: [...config.solids, ...tm.solids, ...config.pavilions.flatMap((p) => p.solids)] }), [config, tm, W, H])
  const camera = useMemo(() => createCamera(), [])
  const vfx = useMemo(() => new Particles(), [])
  const body = useMemo(() => createBody(tm.inside.x, tm.inside.y, 'down'), [tm])
  const walk = useMemo<AvatarMotion>(() => ({ moving: 0, facing: 'down' }), [])
  const rideM = useMemo<AvatarMotion>(() => ({ moving: 0, facing: 'down' }), [])
  const guideM = useMemo<GuideMotion>(() => ({ facing: 'down', wave: 0 }), [])
  const layers = useMemo(() => (config.backdrop ? [config.backdrop, ...config.layers] : config.layers), [config])
  const eventsOf = useMemo<(FestEvent | undefined)[]>(() => config.pavilions.map((p) => events.find((e) => e.id === p.eventId)), [config, events])
  const first = user?.name.trim().split(/\s+/)[0] || 'traveller'
  const edge = useEdgeArrow(era)

  const playerEl = useRef<HTMLDivElement>(null)
  const mountEl = useRef<HTMLDivElement>(null)
  const guideEl = useRef<HTMLDivElement>(null)
  const shipEl = useRef<HTMLDivElement>(null)
  const shadowEl = useRef<HTMLDivElement>(null)
  const clickEl = useRef<HTMLDivElement>(null)

  const [mode, setModeState] = useState<Mode>('cine')
  const [hover, setHover] = useState(true)
  const [doorOpen, setDoorOpen] = useState(false)
  const [stage, setStage] = useState<Stage>(null)
  const [pick, setPick] = useState<FestEvent | null>(null)
  const [guideOn, setGuideOn] = useState(false)
  const [guideMounted, setGuideMounted] = useState(false)
  const [riding, setRiding] = useState(false)
  const [mountOn, setMountOn] = useState(false)
  const [nearPav, setNearPav] = useState(-1)
  const [nearDoor, setNearDoor] = useState(false)
  const [target, setTarget] = useState(-1)
  const [fade, setFade] = useState<'in' | 'out' | null>(null)
  const [skipHint, setSkipHint] = useState(true)
  const lastPav = useRef(0)
  if (nearPav >= 0) lastPav.current = nearPav

  // everything the frame loop reads or writes lives in one ref: no React state per frame
  const S = useRef({
    mode: 'cine' as Mode,
    inited: false,
    reduced: matchMedia('(prefers-reduced-motion: reduce)').matches,
    cin: { shipY: -1500, shadow: 0, walk: 0 },
    skipped: false,
    t: 0,
    dialogue: false,
    cool: 0,
    pending: null as Pending,
    near: -1,
    nearDoor: false,
    riding: false,
    mountK: 0,
    vanish: 1,
    target: -1,
    guide: { x: 0, y: 0 },
    trail: 0,
    amb: [] as number[],
    sheet: false,
    tl: null as null | gsap.core.Timeline,
  }).current

  const setMode = (m: Mode) => {
    S.mode = m
    setModeState(m)
  }

  // ---------- landing cinematic ----------
  useEffect(() => {
    const cx = config.landing.x
    const by = config.landing.y
    const cin = S.cin
    cin.shipY = -1500
    cin.shadow = 0
    cin.walk = 0
    S.skipped = false
    camera.following = false
    snap(camera, cx, by - 260, W, H)
    const end = () => {
      setHover(false)
      setDoorOpen(true)
      setSkipHint(false)
      camera.following = true
      setMode('play')
    }
    const tl = gsap.timeline({ onComplete: end })
    S.tl = tl
    tl.to(cin, { shipY: 0, shadow: 1, duration: 1.6, ease: 'power2.out' }, 0.3)
      .call(() => {
        setHover(false)
        if (S.skipped) return
        config.landingVfx(vfx, camera, { x: cx, y: by })
      }, [], 1.9)
      .call(() => setDoorOpen(true), [], 2.3)
      .to(cin, { walk: 1, duration: 0.95, ease: 'power1.inOut' }, 2.6)
    const skip = () => {
      if (S.mode !== 'cine' || S.skipped) return
      S.skipped = true
      tl.progress(1)
    }
    if (S.reduced) {
      S.skipped = true
      tl.progress(1)
      setFade('in')
    }
    const k = () => skip()
    const id = window.setTimeout(() => {
      window.addEventListener('keydown', k)
      window.addEventListener('pointerdown', k)
    }, 350)
    return () => {
      clearTimeout(id)
      window.removeEventListener('keydown', k)
      window.removeEventListener('pointerdown', k)
      tl.kill()
    }
  }, [config, camera, vfx, W, H, S])

  // ---------- helpers ----------
  const busy = mode !== 'play' || stage !== null
  const dismountNow = (puff = true) => {
    if (!S.riding) return
    S.riding = false
    setRiding(false)
    if (puff) {
      config.guide.puff(vfx, body.x, body.y - 20)
      vfx.emit('sparkle', body.x, body.y - 20, 12)
    }
    window.setTimeout(() => !S.riding && setMountOn(false), 320)
  }
  const mountNow = () => {
    if (S.riding) return
    S.riding = true
    setMountOn(true)
    setRiding(true)
    config.guide.puff(vfx, body.x, body.y - 20)
    vfx.emit('sparkle', body.x, body.y - 20, 12)
  }
  const toggleRide = () => {
    if (S.mode !== 'play' || S.dialogue) return
    if (S.riding) dismountNow()
    else mountNow()
  }

  const summon = () => {
    if (S.mode !== 'play' || S.dialogue) return
    S.dialogue = true
    input.target = null
    S.pending = null
    const side = body.x + 150 < W - 200 ? 1 : -1
    S.guide.x = body.x + side * 150
    S.guide.y = body.y
    guideM.facing = side > 0 ? 'left' : 'right'
    setGuideMounted(true)
    setGuideOn(true)
    config.guide.puff(vfx, S.guide.x, S.guide.y - 60)
    vfx.emit('sparkle', S.guide.x, S.guide.y - 60, 18)
    const met0 = useGame.getState().met[era]
    gsap.delayedCall(S.reduced ? 0.05 : 0.6, () => setStage(met0 ? 'menu' : 'intro'))
  }
  const endTalk = (after?: () => void) => {
    setStage(null)
    S.dialogue = false
    input.clearPressed()
    S.cool = 0.35
    config.guide.puff(vfx, S.guide.x, S.guide.y - 60)
    setGuideOn(false)
    window.setTimeout(() => setGuideMounted(false), 350)
    after?.()
  }

  const startAuto = (i: number) => {
    const p = config.pavilions[i]
    S.pending = null
    input.target = null
    setMode('tele')
    const sp = { v: 1 }
    vfx.emit('sparkle', body.x, body.y - 60, 28)
    vfx.emit('genieSmoke', body.x, body.y - 40, 8, 40, 20)
    const tl = gsap.timeline({
      onComplete: () => {
        setMode('play')
      },
    })
    S.tl = tl
    tl.to(sp, { v: 0, duration: 0.4, ease: 'power2.in', onUpdate: () => (S.vanish = sp.v) })
      .call(() => {
        body.x = p.x
        body.y = p.y
        body.vx = body.vy = 0
        body.facing = 'up'
        if (S.riding) dismountNow(false)
        swoop(camera, p.x, p.y, W, H, S.reduced ? 0.01 : 1.5)
      }, [], 0.45)
      .call(() => {
        vfx.emit('sparkle', p.x, p.y - 70, 32)
        vfx.emit('genieSmoke', p.x, p.y - 40, 6, 40, 20)
      }, [], S.reduced ? 0.5 : 1.75)
      .to(sp, { v: 1, duration: 0.45, ease: 'power2.out', onUpdate: () => (S.vanish = sp.v) }, S.reduced ? 0.5 : 1.75)
  }
  const startManual = (i: number) => {
    S.pending = null
    S.target = i
    setTarget(i)
    mountNow()
  }
  const choose = (id?: string) => {
    if (stage === 'intro') {
      meet(era)
      setStage('menu')
    } else if (stage === 'menu') {
      if (id === 'events') setStage('events')
      else endTalk()
    } else if (stage === 'events') {
      const e = events.find((x) => x.id === id)
      if (e) {
        setPick(e)
        setStage('how')
      } else setStage('menu')
    } else if (stage === 'how') {
      const i = config.pavilions.findIndex((p) => p.eventId === pick?.id)
      if (id === 'auto' && i >= 0) {
        setNavMode('auto')
        endTalk(() => startAuto(i))
      } else if (id === 'manual' && i >= 0) {
        setNavMode('manual')
        endTalk(() => startManual(i))
      } else setStage('events')
    }
  }

  const board = () => {
    if (S.mode === 'board') return
    S.pending = null
    input.target = null
    S.target = -1
    setTarget(-1)
    if (S.riding) dismountNow(false)
    setMode('board')
    S.t = 0
    setNearDoor(false)
    setNearPav(-1)
  }
  const returnToShip = () => {
    if (S.mode !== 'play' || S.dialogue) return
    const d = Math.hypot(body.x - tm.door.x, body.y - tm.door.y)
    if (d > 1500) {
      setMode('board')
      S.t = 99 // skip the walk, straight to the fade
      S.target = -1
      setTarget(-1)
      setFade('out')
      window.setTimeout(() => go('cockpit'), 650)
    } else {
      S.pending = 'board'
      input.target = { x: tm.door.x, y: tm.door.y }
    }
  }
  const ripple = (x: number, y: number) => {
    const el = clickEl.current
    if (!el) return
    el.style.transform = `translate3d(${x}px, ${y}px, 0)`
    el.classList.remove('go')
    void el.offsetWidth
    el.classList.add('go')
  }
  const onPointer = (x: number, y: number) => {
    if (S.mode !== 'play' || S.dialogue || S.sheet) return
    const pi = config.pavilions.findIndex((p) => Math.abs(x - p.x) < 130 && y > p.y - 320 && y < p.y + 30)
    if (pi >= 0) {
      if (S.near === pi) openEvent(config.pavilions[pi].eventId)
      else {
        input.target = { x: config.pavilions[pi].x, y: config.pavilions[pi].y }
        S.pending = { pav: pi }
      }
      return
    }
    if (Math.abs(x - tm.door.x) < 110 && y > tm.top + 400 && y < tm.door.y + 10) {
      if (S.nearDoor) board()
      else {
        input.target = { x: tm.door.x, y: tm.door.y }
        S.pending = 'board'
      }
      return
    }
    S.pending = null
    input.target = { x, y }
    ripple(x, y)
    vfx.emit('sparkle', x, y, 12)
  }

  // ---------- frame loop ----------
  const onTick = (dt: number) => {
    if (!S.inited) {
      S.inited = true
      S.amb = config.ambient?.map(() => 0) ?? []
    }
    S.cool = Math.max(0, S.cool - dt)
    const sheet = useGame.getState().activeEventId !== null
    if (S.sheet && !sheet) S.cool = 0.4
    S.sheet = sheet

    let opacity = 1
    let scale = SCALE
    let z = Math.round(body.y)
    const m = S.mode

    if (m === 'cine') {
      const c = S.cin
      if (shipEl.current) shipEl.current.style.transform = `translate3d(0, ${c.shipY.toFixed(1)}px, 0)`
      if (shadowEl.current) {
        shadowEl.current.style.opacity = (c.shadow * 0.9).toFixed(2)
        shadowEl.current.style.transform = `translate3d(0,0,0) scale(${(0.35 + 0.65 * c.shadow).toFixed(3)})`
      }
      const k = c.walk
      body.x = tm.door.x
      body.y = tm.inside.y + (config.landing.y + 50 - tm.inside.y) * ease(k)
      body.facing = 'down'
      body.moving = k > 0 && k < 1 ? 1 : 0
      opacity = Math.min(1, k * 4)
      scale = SCALE * (0.65 + 0.35 * Math.min(1, k * 1.6))
      z = k < 0.5 ? Math.round(tm.z + 20) : z
    } else if (m === 'board') {
      S.t += dt
      if (S.t < 0.4) {
        body.x = damp(body.x, tm.door.x, 10, dt)
        body.y = damp(body.y, tm.door.y, 10, dt)
        body.facing = 'up'
        body.moving = 1
      } else if (S.t < 90) {
        const k = ease(Math.min(1, (S.t - 0.4) / 0.8))
        body.x = tm.door.x
        body.y = tm.door.y + (tm.inside.y - tm.door.y) * k
        body.facing = 'up'
        body.moving = 1
        opacity = 1 - k
        scale = SCALE * (1 - 0.35 * k)
        z = Math.round(tm.z + 20)
        if (S.t > 1.2 && S.t < 50) {
          S.t = 50
          setFade('out')
          window.setTimeout(() => go('cockpit'), 550)
        }
      }
    } else if (m === 'tele') {
      body.moving = 0
      opacity = S.vanish
      input.clearPressed()
    } else if (S.dialogue || sheet) {
      body.vx = body.vy = 0
      body.moving = damp(body.moving, 0, 10, dt)
      input.clearPressed()
    } else {
      stepBody(body, dt, area, S.riding ? config.mount.mountSpeed : config.mount.walkSpeed)
    }

    follow(camera, body.x, body.y, W, H, dt)
    S.mountK = damp(S.mountK, S.riding ? 1 : 0, 12, dt)
    const mk = S.mountK
    const lift = config.mount.lift * mk
    walk.moving = S.riding ? 0 : body.moving
    walk.facing = body.facing
    rideM.moving = body.moving
    rideM.facing = body.facing
    const p = playerEl.current
    if (p) {
      p.style.transform = `translate3d(${body.x.toFixed(1)}px, ${(body.y - lift).toFixed(1)}px, 0) scale(${scale.toFixed(3)})`
      p.style.zIndex = String(z)
      p.style.opacity = opacity.toFixed(2)
    }
    const me = mountEl.current
    if (me) {
      me.style.transform = `translate3d(${body.x.toFixed(1)}px, ${body.y.toFixed(1)}px, 0) scale(${(0.4 + 0.6 * mk).toFixed(3)})`
      me.style.zIndex = String(z)
      me.style.opacity = (mk * opacity).toFixed(2)
    }
    const ge = guideEl.current
    if (ge) {
      ge.style.transform = `translate3d(${S.guide.x.toFixed(1)}px, ${S.guide.y.toFixed(1)}px, 0)`
      ge.style.zIndex = String(Math.round(S.guide.y))
    }
    if (S.dialogue) {
      const dx = body.x - S.guide.x
      guideM.facing = dx < -20 ? 'left' : dx > 20 ? 'right' : 'down'
    }

    // riding trail
    if (S.riding && body.moving > 0.35 && config.mount.trailPreset) {
      S.trail += dt * 42
      const n = Math.floor(S.trail)
      if (n) {
        S.trail -= n
        vfx.emit(config.mount.trailPreset, body.x - body.vx * 0.05, body.y - lift * 0.3, n, 70, 10)
      }
    }
    // ambient particles over the visible area
    const amb = config.ambient
    if (amb && m !== 'cine') {
      const q = useGame.getState().quality === 'high' ? 1 : 0.5
      for (let i = 0; i < amb.length; i++) {
        S.amb[i] += amb[i].perSecond * q * dt
        const n = Math.floor(S.amb[i])
        if (n) {
          S.amb[i] -= n
          vfx.emit(amb[i].preset, camera.x + camera.viewW / 2, camera.y + camera.viewH / 2, n, camera.viewW, camera.viewH)
        }
      }
    }

    // proximity, interaction, arrival
    const play = m === 'play' && !S.dialogue && !sheet
    let np = -1
    if (play) {
      const ps = config.pavilions
      for (let i = 0; i < ps.length; i++) if (Math.hypot(body.x - ps[i].x, body.y - ps[i].y) < NEAR_R) np = i
    }
    const nd = play && Math.hypot(body.x - tm.door.x, body.y - tm.door.y) < NEAR_R
    if (np !== S.near) setNearPav((S.near = np))
    if (nd !== S.nearDoor) setNearDoor((S.nearDoor = nd))

    // manual navigation: arrival clears the waypoint and dismounts
    if (S.target >= 0) {
      const tp = config.pavilions[S.target]
      const d = Math.hypot(body.x - tp.x, body.y - tp.y)
      if (play && d < ARRIVE_R) {
        S.target = -1
        setTarget(-1)
        dismountNow()
        edge.update(camera, 0, 0, 0, false)
      } else edge.update(camera, tp.x, tp.y - 150, d, m === 'play')
    }

    const a = input.consume('e')
    const b = input.consume('enter')
    if (play && S.cool <= 0) {
      const pd = S.pending
      if ((a || b) && (np >= 0 || nd)) {
        if (np >= 0) openEvent(config.pavilions[np].eventId)
        else board()
      } else if (pd === 'board' && Math.hypot(body.x - tm.door.x, body.y - tm.door.y) < 80) board()
      else if (pd && pd !== 'board' && np === pd.pav) openEvent(config.pavilions[np].eventId)
      else if (pd && !input.target) S.pending = null
    }
  }

  const lampBusy = busy || sheetId !== null
  const nearP = nearPav >= 0 ? nearPav : lastPav.current
  const pav = config.pavilions[nearP]
  const ep = eventsOf[nearP]
  const { Companion } = config
  const GuideBody = config.guide.Body
  const Mount = config.mount.Mount
  const say = config.guide.say
  const eraEvents = eventsOf.filter((e): e is FestEvent => !!e)

  const dialogue = (() => {
    const g = config.guide
    const common = { name: g.name, portrait: <g.Portrait className="h-full w-full" />, theme: g.dialogueTheme }
    if (stage === 'intro') return <Dialogue key="intro" {...common} lines={g.intro(first)} onDone={() => choose()} />
    if (stage === 'menu')
      return (
        <Dialogue
          key="menu"
          {...common}
          lines={[say?.menu?.(first) ?? `What can I do for you, ${first}?`]}
          choices={[
            { id: 'events', label: 'Show me the events' },
            { id: 'bye', label: 'Dismiss' },
          ]}
          onDone={choose}
        />
      )
    if (stage === 'events')
      return (
        <Dialogue
          key="events"
          {...common}
          lines={[say?.events ?? 'Which event shall we visit?']}
          choices={[...eraEvents.map((e) => ({ id: e.id, label: `${e.title} (${e.category})` })), { id: 'back', label: 'Back' }]}
          onDone={choose}
        />
      )
    if (stage === 'how' && pick)
      return (
        <Dialogue
          key="how"
          {...common}
          lines={[say?.how?.(pick.title) ?? `${pick.title}. How do you want to get there?`]}
          choices={[
            { id: 'auto', label: 'Take me there' },
            { id: 'manual', label: "I'll ride there myself" },
            { id: 'back', label: 'Back' },
          ]}
          onDone={choose}
        />
      )
    return null
  })()

  return (
    <>
      <Diorama worldW={W} worldH={H} camera={camera} particles={vfx} layers={layers} foreground={config.foreground} onPointer={onPointer} onTick={onTick}>
        {config.props}

        {/* the time machine: lands, then stays as the return point */}
        <div ref={shadowEl} className="absolute left-0 top-0" style={{ transform: 'scale(0.35)', opacity: 0, zIndex: 2, left: tm.left + TM_SIZE.w / 2 - 440, top: config.landing.y - 70, width: 880, height: 120 }}>
          <div className="size-full rounded-[50%]" style={{ background: 'radial-gradient(closest-side, rgba(5,6,26,.6), rgba(5,6,26,0))' }} />
        </div>
        <div className="absolute" style={{ left: tm.left, top: tm.top, width: TM_SIZE.w, height: TM_SIZE.h, zIndex: Math.round(tm.z) }}>
          <div ref={shipEl} className="will-change-transform" style={{ transform: 'translate3d(0,-1500px,0)' }}>
            <TimeMachine doorOpen={doorOpen} hovering={hover} glow={ER.colors.glow} />
          </div>
        </div>

        {config.pavilions.map((p, i) => (
          <div key={p.eventId} className="absolute left-0 top-0" style={{ transform: `translate3d(${p.x}px, ${p.y}px, 0)`, zIndex: p.y - 40 }}>
            {p.render({ highlighted: nearPav === i || target === i })}
          </div>
        ))}

        <div ref={clickEl} className="w-click" style={{ zIndex: 2, ['--w-accent' as string]: ER.colors.main }} />
        {config.pavilions.map((p, i) => (
          <Waypoint key={p.eventId} x={p.x} y={p.y} era={era} visible={target === i} />
        ))}

        {guideMounted && (
          <div ref={guideEl} className="absolute left-0 top-0 will-change-transform">
            <div style={{ opacity: guideOn ? 1 : 0, transition: 'opacity 0.3s ease-out' }}>
              <GuideBody
                motion={guideM}
                title={config.guide.name}
                style={{ position: 'absolute', left: -AVATAR_ANCHOR.x * SCALE, top: -AVATAR_ANCHOR.y * SCALE, width: AVATAR_SIZE.w * SCALE, height: AVATAR_SIZE.h * SCALE }}
              />
            </div>
          </div>
        )}

        {mountOn && (
          <div ref={mountEl} className="absolute left-0 top-0 will-change-transform">
            <Mount motion={rideM} />
          </div>
        )}
        <div ref={playerEl} className="absolute left-0 top-0 will-change-transform" style={{ opacity: 0, zIndex: Math.round(tm.z + 20) }}>
          <Avatar
            id={user?.avatar || 'nova'}
            accent={user?.accent || '#f2c14e'}
            outfit={user?.outfit ?? 0}
            motion={walk}
            style={{ position: 'absolute', left: -AVATAR_ANCHOR.x, top: -AVATAR_ANCHOR.y, width: AVATAR_SIZE.w }}
          />
        </div>

        {pav && <Prompt x={pav.x} y={pav.y - 70} visible={nearPav >= 0} verb={`enter ${ep?.title ?? 'pavilion'}`} />}
        <Prompt x={tm.door.x} y={tm.top + 462} visible={nearDoor} verb="board" />
      </Diorama>

      {/* night haze at the screen edges */}
      <div aria-hidden className="pointer-events-none fixed inset-0 z-10" style={{ background: `radial-gradient(ellipse at 50% 50%, transparent 55%, ${ER.colors.bg}99 100%)` }} />

      {mode !== 'cine' && (
        <>
          <WorldHud era={era} rideLabel={met ? config.mount.rideLabel : null} riding={riding} busy={busy || sheetId !== null} onReturn={returnToShip} onToggleRide={toggleRide} />
          <div className={`fixed right-4 z-20 sm:right-6 ${touch ? 'bottom-[7.5rem]' : 'bottom-5'}`}>
            <Companion summon={summon} disabled={lampBusy} />
          </div>
          <Joystick />
        </>
      )}
      {edge.node}

      {mode === 'cine' && skipHint && (
        <p className="pointer-events-none fixed inset-x-0 bottom-8 z-30 text-center text-base" style={{ color: ER.colors.text, opacity: 0.8 }}>
          {touch ? 'Tap to skip' : 'Press any key to skip'}
        </p>
      )}

      <AnimatePresence>{dialogue}</AnimatePresence>
      {sheetId && <EventSheet />}

      {fade === 'out' && <motion.div className="fixed inset-0 z-[60]" style={{ background: ER.colors.bg }} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.55, ease: 'easeIn' }} />}
      {fade === 'in' && <motion.div className="pointer-events-none fixed inset-0 z-[60]" style={{ background: ER.colors.bg }} initial={{ opacity: 1 }} animate={{ opacity: 0 }} transition={{ duration: 0.5 }} onAnimationComplete={() => setFade(null)} />}
    </>
  )
}
