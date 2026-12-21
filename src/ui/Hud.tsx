import { skip } from '../lab/cinematic'
import { useApp } from '../store/useApp'
import AuthButton from './AuthButton'
import LiverySelect from './LiverySelect'
import Lockup from './Lockup'

export default function Hud() {
  const sound = useApp((s) => s.sound)
  const phase = useApp((s) => s.phase)
  const loadError = useApp((s) => s.loadError)
  return (
    <>
      {/* edge-to-edge top fade so the centred lockup stays sharp against the ceiling strips */}
      <div className="header-scrim pointer-events-none fixed z-[59] transition-opacity duration-500" style={{ opacity: phase === 'warp' ? 0 : 1 }} aria-hidden />
      <header className="fixed left-1/2 top-[18px] z-[60] -translate-x-1/2 transition-opacity duration-500" style={{ opacity: phase === 'warp' ? 0 : 1 }}>
        <Lockup />
      </header>
      <LiverySelect />
      <div className="fixed right-3 top-3 z-[60] flex items-center gap-3 sm:right-6 sm:top-6">
        {phase === 'warp' && <button type="button" className="btn" onClick={skip}>Skip</button>}
        <AuthButton />
        <button type="button" className="icon-btn" aria-pressed={sound} aria-label={sound ? 'Sound on' : 'Sound off'} onClick={() => useApp.getState().toggleSound()}>
          <svg width="18" height="18" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" aria-hidden>
            <path d="M3 8v4h3l4 3V5L6 8H3Z" fill="currentColor" />
            {sound ? <path d="M13 7.5a3.5 3.5 0 0 1 0 5M15.5 5a7 7 0 0 1 0 10" /> : <path d="M13.5 8l4 4m0-4l-4 4" />}
          </svg>
        </button>
      </div>
      {(phase === 'hub' || phase === 'era') && (
        <footer className="fixed left-3 z-[5] flex flex-col gap-1.5 px-1 text-xs text-silver sm:left-6" style={{ bottom: 'max(0.4rem, env(safe-area-inset-bottom))' }}>
          <p className="made-by m-0">Made by humans of <strong>NST-SDC</strong></p>
          {/* required by the model's CC BY 4.0 licence */}
          <a href="https://sketchfab.com/3d-models/stealth-starship-fb7156783f3e4b6bb9f5272a981f47ee" target="_blank" rel="noreferrer"
            className="underline-offset-2 hover:text-paper hover:underline">
            Stealth Starship by normo, CC BY 4.0
          </a>
        </footer>
      )}
      {loadError && (
        <p role="alert" className="fixed left-1/2 top-1/2 z-[60] -translate-x-1/2 -translate-y-1/2 border border-danger/60 bg-ink/90 px-5 py-3 text-paper">
          Part of the 3D lab couldn't load. Reload the page to try again.
        </p>
      )}
    </>
  )
}
