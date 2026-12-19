import { AnimatePresence, motion } from 'framer-motion'
import { useEffect, useRef } from 'react'
import { ERAS, ERA_ORDER, type EraId } from '../lib/eras'
import { play, zoom } from '../lab/cinematic'
import { reducedMotion } from '../lab/rig'
import { useGame, type Line } from '../store/useGame'

const LINES: Record<Exclude<Line, null>, string> = {
  greet: "Welcome to the Tekron 3.0 Time Lab! I'm Chitrangda. Explore the lab modules—or click EVENTS to board the Milano and jump across eras.",
  era: 'Chrono-drive is online. Which era do you want to travel to?',
}
const MOUTH = [0, 1, 2, 1] // frame index while talking; frame 0 is the closed smile
const FRAME_X = ['0%', '50%', '100%']

function Dialogue({ line }: { line: Exclude<Line, null> }) {
  const text = useRef<HTMLSpanElement>(null)
  const sprite = useRef<HTMLDivElement>(null)
  const next = useRef<HTMLSpanElement>(null)
  const finish = useRef<() => void>(() => {})
  const done = useRef(false)

  useEffect(() => {
    const full = LINES[line]
    const reduce = reducedMotion()
    done.current = false
    next.current?.setAttribute('data-on', 'false')
    let raf = 0
    let start = 0
    const setFrame = (f: number) => { if (sprite.current) sprite.current.style.backgroundPosition = `${FRAME_X[f]} 0` }
    const end = () => {
      cancelAnimationFrame(raf)
      done.current = true
      if (text.current) text.current.textContent = full
      setFrame(0)
      next.current?.setAttribute('data-on', 'true')
    }
    finish.current = end
    if (reduce) { end(); return }
    const tick = (now: number) => {
      start ||= now
      const n = Math.min(full.length, Math.floor((now - start) / 28))
      if (text.current) text.current.textContent = full.slice(0, n)
      if (n >= full.length) return end()
      setFrame(MOUTH[Math.floor((now - start) / 110) % 4])
      raf = requestAnimationFrame(tick)
    }
    const t = setTimeout(() => (raf = requestAnimationFrame(tick)), 450)
    return () => { clearTimeout(t); cancelAnimationFrame(raf) }
  }, [line])

  const advance = () => {
    if (!done.current) return finish.current()
    if (line === 'greet') useGame.getState().set({ line: null })
  }

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement
      if ((e.key === ' ' || e.key === 'Enter') && !e.repeat && !el.closest('button, a, input, dialog')) {
        e.preventDefault()
        advance()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  return (
    <motion.div className="relative" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, transition: { duration: 0.25 } }}>
      <motion.div
        ref={sprite}
        className="chit-sprite pointer-events-none absolute bottom-0 z-10"
        initial={{ y: '105%' }} animate={{ y: 0 }} exit={{ y: '105%' }}
        transition={{ type: 'spring', stiffness: 170, damping: 24 }}
        aria-hidden
      />
      <motion.div
        className="dlg relative cursor-pointer"
        initial={{ y: 40 }} animate={{ y: 0 }} exit={{ y: 40 }}
        transition={{ type: 'spring', stiffness: 220, damping: 26 }}
        onClick={advance}
      >
        <p className="font-display text-lg font-semibold tracking-wider text-brass">Chitrangda</p>
        <p className="sr-only" aria-live="polite">{LINES[line]}</p>
        <p className="min-h-[3.2em] text-[15px] leading-relaxed text-paper sm:text-lg" aria-hidden><span ref={text} /></p>
        <span ref={next} data-on="false" className="dlg-next" aria-hidden />
        {line === 'greet' && (
          <button type="button" className="btn-ghost mt-3" onClick={(e) => { e.stopPropagation(); useGame.getState().set({ line: null }) }}>
            Explore lab
          </button>
        )}
      </motion.div>
    </motion.div>
  )
}

function EraPicker() {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const id = ERA_ORDER.find((k) => ERAS[k].key === e.key)
      if (id && !e.ctrlKey && !e.metaKey && !useGame.getState().drawer) choose(id)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])
  return (
    <motion.div className="mb-3 flex flex-col gap-3 sm:pl-[calc(var(--sp)*0.85)] max-sm:pl-[calc(var(--sp)*0.72)]" initial="hide" animate="show" exit="hide" variants={{ show: { transition: { staggerChildren: 0.08 } }, hide: { transition: { staggerChildren: 0.04, staggerDirection: -1 } } }}>
      <div className="grid gap-2.5 sm:grid-cols-3 sm:gap-4">
        {ERA_ORDER.map((id) => (
          <motion.button
            key={id}
            type="button"
            className={`era-card era-${id}`}
            variants={{ hide: { opacity: 0, y: 18 }, show: { opacity: 1, y: 0 } }}
            whileTap={{ scale: 0.97 }}
            onClick={() => choose(id)}
          >
            <span className="era-key" aria-hidden>{ERAS[id].key}</span>
            <span className="era-year">{String(ERAS[id].year).padStart(4, '0')}</span>
            <span className="era-name">{ERAS[id].name}</span>
            <span className="era-blurb">{ERAS[id].blurb}</span>
          </motion.button>
        ))}
      </div>
      <motion.button type="button" className="btn-ghost self-start" variants={{ hide: { opacity: 0 }, show: { opacity: 1 } }}
        onClick={() => { zoom(0); useGame.getState().set({ phase: 'hub', line: null }) }}>
        Back to lab
      </motion.button>
    </motion.div>
  )
}

function choose(id: EraId) {
  if (useGame.getState().phase !== 'era') return
  useGame.getState().set({ phase: 'warp', line: null })
  play(id)
}

export default function Dock() {
  const line = useGame((s) => s.line)
  const phase = useGame((s) => s.phase)
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-0 z-20 flex justify-center px-3 pb-7 sm:pb-5">
      <div className="pointer-events-auto w-full max-w-[860px]">
        <AnimatePresence>{phase === 'era' && <EraPicker key="eras" />}</AnimatePresence>
        <AnimatePresence mode="wait">{line && <Dialogue key={line} line={line} />}</AnimatePresence>
      </div>
    </div>
  )
}
