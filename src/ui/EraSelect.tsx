import { AnimatePresence, motion } from 'framer-motion'
import { useEffect } from 'react'
import { ERAS, ERA_ORDER, yearLabel, type EraId } from '../lib/eras'
import { play, zoom } from '../lab/cinematic'
import { useApp } from '../store/useApp'

function choose(id: EraId) {
  if (useApp.getState().phase === 'era') play(id)
}

function Picker() {
  // the desert's code and models start downloading while the visitor is choosing
  useEffect(() => { void import('../scenes/arabian/preload').then((m) => m.default()) }, [])
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const id = ERA_ORDER.find((k) => ERAS[k].key === e.key)
      if (id && !e.ctrlKey && !e.metaKey && !(e.target as HTMLElement).closest('input')) choose(id)
      if (e.key === 'Escape') back()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])
  return (
    <motion.section
      aria-labelledby="era-title"
      className="pointer-events-auto mx-auto w-full max-w-[920px]"
      initial="hide" animate="show" exit="hide"
      variants={{ show: { transition: { staggerChildren: 0.07, delayChildren: 0.5 } }, hide: { transition: { staggerChildren: 0.03 } } }}
    >
      <motion.div className="mb-3 flex items-end justify-between gap-4" variants={{ hide: { opacity: 0 }, show: { opacity: 1 } }}>
        <h2 id="era-title" className="font-display text-2xl font-semibold tracking-[0.18em] sm:text-3xl">Choose your destination era</h2>
        <button type="button" className="btn" onClick={back}>Back to lab</button>
      </motion.div>
      <div className="grid gap-2 sm:grid-cols-3 sm:gap-3">
        {ERA_ORDER.map((id) => (
          <motion.button key={id} type="button" className="era" onClick={() => choose(id)}
            variants={{ hide: { opacity: 0, y: 16 }, show: { opacity: 1, y: 0, transition: { duration: 0.5, ease: [0.2, 0.8, 0.2, 1] } } }}>
            <span className="era-key" aria-hidden>{ERAS[id].key}</span>
            <span className="era-year">{yearLabel(ERAS[id].year)}</span>
            <span className="era-name">{ERAS[id].name}</span>
            <span className="era-blurb">{ERAS[id].blurb}</span>
          </motion.button>
        ))}
      </div>
    </motion.section>
  )
}

function back() {
  if (useApp.getState().phase !== 'era') return
  zoom(0)
  useApp.getState().set({ phase: 'hub' })
}

export default function EraSelect() {
  const open = useApp((s) => s.phase === 'era')
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-0 z-20 px-3 pb-6 sm:px-6 sm:pb-8">
      <AnimatePresence>{open && <Picker key="eras" />}</AnimatePresence>
    </div>
  )
}
