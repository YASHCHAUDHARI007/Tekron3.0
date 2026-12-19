import { motion } from 'framer-motion'
import { useEffect, useRef } from 'react'
import { useGame } from '../store/useGame'
import { ERAS } from '../worlds/eras'

/** Stub event sheet (replaced by the full registration sheet in Phase 6): era-themed modal with the basics. */
export default function EventSheet() {
  const id = useGame((s) => s.activeEventId)
  const ev = useGame((s) => s.events.find((e) => e.id === id))
  const openEvent = useGame((s) => s.openEvent)
  const close = useRef<HTMLButtonElement>(null)
  const era = ev ? ERAS[ev.era] : null

  useEffect(() => {
    close.current?.focus()
    const k = (e: KeyboardEvent) => e.key === 'Escape' && openEvent(null)
    window.addEventListener('keydown', k)
    return () => window.removeEventListener('keydown', k)
  }, [openEvent])

  if (!ev || !era) return null
  return (
    <div className="fixed inset-0 z-50 grid place-items-center p-4" style={{ background: `${era.colors.bg}b8` }} onClick={() => openEvent(null)}>
      <motion.div
        role="dialog"
        aria-modal="true"
        aria-label={ev.title}
        initial={{ opacity: 0, y: 24, scale: 0.97 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ type: 'spring', stiffness: 360, damping: 30 }}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md rounded-3xl border-2 p-6"
        style={{ background: era.colors.bg, borderColor: era.colors.main, color: era.colors.text }}
      >
        <p className="text-base" style={{ color: era.colors.glow }}>
          {ev.category}
        </p>
        <h2 className={`${era.font} mt-1 text-4xl leading-tight`} style={{ color: era.colors.main }}>
          {ev.title}
        </h2>
        <p className={`${era.bodyFont} mt-3 text-lg leading-relaxed`}>{ev.tagline}</p>
        <button
          ref={close}
          onClick={() => openEvent(null)}
          className="mt-6 min-h-11 rounded-full border-2 px-7 font-display text-lg font-bold outline-none focus-visible:ring-2 focus-visible:ring-signal"
          style={{ borderColor: era.colors.main, color: era.colors.main }}
        >
          Close
        </button>
      </motion.div>
    </div>
  )
}
