import { useGame } from '../store/useGame'

export default function Hud() {
  const sound = useGame((s) => s.sound)
  const phase = useGame((s) => s.phase)
  const shipError = useGame((s) => s.shipError)
  return (
    <>
      <p className="pointer-events-none fixed left-4 top-4 z-[60] font-display text-2xl font-semibold tracking-[0.3em] text-paper/90 sm:left-6 sm:top-5">TEKRON 3.0</p>
      <button
        type="button"
        className="hud-chip fixed right-3 top-3 z-[60] sm:right-5 sm:top-4"
        aria-pressed={sound}
        aria-label={sound ? 'Sound on' : 'Sound off'}
        onClick={() => useGame.getState().toggleSound()}
      >
        <svg width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" aria-hidden>
          <path d="M3 8v4h3l4 3V5L6 8H3Z" fill="currentColor" />
          {sound ? <path d="M13 7.5a3.5 3.5 0 0 1 0 5M15.5 5a7 7 0 0 1 0 10" /> : <path d="M13.5 8l4 4m0-4l-4 4" />}
        </svg>
      </button>
      {(phase === 'hub' || phase === 'era') && (
        <a
          href="https://sketchfab.com/3d-models/milano-2d7c47e5ace0407b8e74cb22761c10ae"
          target="_blank"
          rel="noreferrer"
          className="fixed bottom-1.5 right-3 z-[5] rounded px-1 text-xs text-[#9aa4d8] underline-offset-2 hover:text-paper hover:underline sm:right-5"
          style={{ bottom: 'max(0.25rem, env(safe-area-inset-bottom))' }}
        >
          Milano model by kalebkoopa · CC BY 4.0
        </a>
      )}
      {shipError && (
        <p role="alert" className="fixed left-1/2 top-1/2 z-[60] -translate-x-1/2 -translate-y-1/2 rounded-xl border border-danger/60 bg-ink/90 px-5 py-3 text-paper">
          The ship couldn't load. Reload the page to try again.
        </p>
      )}
    </>
  )
}
