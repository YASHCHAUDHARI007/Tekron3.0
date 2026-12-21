// Synthesised audio only (Web Audio). Off by default; the toggle lives in the store.
let ctx: AudioContext | null = null
let enabled = false
let hum: { stop: () => void } | null = null
const live = new Set<AudioScheduledSourceNode>() // travel-sequence voices, so skip and reset can silence them

// Start a source now and stop it after `secs`; tracked until it ends.
function voice(src: AudioScheduledSourceNode, out: AudioNode | AudioParam, secs: number) {
  const c = src.context
  if (out instanceof AudioParam) src.connect(out)
  else src.connect(out)
  src.start()
  src.stop(c.currentTime + secs)
  live.add(src)
  src.onended = () => live.delete(src)
}

// Gain with an attack-hold-release envelope.
function env(c: AudioContext, peak: number, attack: number, secs: number, release = 0.4) {
  const g = c.createGain()
  const t = c.currentTime
  g.gain.setValueAtTime(0.0001, t)
  g.gain.exponentialRampToValueAtTime(peak, t + attack)
  g.gain.setValueAtTime(peak, t + Math.max(attack, secs - release))
  g.gain.exponentialRampToValueAtTime(0.0001, t + secs)
  g.connect(c.destination)
  return g
}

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
    else { this.humOff(); this.stopAll() }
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
  // Cosmic glide: sub-bass hum sliding 42 -> 65 Hz under an airy high shimmer.
  glide(secs: number) {
    if (!enabled) return
    const c = ac(), t = c.currentTime
    const lp = c.createBiquadFilter()
    lp.type = 'lowpass'
    lp.frequency.value = 160
    lp.connect(env(c, 0.16, 0.6, secs, 0.6))
    for (const [type, f] of [['sine', 42], ['sawtooth', 42.4]] as const) {
      const o = c.createOscillator()
      o.type = type
      o.frequency.setValueAtTime(f, t)
      o.frequency.exponentialRampToValueAtTime(f * 1.55, t + secs)
      voice(o, lp, secs)
    }
    const air = env(c, 0.018, 1.0, secs, 0.8)
    for (const f of [2637, 3520, 4186]) {
      const o = c.createOscillator()
      o.frequency.value = f
      const trem = c.createGain()
      const lfo = c.createOscillator()
      lfo.frequency.value = 0.7 + f / 4000
      lfo.connect(trem.gain)
      trem.connect(air)
      voice(lfo, trem.gain, secs)
      voice(o, trem, secs)
    }
  },
  // Hyper build-up: three stacked saws gliding up two octaves (Shepard-like) plus a rising noise roar.
  surge(secs: number) {
    if (!enabled) return
    const c = ac(), t = c.currentTime
    const lp = c.createBiquadFilter()
    lp.type = 'lowpass'
    lp.frequency.setValueAtTime(400, t)
    lp.frequency.exponentialRampToValueAtTime(5200, t + secs)
    lp.connect(env(c, 0.11, secs * 0.85, secs, 0.05))
    ;[80, 160, 320].forEach((f, i) => {
      const o = c.createOscillator()
      o.type = 'sawtooth'
      o.frequency.setValueAtTime(f, t)
      o.frequency.exponentialRampToValueAtTime(f * 4, t + secs)
      const g = c.createGain() // bottom voice fades in, top voice fades out: the climb never seems to end
      g.gain.setValueAtTime(i === 0 ? 0.0001 : 0.5, t)
      g.gain.exponentialRampToValueAtTime(i === 2 ? 0.0001 : 0.5, t + secs)
      g.connect(lp)
      voice(o, g, secs)
    })
    const n = noise(c, secs)
    const bp = c.createBiquadFilter()
    bp.type = 'bandpass'
    bp.Q.value = 0.6
    bp.frequency.setValueAtTime(250, t)
    bp.frequency.exponentialRampToValueAtTime(2800, t + secs)
    bp.connect(env(c, 0.2, secs * 0.9, secs, 0.04))
    voice(n, bp, secs)
  },
  // Snap-brake: a sub thump falling 110 -> 28 Hz, then silence.
  impact() {
    if (!enabled) return
    const c = ac(), t = c.currentTime
    const o = c.createOscillator()
    o.frequency.setValueAtTime(110, t)
    o.frequency.exponentialRampToValueAtTime(28, t + 0.55)
    voice(o, env(c, 0.55, 0.008, 0.9, 0.85), 0.9)
    const n = noise(c, 0.08)
    const hp = c.createBiquadFilter()
    hp.type = 'highpass'
    hp.frequency.value = 1800
    hp.connect(env(c, 0.12, 0.004, 0.08, 0.07))
    voice(n, hp, 0.08)
  },
  // Exit: a crystalline chord swelling to its peak on the white flash.
  chord(secs: number) {
    if (!enabled) return
    const c = ac()
    const out = env(c, 0.07, secs, secs + 1.2, 1.2)
    for (const f of [261.63, 392, 523.25, 659.25, 783.99, 1046.5]) {
      const o = c.createOscillator()
      o.type = f > 600 ? 'sine' : 'triangle'
      o.frequency.value = f
      o.detune.value = (Math.random() - 0.5) * 8
      voice(o, out, secs + 1.2)
    }
  },
  stopAll() {
    for (const s of live) { try { s.stop() } catch { /* already stopped */ } }
    live.clear()
  },
}
