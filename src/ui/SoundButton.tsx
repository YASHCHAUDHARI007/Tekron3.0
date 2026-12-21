import { useApp } from '../store/useApp'

// Sound on/off key, shared by the lab HUD and the module pages.
export default function SoundButton() {
  const sound = useApp((s) => s.sound)
  return (
    <button type="button" className="icon-btn" aria-pressed={sound} aria-label={sound ? 'Sound on' : 'Sound off'} onClick={() => useApp.getState().toggleSound()}>
      <svg width="18" height="18" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" aria-hidden>
        <path d="M3 8v4h3l4 3V5L6 8H3Z" fill="currentColor" />
        {sound ? <path d="M13 7.5a3.5 3.5 0 0 1 0 5M15.5 5a7 7 0 0 1 0 10" /> : <path d="M13.5 8l4 4m0-4l-4 4" />}
      </svg>
    </button>
  )
}
