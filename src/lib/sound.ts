// Interface sounds, synthesised (Web Audio). The voyage is src/audio/travelAudio.ts. Off by default; the toggle lives in the store.
let ctx: AudioContext | null = null
let enabled = false

function ac() {
  ctx ??= new AudioContext()
  if (ctx.state === 'suspended') void ctx.resume()
  return ctx
}

export const sfx = {
  enable(on: boolean) {
    enabled = on
    if (on) ac()
  },
  tick(high = false) {
    if (!enabled) return
    const c = ac()
    const o = c.createOscillator()
    const g = c.createGain()
    o.type = 'square'
    o.frequency.value = high ? 1900 : 1300
    g.gain.setValueAtTime(0.05, c.currentTime)
    g.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + 0.05)
    o.connect(g).connect(c.destination)
    o.start()
    o.stop(c.currentTime + 0.06)
  },
  // Chitrangda starts a reply: two soft sine partials, like an open comms channel.
  chime() {
    if (!enabled) return
    const c = ac(), t = c.currentTime
    ;[[1318.5, 0], [1975.5, 0.07]].forEach(([f, d]) => {
      const o = c.createOscillator()
      const g = c.createGain()
      o.frequency.value = f
      g.gain.setValueAtTime(0.0001, t + d)
      g.gain.exponentialRampToValueAtTime(0.022, t + d + 0.02)
      g.gain.exponentialRampToValueAtTime(0.0001, t + d + 0.55)
      o.connect(g).connect(c.destination)
      o.start(t + d)
      o.stop(t + d + 0.6)
    })
  },
}
