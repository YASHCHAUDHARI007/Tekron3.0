// Global input state read by the loop. Keyboard is ignored while typing in form fields.
const held = new Set<string>()
const pressed = new Set<string>()

const typing = (e: KeyboardEvent) => {
  const t = e.target as HTMLElement | null
  return !!t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))
}

window.addEventListener('keydown', (e) => {
  if (typing(e)) return
  const k = e.key.toLowerCase()
  if (!held.has(k)) pressed.add(k)
  held.add(k)
  if (k.startsWith('arrow') || k === ' ') e.preventDefault()
})
window.addEventListener('keyup', (e) => held.delete(e.key.toLowerCase()))
window.addEventListener('blur', () => held.clear())

export const input = {
  /** touch joystick vector, -1..1 each axis; written by <Joystick/> */
  stick: { x: 0, y: 0 },
  /** click/tap-to-walk destination in world units; null when none */
  target: null as null | { x: number; y: number },
  /** keyboard + joystick direction, normalised to length ≤ 1 */
  axis() {
    let x = this.stick.x
    let y = this.stick.y
    if (held.has('a') || held.has('arrowleft')) x -= 1
    if (held.has('d') || held.has('arrowright')) x += 1
    if (held.has('w') || held.has('arrowup')) y -= 1
    if (held.has('s') || held.has('arrowdown')) y += 1
    const len = Math.hypot(x, y)
    return len > 1 ? { x: x / len, y: y / len } : { x, y }
  },
  /** true once per physical key press (call from the loop) */
  consume(key: string) {
    return pressed.delete(key)
  },
  /** mark a key as pressed once (touch action button) */
  press(key: string) {
    pressed.add(key.toLowerCase())
  },
  clearPressed() {
    pressed.clear()
  },
}
