import { useEffect, useState, type FormEvent, type KeyboardEvent } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import { api } from '../lib/api'
import { useGame } from '../store/useGame'

const YEARS = ['1900', '1001', '2099', '2026']

// Split-flap departure board: each digit rolls vertically, settling on 2026.
function YearBoard() {
  const reduce = useReducedMotion()
  const [i, setI] = useState(reduce ? YEARS.length - 1 : 0)
  useEffect(() => {
    if (reduce || i >= YEARS.length - 1) return
    const t = setTimeout(() => setI((n) => n + 1), i === 0 ? 900 : 520)
    return () => clearTimeout(t)
  }, [i, reduce])
  const year = YEARS[i]
  return (
    <div role="img" aria-label="Destination year 2026" className="flex gap-1">
      {year.split('').map((d, k) => (
        <div
          key={k}
          aria-hidden
          className="relative h-12 w-8 overflow-hidden rounded-[3px] bg-ink font-display text-4xl font-bold leading-[3rem] text-brass md:h-16 md:w-10 md:text-5xl md:leading-[4rem]"
        >
          <AnimatePresence initial={false} mode="popLayout">
            <motion.span
              key={d + i}
              className="absolute inset-0 text-center"
              initial={{ y: '-100%' }}
              animate={{ y: 0 }}
              exit={{ y: '100%' }}
              transition={{ duration: 0.28, ease: [0.3, 0, 0.2, 1], delay: k * 0.04 }}
            >
              {d}
            </motion.span>
          </AnimatePresence>
          <span aria-hidden className="pointer-events-none absolute inset-x-0 top-1/2 h-px bg-ink-2" />
        </div>
      ))}
    </div>
  )
}

const label = 'mb-1 block text-sm text-mute'
const input =
  'w-full rounded-md border border-paper/20 bg-ink/70 px-3 py-2.5 text-base text-paper outline-none focus-visible:border-signal focus-visible:ring-2 focus-visible:ring-signal/60'

export default function AuthScreen() {
  const signedIn = useGame((s) => s.signedIn)
  const [mode, setMode] = useState<'signup' | 'signin'>('signup')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const f = Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>
    setBusy(true)
    setError('')
    try {
      const user =
        mode === 'signup'
          ? await api.signUp({ name: f.name, age: Number(f.age), college: f.college, email: f.email, password: f.password })
          : await api.signIn({ email: f.email, password: f.password })
      await signedIn(user)
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setBusy(false)
    }
  }

  function tabKeys(e: KeyboardEvent) {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return
    const next = mode === 'signup' ? 'signin' : 'signup'
    setMode(next)
    setError('')
    document.getElementById(`tab-${next}`)?.focus()
  }

  const tabs = [
    ['signup', 'Sign up'],
    ['signin', 'Sign in'],
  ] as const

  return (
    <div className="fixed inset-0 overflow-y-auto">
      <div className="flex min-h-full items-center p-0 md:pl-[8vw]">
        <motion.div
          initial={{ opacity: 0, y: 24 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6, ease: [0.2, 0.7, 0.2, 1] }}
          className="pass grid w-full bg-ink-2/95 md:w-[780px] md:grid-cols-[220px_1fr]"
        >
          <header className="relative flex h-[120px] flex-col justify-between gap-1 overflow-hidden p-4 md:h-auto md:justify-end md:gap-6 md:p-6">
            <div className="flex items-center justify-between md:block">
              <h1 className="font-display text-4xl font-extrabold leading-none text-paper md:text-6xl">Tekron 3.0</h1>
              <div className="md:hidden">
                <YearBoard />
              </div>
            </div>
            <p className="text-xs leading-snug text-mute md:text-sm">
              Annual tech fest of Newton School of Technology, ADYPU Pune
            </p>
            <div className="hidden md:block">
              <p className="mb-2 text-sm text-mute">Destination year</p>
              <YearBoard />
            </div>
            <span
              aria-hidden
              className="absolute inset-x-5 bottom-0 border-b border-dashed border-brass/50 md:inset-x-auto md:inset-y-5 md:right-0 md:bottom-auto md:border-b-0 md:border-r"
            />
          </header>

          <form onSubmit={submit} className="p-5 md:p-8">
            <div role="tablist" aria-label="Account" className="mb-5 flex gap-6">
              {tabs.map(([m, text]) => (
                <button
                  key={m}
                  id={`tab-${m}`}
                  type="button"
                  role="tab"
                  aria-selected={mode === m}
                  aria-controls="auth-panel"
                  tabIndex={mode === m ? 0 : -1}
                  onKeyDown={tabKeys}
                  onClick={() => {
                    setMode(m)
                    setError('')
                  }}
                  className={`border-b-2 pb-1 font-display text-2xl font-semibold ${mode === m ? 'border-brass text-paper' : 'border-transparent text-mute hover:text-paper'}`}
                >
                  {text}
                </button>
              ))}
            </div>

            <div id="auth-panel" role="tabpanel" aria-labelledby={`tab-${mode}`} className="space-y-3.5">
              {mode === 'signup' && (
                <>
                  <div>
                    <label className={label} htmlFor="f-name">Full name</label>
                    <input id="f-name" className={input} name="name" required maxLength={80} autoComplete="name" />
                  </div>
                  <div className="grid gap-3.5 sm:grid-cols-[90px_1fr]">
                    <div>
                      <label className={label} htmlFor="f-age">Age</label>
                      <input id="f-age" className={input} name="age" type="number" inputMode="numeric" required min={10} max={100} />
                    </div>
                    <div>
                      <label className={label} htmlFor="f-college">College</label>
                      <input id="f-college" className={input} name="college" required maxLength={120} autoComplete="organization" />
                    </div>
                  </div>
                </>
              )}
              <div>
                <label className={label} htmlFor="f-email">Email</label>
                <input id="f-email" className={input} name="email" type="email" required autoComplete="email" />
              </div>
              <div>
                <label className={label} htmlFor="f-password">
                  Password{mode === 'signup' && ' (8 characters or more)'}
                </label>
                <input
                  id="f-password"
                  className={input}
                  name="password"
                  type="password"
                  required
                  minLength={8}
                  maxLength={72}
                  autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
                />
              </div>
            </div>

            {error && (
              <p role="alert" className="mt-3 text-sm text-danger">
                {error}
              </p>
            )}
            <button
              disabled={busy}
              className="mt-5 w-full rounded-full bg-brass px-6 py-3 font-semibold text-ink transition-transform hover:brightness-105 active:scale-[0.98] disabled:opacity-60 md:w-auto"
            >
              {busy ? 'Working' : mode === 'signup' ? 'Create account' : 'Sign in'}
            </button>
            {import.meta.env.VITE_DEMO_MODE === 'true' && (
              <p className="mt-3 text-xs text-mute">
                Preview build: this isn't connected to the Tekron server. Profiles and practice registrations stay in this browser and don't count as real sign-ups.
              </p>
            )}
          </form>
        </motion.div>
      </div>
    </div>
  )
}
