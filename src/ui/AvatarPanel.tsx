import { useEffect, useState, type KeyboardEvent } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { api } from '../lib/api'
import { useGame } from '../store/useGame'
import { ACCENTS, AVATARS } from '../three/avatar/Avatar'

const accentNames: Record<string, string> = {
  '#f2c14e': 'Brass',
  '#5ce1ff': 'Signal',
  '#ff7a6b': 'Coral',
  '#6ff0b0': 'Mint',
  '#a98bff': 'Violet',
  '#ff8fb8': 'Rose',
}

export default function AvatarPanel() {
  const { user, draftAvatar, draftAccent, setDraftAvatar, setDraftAccent, setUser, go } = useGame()
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const index = Math.max(0, AVATARS.findIndex((a) => a.id === draftAvatar))
  const current = AVATARS[index]
  const [dir, setDir] = useState(1)

  function step(by: number) {
    setDir(by)
    setDraftAvatar(AVATARS[(index + by + AVATARS.length) % AVATARS.length].id)
  }

  useEffect(() => {
    const onKey = (e: globalThis.KeyboardEvent) => {
      const t = e.target as HTMLElement
      if (t.closest('[data-swatches]')) return
      if (e.key === 'ArrowLeft') step(-1)
      else if (e.key === 'ArrowRight') step(1)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  function swatchKeys(e: KeyboardEvent) {
    const d = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 0
    if (!d) return
    e.preventDefault()
    const i = ACCENTS.indexOf(draftAccent as (typeof ACCENTS)[number])
    const next = ACCENTS[(i + d + ACCENTS.length) % ACCENTS.length]
    setDraftAccent(next)
    document.getElementById(`swatch-${next}`)?.focus()
  }

  async function confirm() {
    setBusy(true)
    setError('')
    try {
      setUser(await api.setAvatar(draftAvatar, draftAccent))
      go('hub')
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setBusy(false)
    }
  }

  const first = user?.name.split(' ')[0] ?? 'traveller'
  const arrow =
    'grid h-10 w-10 place-items-center rounded-full border border-paper/25 text-paper transition-colors hover:border-brass hover:text-brass active:scale-95'

  return (
    <motion.section
      aria-label="Choose your avatar"
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.5, ease: [0.2, 0.7, 0.2, 1] }}
      className="fixed inset-x-0 bottom-0 z-10 rounded-t-3xl border-t border-brass/40 bg-ink/85 p-5 backdrop-blur-md md:inset-y-0 md:left-0 md:flex md:w-[420px] md:flex-col md:justify-center md:rounded-none md:border-r md:border-t-0 md:bg-gradient-to-r md:from-ink/90 md:to-ink/0 md:p-12 md:backdrop-blur-0"
    >
      <p className="text-sm text-mute md:text-base">Choose your traveller, {first}</p>

      <div className="mt-1 flex items-center gap-3">
        <button className={arrow} onClick={() => step(-1)} aria-label="Previous traveller">
          <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2"><path d="M10 3 5 8l5 5" /></svg>
        </button>
        <div className="relative h-14 min-w-0 flex-1 overflow-hidden md:h-24" aria-live="polite">
          <AnimatePresence initial={false} mode="popLayout" custom={dir}>
            <motion.h2
              key={current.id}
              custom={dir}
              variants={{
                in: (d: number) => ({ y: d > 0 ? '100%' : '-100%', opacity: 0 }),
                show: { y: 0, opacity: 1 },
                out: (d: number) => ({ y: d > 0 ? '-100%' : '100%', opacity: 0 }),
              }}
              initial="in"
              animate="show"
              exit="out"
              transition={{ duration: 0.32, ease: [0.3, 0, 0.2, 1] }}
              className="absolute inset-0 font-display text-5xl font-extrabold leading-[3.5rem] md:text-8xl md:leading-[6rem]"
            >
              {current.name}
            </motion.h2>
          </AnimatePresence>
        </div>
        <button className={arrow} onClick={() => step(1)} aria-label="Next traveller">
          <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2"><path d="m6 3 5 5-5 5" /></svg>
        </button>
      </div>

      <p className="mt-1 font-display text-xl font-semibold text-brass md:text-2xl">{current.role}</p>
      <p className="mt-1 min-h-[3.25rem] text-sm leading-snug text-mute md:mt-2 md:text-base">{current.blurb}</p>

      <div role="radiogroup" aria-label="Traveller" className="mt-3 flex gap-2 md:mt-5">
        {AVATARS.map((a) => (
          <button
            key={a.id}
            role="radio"
            aria-checked={a.id === draftAvatar}
            onClick={() => {
              setDir(AVATARS.findIndex((x) => x.id === a.id) > index ? 1 : -1)
              setDraftAvatar(a.id)
            }}
            className={`rounded-full border px-3.5 py-1.5 text-sm transition-colors ${a.id === draftAvatar ? 'border-brass bg-brass text-ink' : 'border-paper/25 text-paper hover:border-paper/60'}`}
          >
            {a.name}
          </button>
        ))}
      </div>

      <div role="radiogroup" aria-label="Accent colour" data-swatches onKeyDown={swatchKeys} className="mt-3 flex gap-3 md:mt-5">
        {ACCENTS.map((c) => (
          <button
            key={c}
            id={`swatch-${c}`}
            role="radio"
            aria-checked={c === draftAccent}
            aria-label={accentNames[c]}
            tabIndex={c === draftAccent || (c === ACCENTS[0] && !ACCENTS.some((x) => x === draftAccent)) ? 0 : -1}
            onClick={() => setDraftAccent(c)}
            style={{ background: c }}
            className={`h-8 w-8 rounded-full ring-offset-2 ring-offset-ink transition-transform active:scale-90 ${c === draftAccent ? 'ring-2 ring-paper' : 'hover:scale-110'}`}
          />
        ))}
      </div>

      {error && (
        <p role="alert" className="mt-3 text-sm text-danger">
          {error}
        </p>
      )}
      <button
        onClick={confirm}
        disabled={busy}
        className="mt-4 w-full rounded-full bg-brass px-6 py-3 font-semibold text-ink transition-transform hover:brightness-105 active:scale-[0.98] disabled:opacity-60 md:mt-6 md:w-auto md:self-start"
      >
        {busy ? 'Saving' : 'Confirm avatar'}
      </button>
    </motion.section>
  )
}
