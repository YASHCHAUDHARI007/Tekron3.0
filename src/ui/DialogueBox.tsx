import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { motion } from 'framer-motion'
import { sfx } from '../lib/sound'

const reduced = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches

type Props = {
  speaker: string
  text: string
  /** When set, Enter / Space / click advances once the line is fully typed. */
  advance?: () => void
  /** Choices or a form: shown after the line has finished typing. */
  children?: ReactNode
}

export default function DialogueBox({ speaker, text, advance, children }: Props) {
  const [typed, setTyped] = useState(false)
  const out = useRef<HTMLParagraphElement>(null)
  const timer = useRef(0)

  useEffect(() => {
    setTyped(false)
    const el = out.current
    if (!el) return
    if (reduced()) {
      el.textContent = text
      setTyped(true)
      return
    }
    let i = 0
    el.textContent = ''
    timer.current = window.setInterval(() => {
      i += 1
      el.textContent = text.slice(0, i)
      if (i % 3 === 0) sfx.tick(true)
      if (i >= text.length) {
        clearInterval(timer.current)
        setTyped(true)
      }
    }, 22)
    return () => clearInterval(timer.current)
  }, [text])

  const press = useCallback(() => {
    if (!typed) {
      clearInterval(timer.current)
      if (out.current) out.current.textContent = text
      setTyped(true)
    } else advance?.()
  }, [typed, text, advance])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Enter' && e.key !== ' ') return
      const t = e.target as HTMLElement
      if (t.closest('input, textarea, button, a')) return
      e.preventDefault()
      press()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [press])

  return (
    <motion.div
      initial={{ y: 40, opacity: 0 }}
      animate={{ y: 0, opacity: 1 }}
      transition={{ duration: 0.45, delay: 0.5, ease: [0.2, 0.7, 0.2, 1] }}
      className="pointer-events-auto relative mx-auto w-full max-w-3xl"
    >
      <div className="absolute -top-5 left-5 z-10 border-2 border-brass bg-brass px-4 py-0.5 font-display text-xl font-semibold tracking-wide text-ink">
        {speaker}
      </div>
      <div
        className="relative border-2 border-brass/80 bg-ink/92 px-5 pb-4 pt-6 shadow-[0_0_0_4px_rgba(16,19,58,.9),0_0_40px_rgba(92,225,255,.12)] backdrop-blur-sm"
        onClick={(e) => {
          if (!(e.target as HTMLElement).closest('input, button, label, a, form')) press()
        }}
      >
        <p className="sr-only" role="status" aria-live="polite">{text}</p>
        <p ref={out} aria-hidden="true" className="min-h-[3.4em] text-lg leading-relaxed text-paper sm:text-xl" />
        {typed && advance && (
          <span aria-hidden="true" className="dlg-next absolute bottom-3 right-4 text-brass">▼</span>
        )}
        {typed && children && <div className="mt-3">{children}</div>}
      </div>
    </motion.div>
  )
}

export function ChoiceList({ options }: { options: { label: string; run: () => void; quiet?: boolean }[] }) {
  return (
    <ul className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
      {options.map((o, i) => (
        <li key={o.label}>
          <button
            type="button"
            autoFocus={i === 0}
            onClick={o.run}
            className={`min-h-11 w-full cursor-pointer px-5 font-display text-xl font-semibold tracking-wide transition-transform duration-150 active:scale-95 sm:w-auto ${
              o.quiet ? 'border-2 border-mute/60 text-paper hover:border-signal' : 'border-2 border-brass bg-brass text-ink hover:bg-[#ffd36e]'
            }`}
          >
            {o.label}
          </button>
        </li>
      ))}
    </ul>
  )
}

export function AskForm({
  label, type, autoComplete, inputMode, initial = '', error, onSubmit, submitLabel = 'Continue',
}: {
  label: string
  type: string
  autoComplete?: string
  inputMode?: 'numeric' | 'email' | 'text'
  initial?: string
  error?: string | null
  onSubmit: (v: string) => void
  submitLabel?: string
}) {
  const [v, setV] = useState(initial)
  return (
    <form
      noValidate
      onSubmit={(e) => {
        e.preventDefault()
        onSubmit(v)
      }}
      className="flex flex-col gap-2"
    >
      <label htmlFor="ask" className="text-sm text-mute">{label}</label>
      <div className="flex flex-col gap-2 sm:flex-row">
        <input
          id="ask"
          autoFocus
          type={type}
          value={v}
          onChange={(e) => setV(e.target.value)}
          autoComplete={autoComplete}
          inputMode={inputMode}
          aria-invalid={!!error}
          aria-describedby={error ? 'ask-err' : undefined}
          className="min-h-11 flex-1 border-2 border-mute/60 bg-ink-2 px-3 text-lg text-paper placeholder:text-mute/60 focus:border-signal"
        />
        <button type="submit" className="min-h-11 cursor-pointer border-2 border-brass bg-brass px-6 font-display text-xl font-semibold tracking-wide text-ink hover:bg-[#ffd36e] active:scale-95">
          {submitLabel}
        </button>
      </div>
      {error && <p id="ask-err" role="alert" className="text-base text-danger">{error}</p>}
    </form>
  )
}
