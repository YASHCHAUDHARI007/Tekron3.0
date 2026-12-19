import { motion } from 'framer-motion'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { useTick } from '../engine/loop'

export type DialogueTheme = {
  panel: string
  border: string
  accent: string
  text: string
  fontClass: string
  nameFontClass: string
}
export const TEKRON_THEME: DialogueTheme = {
  panel: 'rgba(16,19,58,0.95)',
  border: '#f2c14e',
  accent: '#f2c14e',
  text: '#f3efff',
  fontClass: 'font-sans',
  nameFontClass: 'font-display',
}
export type DialogueChoice = { id: string; label: string }

type Props = {
  name: string
  portrait: ReactNode
  lines: string[]
  choices?: DialogueChoice[]
  /** called when the last line is dismissed, or with the chosen id when `choices` is set */
  onDone: (choiceId?: string) => void
  theme?: Partial<DialogueTheme>
  charsPerSecond?: number
}

const ADVANCE_KEYS = new Set(['enter', ' ', 'e'])

/**
 * RPG dialogue box. The first press completes the current line, the next goes on. Press handlers are
 * keyboard (Enter / Space / E), click and tap. The typewriter writes textContent from the shared loop,
 * so React re-renders only per line, never per character.
 */
export default function Dialogue({ name, portrait, lines, choices, onDone, theme, charsPerSecond = 40 }: Props) {
  const th = { ...TEKRON_THEME, ...theme }
  const [i, setI] = useState(0)
  const [choosing, setChoosing] = useState(false)
  const [full, setFull] = useState(false) // current line fully typed (drives the ▼ indicator)
  const out = useRef<HTMLSpanElement>(null)
  const panel = useRef<HTMLDivElement>(null)
  const choiceEls = useRef<(HTMLButtonElement | null)[]>([])
  const typed = useRef({ n: 0, acc: 0 })
  const reduced = useRef(matchMedia('(prefers-reduced-motion: reduce)').matches)
  const line = lines[i] ?? ''
  const st = useRef({ i, choosing, full, line })
  st.current = { i, choosing, full, line }

  // new line: restart the typewriter
  useEffect(() => {
    typed.current = { n: reduced.current ? line.length : 0, acc: 0 }
    if (out.current) out.current.textContent = line.slice(0, typed.current.n)
    setFull(reduced.current)
  }, [line])

  useTick((dt) => {
    const s = st.current
    const t = typed.current
    if (t.n >= s.line.length) return
    t.acc += dt * charsPerSecond
    const step = Math.floor(t.acc)
    if (!step) return
    t.acc -= step
    t.n = Math.min(s.line.length, t.n + step)
    if (out.current) out.current.textContent = s.line.slice(0, t.n)
    if (t.n >= s.line.length) setFull(true)
  })

  const advance = () => {
    const s = st.current
    if (s.choosing) return
    if (typed.current.n < s.line.length) {
      typed.current.n = s.line.length
      if (out.current) out.current.textContent = s.line
      setFull(true)
    } else if (s.i < lines.length - 1) setI(s.i + 1)
    else if (choices?.length) setChoosing(true)
    else onDone()
  }
  const advanceRef = useRef(advance)
  advanceRef.current = advance

  useEffect(() => {
    const prev = document.activeElement as HTMLElement | null
    panel.current?.focus({ preventScroll: true })
    const key = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase()
      if (st.current.choosing) {
        const els = choiceEls.current.filter(Boolean) as HTMLButtonElement[]
        const at = els.indexOf(document.activeElement as HTMLButtonElement)
        const dir = k === 'arrowdown' || k === 'arrowright' || k === 's' || k === 'd' ? 1 : k === 'arrowup' || k === 'arrowleft' || k === 'w' || k === 'a' ? -1 : 0
        if (dir) {
          e.preventDefault()
          els[(at + dir + els.length) % els.length]?.focus()
        }
        return
      }
      if (!ADVANCE_KEYS.has(k)) return
      e.preventDefault()
      if (!e.repeat) advanceRef.current()
    }
    window.addEventListener('keydown', key)
    return () => {
      window.removeEventListener('keydown', key)
      prev?.focus?.({ preventScroll: true })
    }
  }, [])

  useEffect(() => {
    if (choosing) choiceEls.current[0]?.focus()
  }, [choosing])

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-0 z-40 flex justify-center px-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] sm:px-6 sm:pb-6">
      <motion.div
        ref={panel}
        role="dialog"
        aria-label={name}
        tabIndex={-1}
        initial={{ y: 56, opacity: 0, scale: 0.98 }}
        animate={{ y: 0, opacity: 1, scale: 1, transition: { type: 'spring', stiffness: 380, damping: 30 } }}
        exit={{ y: 40, opacity: 0, transition: { duration: 0.18, ease: 'easeIn' } }}
        onClick={advance}
        className="pointer-events-auto relative w-full max-w-[880px] cursor-pointer rounded-t-3xl rounded-b-xl border-2 p-3 pt-6 outline-none focus-visible:ring-2 focus-visible:ring-signal sm:rounded-3xl sm:p-4 sm:pt-7"
        style={{ background: th.panel, borderColor: th.border, color: th.text }}
      >
        <span aria-hidden className="pointer-events-none absolute inset-[5px] rounded-[inherit] border opacity-30" style={{ borderColor: th.border }} />
        <div
          className={`${th.nameFontClass} absolute -top-4 left-5 rounded-md px-4 py-0.5 text-xl font-bold leading-7 tracking-wide`}
          style={{ background: th.accent, color: th.panel, boxShadow: `0 0 0 2px ${th.panel}` }}
        >
          {name}
        </div>
        <div className="flex items-stretch gap-3 sm:gap-4">
          <motion.div
            initial={{ scale: 0.85, opacity: 0 }}
            animate={{ scale: 1, opacity: 1, transition: { delay: 0.08, type: 'spring', stiffness: 420, damping: 26 } }}
            className="relative h-[88px] w-[88px] shrink-0 self-start overflow-hidden rounded-2xl border-2 sm:h-[132px] sm:w-[132px]"
            style={{ borderColor: th.border, background: 'linear-gradient(160deg,#2b3380,#10133a)' }}
          >
            {portrait}
          </motion.div>
          <div className="flex min-w-0 flex-1 flex-col justify-between gap-2">
            <p className={`${th.fontClass} relative min-h-[4.9rem] text-[1.0625rem] leading-relaxed sm:min-h-[5.6rem] sm:text-xl`}>
              <span aria-hidden className="invisible">
                {line}
              </span>
              <span aria-hidden ref={out} className="absolute inset-0" />
              <span className="sr-only" aria-live="polite">
                {line}
              </span>
            </p>
            {choosing && choices ? (
              <div role="group" aria-label="Choose" className="flex flex-wrap gap-2">
                {choices.map((c, k) => (
                  <button
                    key={c.id}
                    ref={(el) => {
                      choiceEls.current[k] = el
                    }}
                    onClick={(e) => {
                      e.stopPropagation()
                      onDone(c.id)
                    }}
                    className={`${th.nameFontClass} min-h-11 min-w-28 rounded-full border-2 px-6 text-lg font-bold tracking-wide outline-none transition-transform focus-visible:scale-105 focus-visible:ring-2 focus-visible:ring-signal active:scale-95`}
                    style={{ borderColor: th.accent, color: th.text, background: 'rgba(255,255,255,0.06)' }}
                  >
                    {c.label}
                  </button>
                ))}
              </div>
            ) : (
              <motion.span
                aria-hidden
                className="self-end text-lg leading-none"
                style={{ color: th.accent, opacity: full ? 1 : 0 }}
                animate={full ? { y: [0, 5, 0] } : { y: 0 }}
                transition={{ duration: 0.9, repeat: Infinity, ease: 'easeInOut' }}
              >
                ▼
              </motion.span>
            )}
          </div>
        </div>
      </motion.div>
    </div>
  )
}
