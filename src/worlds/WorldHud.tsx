import { AnimatePresence, motion } from 'framer-motion'
import { useState, type ReactNode } from 'react'
import { useGame } from '../store/useGame'
import type { Era } from '../lib/api'
import { ERAS } from './eras'

type Props = {
  era: Era
  rideLabel: string | null // null until the mount is granted
  riding: boolean
  busy: boolean
  onReturn: () => void
  onToggleRide: () => void
}

const Icon = ({ children }: { children: ReactNode }) => (
  <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    {children}
  </svg>
)

/** Era-themed world HUD: location card (top-left), return / ride / graphics / menu (top-right). */
export default function WorldHud({ era, rideLabel, riding, busy, onReturn, onToggleRide }: Props) {
  const e = ERAS[era]
  const quality = useGame((s) => s.quality)
  const setQuality = useGame((s) => s.setQuality)
  const signOut = useGame((s) => s.signOut)
  const [menu, setMenu] = useState(false)
  const btn =
    'grid min-h-11 min-w-11 place-items-center rounded-full border px-3 text-base font-semibold outline-none transition-colors focus-visible:ring-2 focus-visible:ring-signal disabled:opacity-45'
  const st = { background: `${e.colors.bg}d9`, borderColor: `${e.colors.main}99`, color: e.colors.text }

  return (
    <>
      <div className="pointer-events-none fixed left-3 top-3 z-20 sm:left-5 sm:top-5">
        <div className="rounded-r-xl border-l-4 py-1.5 pl-3 pr-5" style={{ background: `${e.colors.bg}d9`, borderColor: e.colors.main }}>
          <p className={`${e.font} text-2xl leading-none`} style={{ color: e.colors.text }}>
            {e.name}
          </p>
          <p className="mt-1 font-display text-lg font-semibold leading-none" style={{ color: e.colors.main }}>
            Year {e.year}
          </p>
        </div>
      </div>

      <div className="fixed right-3 top-3 z-20 flex max-w-[calc(100vw-11rem)] flex-wrap justify-end gap-2 sm:right-5 sm:top-5 sm:max-w-none" onKeyDown={(ev) => ev.key === 'Escape' && setMenu(false)}>
        <button className={btn} style={st} onClick={onReturn} disabled={busy} aria-label="Return to time machine">
          <span className="flex items-center gap-2">
            <Icon>
              <circle cx="12" cy="12" r="9" />
              <path d="M12 7v5l3 2" />
            </Icon>
            <span className="hidden sm:inline">Return to time machine</span>
          </span>
        </button>
        {rideLabel && (
          <button className={btn} style={riding ? { ...st, background: e.colors.main, color: e.colors.bg } : st} onClick={onToggleRide} disabled={busy} aria-pressed={riding}>
            {riding ? 'Walk' : rideLabel}
          </button>
        )}
        <button
          className={btn}
          style={st}
          onClick={() => setQuality(quality === 'high' ? 'balanced' : 'high')}
          aria-label={`Graphics quality: ${quality === 'high' ? 'High' : 'Balanced'}. Switch to ${quality === 'high' ? 'Balanced' : 'High'}`}
        >
          <span className="flex items-center gap-2">
            <Icon>
              <path d="M4 7h10M18 7h2M4 17h2M10 17h10" />
              <circle cx="16" cy="7" r="2" />
              <circle cx="8" cy="17" r="2" />
            </Icon>
            <span className="hidden sm:inline">{quality === 'high' ? 'High' : 'Balanced'}</span>
          </span>
        </button>
        <div className="relative">
          <button className={btn} style={st} aria-label="Menu" aria-expanded={menu} onClick={() => setMenu((m) => !m)}>
            <Icon>
              <path d="M4 7h16M4 12h16M4 17h16" />
            </Icon>
          </button>
          <AnimatePresence>
            {menu && (
              <motion.div
                initial={{ opacity: 0, y: -6, scale: 0.96 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: -6, scale: 0.96 }}
                transition={{ duration: 0.15 }}
                className="absolute right-0 top-13 w-40 origin-top-right rounded-xl border p-1.5"
                style={{ background: e.colors.bg, borderColor: e.colors.main }}
              >
                <button onClick={signOut} className="min-h-11 w-full rounded-lg px-3 text-left font-medium outline-none hover:bg-white/10 focus-visible:ring-2 focus-visible:ring-signal" style={{ color: e.colors.text }}>
                  Sign out
                </button>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>
    </>
  )
}
