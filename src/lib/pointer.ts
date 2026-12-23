// Tells the control under the pointer where it is being touched: --mx / --my in px for the light, --tx / --ty from -1 to 1
// for the tilt. One listener for the whole site; styles/motion.css does the rest.
const KEYS = '.btn, .icon-btn, .launch, .era, .chip-act, .chit-send, .chit-eye, .chit-close, .avatar-card, .pg-card, .pg-tab'

export function trackPointer() {
  document.addEventListener('pointermove', (e) => {
    const el = (e.target as Element).closest<HTMLElement>(KEYS)
    if (!el) return
    const r = el.getBoundingClientRect()
    const x = e.clientX - r.left, y = e.clientY - r.top
    el.style.setProperty('--mx', `${x}px`)
    el.style.setProperty('--my', `${y}px`)
    el.style.setProperty('--tx', String((x / r.width) * 2 - 1))
    el.style.setProperty('--ty', String((y / r.height) * 2 - 1))
  }, { passive: true })

  // the ring that every press sends out; styled and timed by .shock in motion.css
  document.addEventListener('pointerdown', (e) => {
    const key = (e.target as Element).closest('a, button:not(:disabled), summary')
    if (!key || matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const ring = document.createElement('i')
    ring.className = 'shock'
    ring.style.left = `${e.clientX}px`
    ring.style.top = `${e.clientY}px`
    // an open dialog is in the top layer, and body lies below it
    const host = key.closest('dialog') ?? document.body
    host.append(ring)
    setTimeout(() => ring.remove(), 600)
  }, { passive: true })
}
