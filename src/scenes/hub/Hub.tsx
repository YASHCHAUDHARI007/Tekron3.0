import { AnimatePresence, motion } from 'framer-motion'
import { useEffect, useMemo, useRef, useState } from 'react'
import { AVATAR_ANCHOR, AVATAR_SIZE, Avatar, type AvatarMotion } from '../../art/avatars/Avatar'
import { GUIDE_ANCHOR, GUIDE_SIZE, Guide, GuidePortrait, type GuideMotion } from '../../art/npc/Guide'
import { createCamera, follow, snap } from '../../engine/camera'
import Diorama from '../../engine/Diorama'
import { input } from '../../engine/input'
import { damp } from '../../engine/loop'
import { Particles } from '../../engine/particles'
import { createBody, stepBody, type Area } from '../../engine/player'
import { useGame } from '../../store/useGame'
import Dialogue from '../../ui/Dialogue'
import Joystick from '../../ui/Joystick'
import Prompt from '../../ui/Prompt'
import { H, IRA, SOLIDS, SPAWN, TMP, W } from './layout'
import { PlazaForeground, PlazaGround, PlazaObjects } from './plaza'

// Tech Plaza, 2026: the hub. Ira greets the player, the Time Machine waits at the top of the plaza.
const AREA: Area = { w: W, h: H, solids: SOLIDS }
const SCALE = 0.6 // avatar size on the plaza
const SPEED = 330
const TALK_R = 140
const DOOR_R = 120
const LAYERS = [{ depth: 1, render: () => <PlazaGround /> }]
const FOREGROUND = [{ depth: 1, render: () => <PlazaForeground /> }]
const touch = matchMedia('(pointer: coarse)').matches
const ease = (p: number) => 1 - (1 - p) * (1 - p)

type Mode = 'play' | 'arrive' | 'board'

export default function Hub() {
  const user = useGame((s) => s.user)
  const go = useGame((s) => s.go)
  const signOut = useGame((s) => s.signOut)
  const setHubSpawn = useGame((s) => s.setHubSpawn)
  const fromDoor = useRef(useGame.getState().hubSpawn === 'door').current

  const camera = useMemo(() => createCamera(), [])
  const vfx = useMemo(() => new Particles(), [])
  const body = useMemo(() => (fromDoor ? createBody(TMP.inside.x, TMP.inside.y, 'down') : createBody(SPAWN.x, SPAWN.y, 'up')), [fromDoor])
  const walk = useMemo<AvatarMotion>(() => ({ moving: 0, facing: body.facing }), [body])
  const ira = useMemo<GuideMotion>(() => ({ facing: 'down', wave: 0 }), [])
  const player = useRef<HTMLDivElement>(null)
  const click = useRef<HTMLDivElement>(null)

  const [dialogue, setDialogue] = useState(false)
  const [talked, setTalked] = useState(false)
  const [nearIra, setNearIra] = useState(false)
  const [nearDoor, setNearDoor] = useState(false)
  const [doorOpen, setDoorOpen] = useState(fromDoor)
  const [fade, setFade] = useState(false)
  const [hintGone, setHintGone] = useState(false)
  const [menu, setMenu] = useState(false)

  // everything the frame loop reads or writes lives in one ref: no React state per frame
  const S = useRef({
    mode: (fromDoor ? 'arrive' : 'play') as Mode,
    t: 0,
    dialogue: false,
    cool: 0,
    nearIra: false,
    nearDoor: false,
    pending: null as null | 'talk' | 'board',
    waved: false,
    wave: 0,
    hint: false,
    inited: false,
    fade: false,
    doorClosed: !fromDoor,
    reduced: matchMedia('(prefers-reduced-motion: reduce)').matches,
  }).current

  useEffect(() => {
    setHubSpawn('start')
  }, [setHubSpawn])

  const first = user?.name.trim().split(/\s+/)[0] || 'traveller'
  const lines = useMemo(
    () => [
      `Hey ${first}! I'm Ira from the Tekron crew. Welcome to the Tech Plaza. The year is 2026, and you've arrived right on time.`,
      "This is Tekron 3.0, Newton School of Technology's annual fest. Every event is scattered across three different eras.",
      'There is Retro 1900s, Arabian Nights, and The Future. Each one is its own little world, with its own contests and surprises.',
      "To get there you'll need the Time Machine. See it at the top of the plaza? Follow the glowing path.",
      `Walk up to the door and step inside. The controls are all yours from there. Have fun out there, ${first}!`,
    ],
    [first],
  )

  const openTalk = () => {
    S.dialogue = true
    S.pending = null
    input.target = null
    setDialogue(true)
    setTalked(true)
  }
  const closeTalk = () => {
    S.dialogue = false
    input.clearPressed()
    S.cool = 0.35
    setDialogue(false)
  }
  const board = () => {
    S.mode = 'board'
    S.t = 0
    S.pending = null
    input.target = null
    setHubSpawn('door')
    setNearDoor(false)
    setNearIra(false)
    setDoorOpen(true)
  }
  const ripple = (x: number, y: number) => {
    const el = click.current
    if (!el) return
    el.style.transform = `translate3d(${x}px, ${y}px, 0)`
    el.classList.remove('go')
    void el.offsetWidth
    el.classList.add('go')
  }

  const onPointer = (x: number, y: number) => {
    if (S.dialogue || S.mode !== 'play') return
    if (Math.abs(x - IRA.x) < 55 && y > IRA.y - 190 && y < IRA.y + 14) {
      if (S.nearIra) openTalk()
      else {
        input.target = { x: IRA.x, y: IRA.y + 110 }
        S.pending = 'talk'
      }
      return
    }
    if (Math.abs(x - TMP.door.x) < 100 && y > TMP.top + 400 && y < TMP.door.y + 10) {
      if (S.nearDoor) board()
      else {
        input.target = { x: TMP.door.x, y: TMP.door.y }
        S.pending = 'board'
      }
      return
    }
    S.pending = null
    input.target = { x, y }
    ripple(x, y)
    vfx.emit('sparkle', x, y, 14)
  }

  const onTick = (dt: number) => {
    if (!S.inited) {
      snap(camera, body.x, body.y, W, H)
      S.inited = true
    }
    S.cool = Math.max(0, S.cool - dt)
    const p = player.current
    let opacity = 1
    let scale = SCALE
    let z = Math.round(body.y)

    if (S.mode === 'arrive') {
      // step out of the open door, then the door closes behind
      S.t += dt * (S.reduced ? 3 : 1)
      const k = ease(Math.min(1, Math.max(0, (S.t - 0.6) / 0.9)))
      body.x = TMP.door.x
      body.y = TMP.inside.y + (TMP.door.y - TMP.inside.y) * k
      body.facing = 'down'
      body.moving = k > 0 && k < 1 ? 1 : 0
      opacity = k
      scale = SCALE * (0.65 + 0.35 * k)
      z = 700
      if (S.t > 1.7) {
        S.mode = 'play'
        S.doorClosed = false
      }
    } else if (S.mode === 'board') {
      S.t += dt * (S.reduced ? 3 : 1)
      if (S.t < 0.9) {
        // glide to the door while it opens
        const d = Math.hypot(TMP.door.x - body.x, TMP.door.y - body.y)
        body.x = damp(body.x, TMP.door.x, 9, dt)
        body.y = damp(body.y, TMP.door.y, 9, dt)
        body.facing = 'up'
        body.moving = d > 6 ? 1 : 0
      } else {
        const k = ease(Math.min(1, (S.t - 0.9) / 0.9))
        body.x = TMP.door.x
        body.y = TMP.door.y + (TMP.inside.y - TMP.door.y) * k
        body.facing = 'up'
        body.moving = 1
        opacity = 1 - k
        scale = SCALE * (1 - 0.35 * k)
        z = 700
      }
      if (S.t > 1.8 && !S.fade) {
        S.fade = true
        setFade(true)
      }
      if (S.t > 2.4) go('cockpit')
    } else if (S.dialogue) {
      body.vx = body.vy = 0
      body.moving = damp(body.moving, 0, 10, dt)
      input.clearPressed()
    } else {
      stepBody(body, dt, AREA, SPEED)
    }
    if (S.mode === 'play' && !S.doorClosed && S.t > 3.2) {
      S.doorClosed = true
      setDoorOpen(false)
    } else if (S.mode === 'play' && !S.doorClosed) S.t += dt

    follow(camera, body.x, body.y, W, H, dt)
    walk.moving = body.moving
    walk.facing = body.facing
    if (p) {
      p.style.transform = `translate3d(${body.x}px, ${body.y}px, 0) scale(${scale.toFixed(3)})`
      p.style.zIndex = String(z)
      p.style.opacity = opacity.toFixed(2)
    }

    // proximity and interaction
    const dI = Math.hypot(body.x - IRA.x, body.y - IRA.y)
    const play = S.mode === 'play' && !S.dialogue
    const nI = play && dI < TALK_R
    const nD = play && Math.hypot(body.x - TMP.door.x, body.y - TMP.door.y) < DOOR_R
    if (nI !== S.nearIra) setNearIra((S.nearIra = nI))
    if (nD !== S.nearDoor) setNearDoor((S.nearDoor = nD))

    const a = input.consume('e')
    const b = input.consume('enter')
    if (play && S.cool <= 0) {
      if ((a || b) && (nD || nI)) {
        if (nD) board()
        else openTalk()
      } else if (S.pending === 'talk' && nI) openTalk()
      else if (S.pending === 'board' && nD) board()
      else if (S.pending && !input.target) S.pending = null
    }

    if (!S.hint && S.mode === 'play' && body.moving > 0.3) {
      S.hint = true
      setHintGone(true)
    }

    // Ira: waves once as the player first approaches, and turns to face them
    if (!S.waved && dI < 330) {
      S.waved = true
      S.wave = 1.9
    }
    S.wave = Math.max(0, S.wave - dt)
    ira.wave = S.wave > 0 ? 1 : 0
    const dx = body.x - IRA.x
    ira.facing = dI > 300 && !S.dialogue ? 'down' : dx < -32 ? 'left' : dx > 32 ? 'right' : 'down'
  }

  return (
    <>
      <Diorama worldW={W} worldH={H} camera={camera} particles={vfx} layers={LAYERS} foreground={FOREGROUND} onPointer={onPointer} onTick={onTick}>
        <PlazaObjects doorOpen={doorOpen} />
        <div ref={click} className="pz-click" style={{ zIndex: 2 }} />

        <div className="absolute left-0 top-0" style={{ transform: `translate3d(${IRA.x}px, ${IRA.y}px, 0)`, zIndex: IRA.y }}>
          <Guide
            motion={ira}
            title="Ira, Tekron crew guide"
            style={{ position: 'absolute', left: -GUIDE_ANCHOR.x * SCALE, top: -GUIDE_ANCHOR.y * SCALE, width: GUIDE_SIZE.w * SCALE }}
          />
          {!talked && (
            <div className="pz-bang absolute" style={{ left: -22, top: -216 }} aria-hidden>
              <div className="grid size-11 place-items-center rounded-full border-[3px] border-[#2a2150] bg-brass font-display text-3xl font-black leading-none text-ink shadow-[0_3px_0_#8a6516]">!</div>
            </div>
          )}
        </div>

        <div ref={player} className="absolute left-0 top-0 will-change-transform" style={{ transform: `translate3d(${body.x}px, ${body.y}px, 0) scale(${SCALE})`, zIndex: Math.round(body.y) }}>
          <Avatar
            id={user?.avatar || 'nova'}
            accent={user?.accent || '#f2c14e'}
            outfit={user?.outfit ?? 0}
            motion={walk}
            style={{ position: 'absolute', left: -AVATAR_ANCHOR.x, top: -AVATAR_ANCHOR.y, width: AVATAR_SIZE.w }}
          />
        </div>

        <Prompt x={IRA.x} y={IRA.y - 236} visible={nearIra} verb="talk" keyName="Enter" />
        <Prompt x={TMP.door.x} y={TMP.top + 462} visible={nearDoor} verb="board" />
      </Diorama>

      {/* location card and menu */}
      <div className="pointer-events-none fixed left-3 top-3 z-20 sm:left-5 sm:top-5">
        <div className="rounded-r-xl border-l-4 border-brass bg-ink/80 py-1.5 pl-3 pr-5">
          <p className="font-display text-2xl font-bold leading-none tracking-wide text-paper">Tech Plaza</p>
          <p className="font-display text-lg font-semibold leading-tight text-brass">2026</p>
        </div>
      </div>
      <div className="fixed right-3 top-3 z-20 sm:right-5 sm:top-5" onKeyDown={(e) => e.key === 'Escape' && setMenu(false)}>
        <button
          aria-label="Menu"
          aria-expanded={menu}
          onClick={() => setMenu((m) => !m)}
          className="grid size-11 place-items-center rounded-full border border-brass/50 bg-ink/80 text-paper outline-none transition-colors hover:border-brass focus-visible:ring-2 focus-visible:ring-signal"
        >
          <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden>
            <path d="M4 7h16M4 12h16M4 17h16" />
          </svg>
        </button>
        <AnimatePresence>
          {menu && (
            <motion.div
              initial={{ opacity: 0, y: -6, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -6, scale: 0.96 }}
              transition={{ duration: 0.15 }}
              className="absolute right-0 top-13 w-40 origin-top-right rounded-xl border border-brass/50 bg-ink p-1.5"
            >
              <button onClick={signOut} className="min-h-11 w-full rounded-lg px-3 text-left font-medium text-paper outline-none hover:bg-white/10 focus-visible:ring-2 focus-visible:ring-signal">
                Sign out
              </button>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      <div
        aria-hidden={hintGone}
        className={`pointer-events-none fixed inset-x-0 z-20 flex justify-center px-4 transition-opacity duration-700 ${touch ? 'bottom-44' : 'bottom-8'} ${hintGone || dialogue ? 'opacity-0' : 'opacity-100'}`}
      >
        <p className="rounded-full border border-brass/40 bg-ink/80 px-5 py-2 text-center text-base text-paper">{touch ? 'Drag the stick to walk' : 'WASD or arrow keys to walk, click to move'}</p>
      </div>

      <Joystick />

      <AnimatePresence>
        {dialogue && <Dialogue name="Ira" portrait={<GuidePortrait className="h-full w-full" />} lines={lines} onDone={closeTalk} />}
      </AnimatePresence>

      {fade && <motion.div className="fixed inset-0 z-50 bg-ink" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.55, ease: 'easeIn' }} />}
    </>
  )
}
