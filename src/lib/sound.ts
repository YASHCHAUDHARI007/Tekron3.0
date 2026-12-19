// Synthesised audio only (Web Audio). Off by default; the toggle lives in the store.
let ctx: AudioContext | null = null
let enabled = false
let hum: { stop: () => void } | null = null

function ac() {
  ctx ??= new AudioContext()
  if (ctx.state === 'suspended') void ctx.resume()
  return ctx
}

function noise(c: AudioContext, secs: number) {
  const b = c.createBuffer(1, c.sampleRate * secs, c.sampleRate)
  const d = b.getChannelData(0)
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1
  const s = c.createBufferSource()
  s.buffer = b
  return s
}

export const sfx = {
  enable(on: boolean) {
    enabled = on
    if (on) ac()
    else this.humOff()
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
  humOn(rise = 0) {
    if (!enabled || hum) return
    const c = ac()
    const g = c.createGain()
    g.gain.setValueAtTime(0, c.currentTime)
    g.gain.linearRampToValueAtTime(0.09, c.currentTime + 0.8)
    const lp = c.createBiquadFilter()
    lp.type = 'lowpass'
    lp.frequency.value = 240
    const oscs = [55, 82.5].map((f) => {
      const o = c.createOscillator()
      o.type = 'sawtooth'
      o.frequency.value = f
      if (rise) o.frequency.exponentialRampToValueAtTime(f * (1 + rise), c.currentTime + 4)
      o.connect(lp)
      o.start()
      return o
    })
    lp.connect(g).connect(c.destination)
    hum = {
      stop: () => {
        g.gain.linearRampToValueAtTime(0, c.currentTime + 0.4)
        oscs.forEach((o) => o.stop(c.currentTime + 0.5))
      },
    }
  },
  humOff() {
    hum?.stop()
    hum = null
  },
  whoosh(secs = 1.6) {
    if (!enabled) return
    const c = ac()
    const n = noise(c, secs)
    const f = c.createBiquadFilter()
    f.type = 'bandpass'
    f.Q.value = 0.8
    f.frequency.setValueAtTime(300, c.currentTime)
    f.frequency.exponentialRampToValueAtTime(3200, c.currentTime + secs)
    const g = c.createGain()
    g.gain.setValueAtTime(0.0001, c.currentTime)
    g.gain.exponentialRampToValueAtTime(0.25, c.currentTime + secs * 0.6)
    g.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + secs)
    n.connect(f).connect(g).connect(c.destination)
    n.start()
  },
}
