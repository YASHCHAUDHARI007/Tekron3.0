import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from 'react'
import { AnimatePresence, animate, motion, useReducedMotion } from 'framer-motion'
import { api } from '../lib/api'
import { useGame } from '../store/useGame'
import { ACCENTS, AVATARS } from '../art/avatars/meta'
import { Avatar, OUTFITS, type AvatarMotion } from '../art/avatars/Avatar'

const accentNames: Record<string, string> = {
  '#f2c14e': 'Brass',
  '#5ce1ff': 'Signal',
  '#ff7a6b': 'Coral',
  '#6ff0b0': 'Mint',
  '#a98bff': 'Violet',
  '#ff8fb8': 'Rose',
}
const TAGS: Record<string, string[]> = {
  nova: ['Fearless', 'Chai powered', 'Never lost'],
  rook: ['Hands-on', 'Tinkerer', 'Steady'],
  sable: ['Curious', 'Night owl', 'Well read'],
  pip: ['Cheerful', 'Tiny but loud', 'Beeps first'],
}
const EASE = [0.2, 0.7, 0.2, 1] as const

// fixed sparkle layout around the pedestal (left %, bottom %, duration, delay, drift)
const SPARKLES = [
  [22, 20, 4.2, 0, -12], [30, 14, 5, 1.2, 10], [40, 22, 3.8, 2.1, -6], [50, 12, 4.6, 0.6, 8], [60, 20, 5.2, 1.8, -10],
  [70, 14, 4, 2.6, 14], [78, 22, 4.8, 0.9, -8], [35, 18, 5.4, 3.1, 6], [65, 16, 4.4, 3.4, -14],
] as const
// celebration burst: 16 rays
const BURST = Array.from({ length: 16 }, (_, i) => {
  const a = (i / 16) * Math.PI * 2 + (i % 2) * 0.2
  const r = 90 + (i % 3) * 38
  return { dx: Math.cos(a) * r, dy: Math.sin(a) * r * 0.75 - 30, brass: i % 2 === 0 }
})

// Roving-tabindex radio group: arrow keys move the selection and focus.
function useRoving(count: number, index: number, set: (i: number) => void) {
  return (e: KeyboardEvent<HTMLElement>) => {
    const d = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 0
    if (!d) return
    e.preventDefault()
    const next = (index + d + count) % count
    set(next)
    e.currentTarget.querySelectorAll<HTMLElement>('[role="radio"]')[next]?.focus()
  }
}

const wordV = {
  in: {},
  show: { transition: { staggerChildren: 0.035, delayChildren: 0.05 } },
  out: {},
}
const letterV = {
  in: (d: number) => ({ y: d > 0 ? '112%' : '-112%' }),
  show: { y: 0, transition: { duration: 0.38, ease: EASE } },
  out: (d: number) => ({ y: d > 0 ? '-112%' : '112%', transition: { duration: 0.18, ease: [0.4, 0, 1, 1] as const } }),
}

// Split-flap style name: letters roll in staggered, the old name leaves all at once.
function FlapName({ text, dir }: { text: string; dir: number }) {
  return (
    <h2
      aria-label={text}
      className="relative h-[1.08em] overflow-hidden font-display text-[clamp(4.5rem,15vh,8rem)] font-extrabold leading-[1.08] text-paper max-md:text-7xl"
    >
      <AnimatePresence initial mode="popLayout" custom={dir}>
        <motion.span key={text} aria-hidden className="flex" variants={wordV} initial="in" animate="show" exit="out" custom={dir}>
          {[...text].map((ch, i) => (
            <motion.span key={i} variants={letterV} custom={dir} className="inline-block">
              {ch}
            </motion.span>
          ))}
        </motion.span>
      </AnimatePresence>
    </h2>
  )
}

function Pedestal() {
  return (
    <svg viewBox="0 0 480 150" className="h-full w-full overflow-visible" aria-hidden>
      <defs>
        <linearGradient id="ped-side" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#3a428f" />
          <stop offset="0.45" stopColor="#262c6e" />
          <stop offset="1" stopColor="#141848" />
        </linearGradient>
        <linearGradient id="ped-top" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#4a53a8" />
          <stop offset="1" stopColor="#242a6b" />
        </linearGradient>
        <radialGradient id="ped-glow">
          <stop offset="0" style={{ stopColor: 'var(--accent)', stopOpacity: 0.4 }} />
          <stop offset="1" style={{ stopColor: 'var(--accent)', stopOpacity: 0 }} />
        </radialGradient>
        <linearGradient id="ped-beam" x1="0" y1="1" x2="0" y2="0">
          <stop offset="0" style={{ stopColor: 'var(--accent)', stopOpacity: 0.28 }} />
          <stop offset="1" style={{ stopColor: 'var(--accent)', stopOpacity: 0 }} />
        </linearGradient>
      </defs>
      <ellipse cx="240" cy="78" rx="236" ry="66" fill="url(#ped-glow)" />
      <path d="M90 56 L40 -250 L440 -250 L390 56Z" fill="url(#ped-beam)" className="ring-breathe" />
      <path d="M40 58 L40 100 Q40 134 240 134 Q440 134 440 100 L440 58Z" fill="url(#ped-side)" stroke="#0c0f33" strokeWidth="3" />
      <path d="M40 98 Q240 140 440 98" fill="none" stroke="#f2c14e" strokeWidth="2.5" opacity=".8" />
      <ellipse cx="240" cy="58" rx="200" ry="34" fill="url(#ped-top)" stroke="#0c0f33" strokeWidth="3" />
      <path d="M62 50 Q110 28 200 26" fill="none" stroke="#fff" strokeWidth="2.5" strokeLinecap="round" opacity=".35" />
      <ellipse cx="240" cy="58" rx="156" ry="25" fill="url(#ped-glow)" />
      <g className="ring-breathe" fill="none" style={{ stroke: 'var(--accent)' }}>
        <ellipse cx="240" cy="58" rx="160" ry="26" strokeWidth="4" />
        <ellipse cx="240" cy="58" rx="118" ry="18" strokeWidth="1.5" opacity=".6" />
      </g>
    </svg>
  )
}

function Swatch({ active, tab, children, ...rest }: { active: boolean; tab: boolean; children: ReactNode } & React.ComponentProps<'button'>) {
  return (
    <button role="radio" aria-checked={active} tabIndex={tab ? 0 : -1} {...rest}>
      {children}
    </button>
  )
}

const swapV = {
  enter: ({ d, first }: { d: number; first: boolean }) => ({ x: first ? 0 : d * 150, y: first ? -320 : -36, opacity: 0 }),
  show: ({ first }: { first: boolean }) => ({
    x: 0,
    y: 0,
    opacity: 1,
    scaleX: [1, 1.12, 0.97, 1],
    scaleY: [1, 0.86, 1.04, 1],
    transition: {
      x: { duration: 0.34, ease: EASE },
      y: { duration: first ? 0.55 : 0.34, delay: first ? 0.32 : 0, ease: first ? ([0.5, 0, 0.9, 0.6] as const) : EASE },
      opacity: { duration: 0.2, delay: first ? 0.32 : 0 },
      scaleX: { duration: 0.5, delay: first ? 0.84 : 0.26, times: [0, 0.35, 0.7, 1] },
      scaleY: { duration: 0.5, delay: first ? 0.84 : 0.26, times: [0, 0.35, 0.7, 1] },
    },
  }),
  exit: ({ d }: { d: number }) => ({ x: -d * 130, opacity: 0, transition: { duration: 0.2, ease: [0.4, 0, 1, 1] as const } }),
}

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms))

export default function AvatarPicker() {
  const { user, draftAvatar, draftAccent, draftOutfit, setDraftAvatar, setDraftAccent, setDraftOutfit, setUser, go } = useGame()
  const reduce = !!useReducedMotion()
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [dir, setDir] = useState(1)
  const [flash, setFlash] = useState({ n: 0, delay: 0.85 })
  const [burst, setBurst] = useState(0)
  const [first, setFirst] = useState(true)
  const jump = useRef<HTMLDivElement>(null)
  const mo = useRef<AvatarMotion>({ moving: 0, facing: 'down', cheer: 0 })
  useEffect(() => {
    const t = setTimeout(() => setFirst(false), 1600)
    return () => clearTimeout(t)
  }, [])

  const index = Math.max(0, AVATARS.findIndex((a) => a.id === draftAvatar))
  const current = AVATARS[index]
  const outfits = OUTFITS[current.id]
  const accentIdx = Math.max(0, ACCENTS.findIndex((a) => a === draftAccent))

  function choose(i: number, d?: number) {
    if (busy || i === index) return
    setDir(d ?? (i > index ? 1 : -1))
    setDraftAvatar(AVATARS[i].id)
    setFlash((f) => ({ n: f.n + 1, delay: 0.3 }))
  }
  const step = (d: number) => choose((index + d + AVATARS.length) % AVATARS.length, d)

  useEffect(() => {
    const onKey = (e: globalThis.KeyboardEvent) => {
      if ((e.target as HTMLElement).closest('[role="radiogroup"]')) return
      if (e.key === 'ArrowLeft') step(-1)
      else if (e.key === 'ArrowRight') step(1)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  async function confirm() {
    if (busy) return
    setBusy(true)
    setError('')
    let done = false
    try {
      const save = api.setAvatar(draftAvatar, draftAccent, draftOutfit)
      save.catch(() => {})
      if (!reduce && jump.current) {
        // classic RPG spin (down, right, up, left, down), then a jump with arms raised
        const spin = ['right', 'up', 'left', 'down'] as const
        for (const f of spin) {
          mo.current.facing = f
          await wait(110)
        }
        mo.current.cheer = 1
        setBurst((n) => n + 1)
        setFlash((f) => ({ n: f.n + 1, delay: 0.12 }))
        animate(jump.current, { y: [0, -90, 0] }, { duration: 0.62, ease: ['easeOut', 'easeIn'] })
        animate(jump.current, { scaleY: [1, 1.07, 1, 0.88, 1] }, { duration: 0.62, times: [0, 0.12, 0.5, 0.86, 1] })
        await wait(760)
      }
      const u = await save
      done = true
      setUser(u)
      go('hub')
    } catch (err) {
      setError((err as Error).message || 'Could not save your avatar. Check your connection and try again.')
    } finally {
      mo.current.cheer = 0
      if (!done) setBusy(false)
    }
  }

  const outfitKeys = useRoving(3, draftOutfit, setDraftOutfit)
  const accentKeys = useRoving(ACCENTS.length, accentIdx, (i) => setDraftAccent(ACCENTS[i]))
  const cardKeys = useRoving(AVATARS.length, index, (i) => choose(i))

  const first_ = user?.name.split(' ')[0] ?? 'traveller'
  const rise = (delay: number, y = 18) =>
    reduce ? {} : { initial: { opacity: 0, y }, animate: { opacity: 1, y: 0 }, transition: { duration: 0.5, delay, ease: EASE } }
  const arrowBtn =
    'grid h-11 w-11 place-items-center rounded-full border border-paper/25 text-paper transition-colors hover:border-brass hover:text-brass active:scale-95'

  const confirmArea = (cls: string) => (
    <div className={cls}>
      {error && (
        <p role="alert" className="mb-2 text-sm text-danger">
          {error}
        </p>
      )}
      <button
        type="button"
        onClick={confirm}
        disabled={busy}
        className="h-14 w-full rounded-full bg-brass px-10 font-display text-2xl font-bold text-ink transition-transform hover:brightness-105 active:scale-[0.97] disabled:opacity-70 md:w-auto"
      >
        {busy ? 'Saving' : 'Choose avatar'}
      </button>
    </div>
  )

  return (
    <section
      aria-label="Choose your avatar"
      style={{ '--accent': draftAccent } as CSSProperties}
      className="fixed inset-0 z-10 overflow-y-auto overflow-x-hidden md:overflow-hidden"
    >
      <div className="flex min-h-full flex-col md:grid md:h-full md:grid-cols-[minmax(440px,34rem)_1fr] md:grid-rows-[auto_1fr_auto]">
        {/* stage */}
        <motion.div
          {...(reduce ? {} : { initial: { opacity: 0, y: 60 }, animate: { opacity: 1, y: 0 }, transition: { duration: 0.55, ease: EASE } })}
          className="relative h-[40vh] min-h-[280px] shrink-0 md:col-start-2 md:row-span-2 md:row-start-1 md:h-auto"
        >
          <div
            aria-hidden
            className="absolute bottom-0 left-1/2 aspect-[480/150] h-[24%] -translate-x-1/2"
          >
            <Pedestal />
            <div
              key={flash.n}
              className="ring-flash left-[16.7%] top-[21.3%] h-[34.7%] w-[66.7%]"
              style={{ animationDelay: `${flash.delay}s` }}
            />
          </div>
          <div aria-hidden className="pointer-events-none absolute inset-x-0 bottom-0 h-[40%]">
            {SPARKLES.map(([l, b, d, dl, sx], i) => (
              <span key={i} className="sparkle" style={{ left: `${l}%`, bottom: `${b}%`, '--d': `${d}s`, '--dl': `${dl}s`, '--sx': `${sx}px` } as CSSProperties} />
            ))}
          </div>
          <div className="absolute inset-x-0 bottom-[8%] flex h-[88%] justify-center">
            <AnimatePresence mode="popLayout" custom={{ d: dir, first: first }}>
              <motion.div
                key={current.id}
                custom={{ d: dir, first: first }}
                variants={swapV}
                initial={reduce ? false : 'enter'}
                animate="show"
                exit={reduce ? { opacity: 0 } : 'exit'}
                style={{ transformOrigin: '50% 92%' }}
                className="aspect-[5/8] h-full"
              >
                <div ref={jump} className="h-full w-full" style={{ transformOrigin: '50% 92%' }}>
                  <Avatar
                    id={current.id}
                    accent={draftAccent}
                    outfit={draftOutfit}
                    motion={mo.current}
                    title={`${current.name}, ${current.role}`}
                    className="h-full w-full"
                  />
                </div>
              </motion.div>
            </AnimatePresence>
          </div>
          {burst > 0 && (
            <div key={burst} aria-hidden className="pointer-events-none absolute bottom-[38%] left-1/2">
              {BURST.map((b, i) => (
                <span
                  key={i}
                  className="burst"
                  style={{ '--dx': `${b.dx}px`, '--dy': `${b.dy}px`, background: b.brass ? '#f2c14e' : 'var(--accent)' } as CSSProperties}
                />
              ))}
            </div>
          )}
        </motion.div>

        {/* info */}
        <div className="px-5 pt-5 md:col-start-1 md:row-start-1 md:px-12 md:pt-10">
          <motion.p {...rise(0.15, 8)} className="text-sm text-mute md:text-base">
            Choose your traveller, {first_}
          </motion.p>
          <div className="mt-1 flex items-center gap-3">
            <button className={`${arrowBtn} md:hidden`} onClick={() => step(-1)} aria-label="Previous traveller">
              <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2"><path d="M10 3 5 8l5 5" /></svg>
            </button>
            <div className="min-w-0 flex-1">
              <FlapName text={current.name} dir={dir} />
            </div>
            <button className={`${arrowBtn} md:hidden`} onClick={() => step(1)} aria-label="Next traveller">
              <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2"><path d="m6 3 5 5-5 5" /></svg>
            </button>
          </div>
          <p className="sr-only" aria-live="polite">{`${current.name}, ${current.role}`}</p>
          <motion.div {...rise(0.3)}>
            <AnimatePresence mode="popLayout" initial={false} custom={dir}>
              <motion.div
                key={current.id}
                custom={dir}
                variants={{
                  in: (d: number) => ({ opacity: 0, x: d * 16 }),
                  show: { opacity: 1, x: 0, transition: { duration: 0.28, ease: EASE } },
                  out: { opacity: 0, transition: { duration: 0.12 } },
                }}
                initial="in"
                animate="show"
                exit="out"
              >
                <p className="font-display text-2xl font-semibold text-brass md:text-3xl">{current.role}</p>
                <p className="mt-1 min-h-[4.5rem] max-w-[34ch] text-[0.95rem] leading-snug text-mute md:mt-2 md:text-base">{current.blurb}</p>
                <ul className="mt-2 flex flex-wrap gap-2">
                  {TAGS[current.id].map((t) => (
                    <li key={t} className="rounded-md border border-paper/20 px-2.5 py-1 text-sm text-paper/90">
                      {t}
                    </li>
                  ))}
                </ul>
              </motion.div>
            </AnimatePresence>
          </motion.div>
        </div>

        {/* cards */}
        <motion.div
          {...rise(0.4, 30)}
          role="radiogroup"
          aria-label="Traveller"
          onKeyDown={cardKeys}
          className="flex snap-x snap-mandatory gap-3 overflow-x-auto px-5 pb-3 pt-6 md:col-span-2 md:row-start-3 md:justify-center md:gap-4 md:overflow-visible md:px-8 md:pb-8 md:pt-2"
        >
          {AVATARS.map((a, i) => {
            const on = a.id === draftAvatar
            return (
              <Swatch
                key={a.id}
                active={on}
                tab={on}
                onClick={() => choose(i)}
                className={`relative w-[104px] shrink-0 snap-center rounded-t-[18px] rounded-b-md bg-ink-2/90 pb-2 text-left transition-transform duration-200 ease-out md:w-[150px] ${on ? '-translate-y-2.5' : 'hover:-translate-y-1'}`}
              >
                <span aria-hidden className={`pointer-events-none absolute -inset-px rounded-[inherit] border-2 border-brass transition-opacity duration-200 ${on ? 'opacity-100' : 'opacity-0'}`} />
                <span className="relative block h-[8.2rem] pt-3 md:h-[9.6rem]">
                  <span aria-hidden className="absolute inset-x-3 bottom-1 h-6 rounded-[50%] opacity-60" style={{ background: 'radial-gradient(closest-side, var(--accent), transparent)' }} />
                  <Avatar id={a.id} accent={draftAccent} outfit={draftOutfit} className="relative h-full w-full" />
                </span>
                <span className="mt-1 block px-3 font-display text-2xl font-bold leading-none text-paper">{a.name}</span>
                <span className="block px-3 text-xs text-mute">{a.role}</span>
              </Swatch>
            )
          })}
        </motion.div>

        {/* controls */}
        <div className="px-5 md:col-start-1 md:row-start-2 md:px-12">
          <motion.div {...rise(0.34)} className="mt-5 md:mt-6">
            <p id="outfit-label" className="text-sm text-mute">Outfit</p>
            <div role="radiogroup" aria-labelledby="outfit-label" onKeyDown={outfitKeys} className="mt-1.5 flex flex-wrap gap-2">
              {outfits.map((o, i) => (
                <Swatch
                  key={o.name}
                  active={i === draftOutfit}
                  tab={i === draftOutfit}
                  onClick={() => setDraftOutfit(i)}
                  className={`flex min-h-11 items-center gap-2 rounded-full border px-3.5 text-sm transition-colors ${i === draftOutfit ? 'border-brass bg-brass/15 text-paper' : 'border-paper/25 text-mute hover:border-paper/60 hover:text-paper'}`}
                >
                  <span aria-hidden className="flex -space-x-1">
                    {[o.colors.main, o.colors.dark, o.colors.trim].map((col) => (
                      <span key={col} className="h-3.5 w-3.5 rounded-full border border-ink" style={{ background: col }} />
                    ))}
                  </span>
                  {o.name}
                </Swatch>
              ))}
            </div>
          </motion.div>
          <motion.div {...rise(0.38)} className="mt-3 md:mt-4">
            <p id="accent-label" className="text-sm text-mute">Glow colour</p>
            <div role="radiogroup" aria-labelledby="accent-label" onKeyDown={accentKeys} className="mt-0.5 flex">
              {ACCENTS.map((col, i) => (
                <Swatch
                  key={col}
                  active={col === draftAccent}
                  tab={i === accentIdx}
                  aria-label={accentNames[col]}
                  onClick={() => setDraftAccent(col)}
                  className="group grid h-11 w-11 place-items-center"
                >
                  <span
                    className={`block h-8 w-8 rounded-full ring-offset-2 ring-offset-ink transition-transform group-active:scale-90 ${col === draftAccent ? 'ring-2 ring-paper' : 'group-hover:scale-110'}`}
                    style={{ background: col }}
                  />
                </Swatch>
              ))}
            </div>
          </motion.div>
          {confirmArea('mt-5 hidden md:block')}
        </div>

        {/* mobile sticky action */}
        {confirmArea('sticky bottom-0 z-20 mt-auto bg-gradient-to-t from-ink via-ink/95 to-transparent px-5 pb-[max(1rem,env(safe-area-inset-bottom))] pt-5 md:hidden')}
      </div>
    </section>
  )
}
