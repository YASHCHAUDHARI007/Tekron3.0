import { motion } from 'framer-motion'
import { ERAS } from '../lib/eras'
import { useGame } from '../store/useGame'

const FONT = { arabian: 'font-arabian', retro: 'font-retro', future: 'font-future' } as const
const BG = {
  arabian: 'radial-gradient(ellipse at 50% 100%,#4a2a6e,#1b1446 70%)',
  retro: 'radial-gradient(ellipse at 50% 100%,#8a5a35,#2a1d14 70%)',
  future: 'radial-gradient(ellipse at 50% 100%,#142a4a,#070a1f 70%)',
} as const

// Placeholder: each era's world gets built later.
export default function EraPage() {
  const era = useGame((s) => s.era) ?? 'arabian'
  const e = ERAS[era]
  return (
    <div className="absolute inset-0 grid place-items-center p-6 text-center" style={{ background: BG[era] }}>
      <div className="era-in fixed inset-0 z-10 bg-white" aria-hidden="true" />
      <motion.main initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.5, duration: 0.7 }} className="flex flex-col items-center gap-3">
        <p className="font-display text-3xl" style={{ color: e.a }}>Year {e.year}</p>
        <h1 className={`${FONT[era]} text-5xl text-paper sm:text-7xl`}>{e.name}</h1>
        <p className="max-w-md text-lg text-mute">This world is being built. The time machine got you here, but there is nothing to explore yet.</p>
        <button type="button" autoFocus onClick={() => useGame.getState().go('host')} className="mt-4 min-h-11 cursor-pointer border-2 border-brass bg-brass px-6 font-display text-xl font-semibold tracking-wide text-ink hover:bg-[#ffd36e] active:scale-95">
          Return to 2027
        </button>
      </motion.main>
    </div>
  )
}
