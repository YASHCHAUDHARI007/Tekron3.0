import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Canvas } from '@react-three/fiber'
import { AnimatePresence, motion } from 'framer-motion'
import gsap from 'gsap'
import { ERAS, ERA_ORDER } from '../../lib/eras'
import { sfx } from '../../lib/sound'
import { useGame, type EraId } from '../../store/useGame'
import Clock from './Clock'
import { hexVec, makeRig } from './rig'
import World from './World'

type Phase = 'loading' | 'approach' | 'boarding' | 'cockpit' | 'cutscene'
const SEEN = 'tekron-cutscene-seen'
const reduced = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches

export default function Machine() {
  const rig = useMemo(makeRig, [])
  const [phase, setPhase] = useState<Phase>('loading')
  const [dpr, setDpr] = useState(() => Math.min(window.devicePixelRatio || 1, 2))
  const [skippable, setSkippable] = useState(false)
  const phaseRef = useRef<Phase>('loading')
  const tl = useRef<gsap.core.Timeline | null>(null)
  const black = useRef<HTMLDivElement>(null)
  const white = useRef<HTMLDivElement>(null)
  const clock = { root: useRef<HTMLDivElement>(null), minute: useRef<SVGGElement>(null), hour: useRef<SVGGElement>(null), ghosts: useRef<SVGGElement>(null) }

  const to = (p: Phase) => {
    phaseRef.current = p
    setPhase(p)
  }

  // Cinematic dolly toward the parked ship once the model is ready.
  const onReady = useCallback(() => {
    if (phaseRef.current !== 'loading') return
    to('approach')
    if (reduced()) {
      rig.cam.set(8, 3.6, 27)
      return
    }
    tl.current = gsap
      .timeline()
      .to(rig.cam, { x: 8, y: 3.6, z: 27, duration: 6.5, ease: 'power2.inOut' }, 0)
  }, [rig])

  useEffect(() => {
    return () => {
      tl.current?.kill()
      sfx.humOff()
    }
  }, [])

  const board = useCallback(() => {
    if (phaseRef.current !== 'approach') return
    to('boarding')
    tl.current?.kill()
    const inside = () => {
      rig.inside = true
      rig.door = 0
      rig.fov = 62
      rig.cam.copy(rig.info.eye)
      rig.look.set(rig.info.eye.x, rig.info.eye.y + 0.1, rig.info.eye.z - 20)
    }
    if (reduced()) {
      inside()
      to('cockpit')
      return
    }
    const s = rig.info.stern
    tl.current = gsap
      .timeline({ onComplete: () => to('cockpit') })
      .to(rig.cam, { x: 4, y: 2.6, z: s + 11, duration: 1.6, ease: 'power2.inOut' }, 0)
      .to(rig.look, { x: 0, y: 1.3, z: s - 2, duration: 1.6, ease: 'power2.inOut' }, 0)
      .call(() => sfx.whoosh(1.2), [], 0.8)
      .to(rig, { door: 1, duration: 1.1, ease: 'power2.out' }, 1.4)
      .to(rig.cam, { x: 0, y: 2.4, z: s + 1.2, duration: 1.5, ease: 'power2.inOut' }, 2.4)
      .to(rig.look, { x: 0, y: 2.2, z: s - 8, duration: 1.5, ease: 'power2.inOut' }, 2.4)
      .to(black.current, { opacity: 1, duration: 0.35 }, 3.7)
      .call(inside, [], 4.05)
      .to(black.current, { opacity: 0, duration: 0.6 }, 4.15)
  }, [rig])

  const launch = useCallback(
    (era: EraId) => {
      if (phaseRef.current !== 'cockpit') return
      const e = ERAS[era]
      to('cutscene')
      rig.tint[0].copy(hexVec(e.a))
      rig.tint[1].copy(hexVec(e.b))
      const seen = localStorage.getItem(SEEN) === '1'
      localStorage.setItem(SEEN, '1')
      setSkippable(seen)
      const finish = () => {
        sfx.humOff()
        useGame.getState().travel(era)
      }
      const hands = { a: 0 }
      let lastTick = 0
      const setHands = () => {
        clock.minute.current?.setAttribute('transform', `rotate(${hands.a} 100 100)`)
        clock.hour.current?.setAttribute('transform', `rotate(${hands.a / 12} 100 100)`)
        const tickAt = Math.floor(Math.abs(hands.a) / 30)
        if (tickAt !== lastTick) {
          lastTick = tickAt
          sfx.tick(tickAt % 2 === 0)
        }
      }
      const ghost = (v: number) => clock.ghosts.current?.setAttribute('opacity', String(v))
      const t = gsap.timeline({ onComplete: finish })
      tl.current = t
      if (import.meta.env.DEV) Object.assign(window, { __tl: t })
      sfx.humOn(2)

      if (reduced()) {
        t.to(black.current, { opacity: 1, duration: 0.4 })
          .to(clock.root.current, { opacity: 1, duration: 0.3 })
          .to(hands, { a: -720, duration: 1.4, ease: 'power1.in', onUpdate: setHands })
          .to(white.current, { opacity: 1, duration: 0.4 })
        return
      }

      const burst = (at: number) => t.to(rig, { glitch: 1, duration: 0.08 }, at).to(rig, { glitch: 0.25, duration: 0.35 }, at + 0.08)

      // 1. takeoff, exterior shot
      t.to(rig, { shake: 0.2, duration: 0.3 }, 0)
        .to(black.current, { opacity: 1, duration: 0.3 }, 0)
        .call(() => {
          rig.inside = false
          rig.door = 0
          rig.fov = 50
          rig.shipPos.set(0, 0, 0)
          rig.cam.set(16, 3.4, 26)
          rig.look.set(0, 3, 0)
        }, [], 0.35)
        .to(black.current, { opacity: 0, duration: 0.3 }, 0.4)
        .to(rig, { flame: 1, shake: 0.55, duration: 0.8, ease: 'power2.in' }, 0.45)
        .call(() => sfx.whoosh(2.4), [], 1.1)
        .to(rig.shipPos, { y: 90, z: -45, duration: 2.3, ease: 'power3.in' }, 1.25)
        .to(rig, { pitch: 0.4, duration: 2.0, ease: 'power2.in' }, 1.3)
        .to(rig.look, { y: 50, z: -20, duration: 2.1, ease: 'power2.in' }, 1.5)
        .to(rig, { shake: 1, duration: 1.2, ease: 'power2.in' }, 1.3)
        // 2. into the stream: glitched time tunnel for four seconds
        .call(() => {
          rig.tunnel = true
          rig.shipPos.set(0, 0, 0)
          rig.pitch = 0
          rig.cam.set(0, 3.2, 19)
          rig.look.set(0, 0.8, -10)
          rig.fov = 62
          rig.glitch = 1
        }, [], 3.55)
        .to(rig, { glitch: 0.25, shake: 0.18, duration: 0.5 }, 3.6)
        .to(rig, { fov: 80, duration: 3.6, ease: 'power1.in' }, 3.6)
        .to(rig, { roll: 0.12, duration: 1.9, yoyo: true, repeat: 1, ease: 'sine.inOut' }, 3.6)
      burst(4.6)
      burst(5.5)
      burst(6.3)
      // 3. the clock, hands spinning anticlockwise and accelerating
      t.to(clock.root.current, { opacity: 1, scale: 1, duration: 0.5, ease: 'power2.out' }, 6.1)
        .fromTo(clock.root.current, { scale: 0.6 }, { scale: 1, duration: 0.6, ease: 'back.out(1.6)' }, 6.1)
        .to(hands, { a: -360 * 16, duration: 2.7, ease: 'power3.in', onUpdate: setHands }, 6.5)
        .to({}, { duration: 2.7, onUpdate() { ghost(Math.pow(this.progress(), 2) * 0.9) } }, 6.5)
        .to(clock.root.current, { scale: 1.25, duration: 0.5, ease: 'power2.in' }, 8.7)
        // 4. white
        .to(white.current, { opacity: 1, duration: 0.4, ease: 'power2.in' }, 8.8)
        .to({}, { duration: 0.25 }, 9.2)
    },
    [rig],
  )

  const skip = useCallback(() => {
    if (phaseRef.current !== 'cutscene') return
    tl.current?.kill()
    sfx.humOff()
    useGame.getState().travel(useGame.getState().era ?? 'arabian')
  }, [])

  const era = useRef<EraId>('arabian')
  const pick = (e: EraId) => {
    era.current = e
    useGame.setState({ era: e })
    launch(e)
  }

  useEffect(() => {
    const onKey = (ev: KeyboardEvent) => {
      const p = phaseRef.current
      if (p === 'approach' && (ev.key === 'Enter' || ev.key === ' ')) {
        ev.preventDefault()
        board()
      } else if (p === 'cockpit') {
        const e = ERA_ORDER[Number(ev.key) - 1]
        if (e) pick(e)
      } else if (p === 'cutscene' && ev.key === 'Escape' && localStorage.getItem(SEEN) === '1' && skippable) skip()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [board, skip, skippable])

  const btn = 'min-h-11 cursor-pointer border-2 px-6 font-display text-xl font-semibold tracking-wide transition-transform duration-150 active:scale-95'

  return (
    <div className="absolute inset-0 bg-ink">
      <Canvas
        dpr={dpr}
        camera={{ fov: 42, near: 0.1, far: 1500, position: [9, 4.2, 95] }}
        gl={{ antialias: true, powerPreference: 'high-performance' }}
      >
        <World rig={rig} onReady={onReady} onQuality={(f) => setDpr(Math.max(1, Math.min(2, Math.round((0.6 + 1.4 * f) * 10) / 10)))} />
      </Canvas>

      <AnimatePresence>
        {phase === 'loading' && (
          <motion.p exit={{ opacity: 0 }} className="absolute inset-0 z-10 grid place-items-center bg-ink font-display text-3xl text-paper">
            Fuelling the time machine…
          </motion.p>
        )}
      </AnimatePresence>

      {phase === 'approach' && (
        <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.6 }} className="absolute inset-x-0 bottom-0 z-10 flex flex-col items-center gap-3 p-4 pb-8 text-center">
          <h2 className="font-display text-4xl font-semibold text-paper sm:text-5xl">The Tekron time machine</h2>
          <p className="max-w-md text-mute">Landing pad 7, Pune. Dusk, 2027. She's fuelled and waiting.</p>
          <div className="flex flex-wrap justify-center gap-3">
            <button type="button" autoFocus onClick={board} className={`${btn} border-brass bg-brass text-ink hover:bg-[#ffd36e]`}>Board the time machine</button>
            <button type="button" onClick={() => useGame.getState().go('host')} className={`${btn} border-mute/60 bg-ink/60 text-paper hover:border-signal`}>Back to Chitrangda</button>
          </div>
        </motion.div>
      )}

      {phase === 'cockpit' && (
        <motion.div initial={{ opacity: 0, scale: 0.96 }} animate={{ opacity: 1, scale: 1 }} transition={{ duration: 0.5 }} className="absolute inset-x-3 top-[14dvh] z-10 mx-auto max-w-xl border-2 border-signal/70 bg-ink/80 p-5 shadow-[0_0_40px_rgba(92,225,255,.25)] backdrop-blur-sm sm:inset-x-0">
          <h2 className="font-display text-4xl font-semibold text-paper sm:text-5xl">Which era?</h2>
          <p className="mb-4 text-mute">Pick a destination. Press 1, 2 or 3, or tap one.</p>
          <ul className="flex flex-col gap-2">
            {ERA_ORDER.map((id) => (
              <li key={id}>
                <button type="button" autoFocus={id === 'retro'} onClick={() => pick(id)} className="flex min-h-14 w-full cursor-pointer items-center gap-4 border-2 border-mute/50 bg-ink-2/80 px-4 text-left transition-transform duration-150 hover:border-brass active:scale-[.98]">
                  <span className="grid h-8 w-8 shrink-0 place-items-center border border-brass font-display text-lg text-brass">{ERAS[id].key}</span>
                  <span className="flex-1">
                    <span className="block font-display text-2xl font-semibold text-paper">{ERAS[id].name}</span>
                    <span className="block text-sm text-mute">{ERAS[id].line}</span>
                  </span>
                  <span className="font-display text-2xl text-signal">{ERAS[id].year}</span>
                </button>
              </li>
            ))}
          </ul>
          <button type="button" onClick={() => useGame.getState().go('host')} className="mt-3 min-h-11 cursor-pointer px-2 text-mute underline-offset-4 hover:text-paper hover:underline">Leave the ship</button>
        </motion.div>
      )}

      {phase === 'cutscene' && skippable && (
        <button type="button" onClick={skip} className="absolute right-4 top-4 z-30 min-h-11 cursor-pointer border-2 border-mute/60 bg-ink/70 px-4 text-paper hover:border-signal">Skip (Esc)</button>
      )}

      <Clock r={clock} />
      <div ref={black} className="pointer-events-none absolute inset-0 z-20 bg-black opacity-0" />
      <div ref={white} className="pointer-events-none absolute inset-0 z-30 bg-white opacity-0" />
    </div>
  )
}
