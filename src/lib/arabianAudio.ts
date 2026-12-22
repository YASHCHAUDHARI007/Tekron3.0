// The Arabian Nights soundscape: the theme on a loop, under synthesised desert wind and the story's one-shots.
// Nothing creates an AudioContext, downloads the theme or makes a sound until setEnabled(true).

const THEME = '/audio/arabian-theme.mp3' // assets/audio/arabian_theme.mp3 from 0:50 to its last note
const THEME_LEVEL = 0.4 // it is mastered loud: this leaves room for the effects

const HIJAZ = [0, 1, 4, 5, 7, 8, 10] // D Eb F# G A Bb C
const midi = (deg: number) => 62 + 12 * Math.floor(deg / 7) + HIJAZ[((deg % 7) + 7) % 7]
const hz = (m: number) => 440 * 2 ** ((m - 69) / 12)

type Voice = 'oud' | 'qanun'
type Bus = { master: GainNode; rev: ConvolverNode; comp: DynamicsCompressorNode }
type Score = { music: GainNode; gust: GainNode; loops: AudioScheduledSourceNode[]; theme: HTMLAudioElement }

let ctx: AudioContext | null = null
let bus: Bus | null = null
let score: Score | null = null
let enabled = false
let wanted = false // start() was called and stop() was not
let gustLevel = -1
let lastRub = 0
let lastBrush = 0
let noiseBuf: AudioBuffer | null = null
const plucks = new Map<string, AudioBuffer>()

function context() {
  ctx ??= new AudioContext()
  if (ctx.state === 'suspended') void ctx.resume()
  return ctx
}

function impulse(c: AudioContext) {
  const secs = 2.6, b = c.createBuffer(2, Math.floor(c.sampleRate * secs), c.sampleRate)
  for (let ch = 0; ch < 2; ch++) {
    const d = b.getChannelData(ch)
    let lp = 0
    for (let i = 0; i < d.length; i++) {
      lp += 0.45 * (Math.random() * 2 - 1 - lp) // darker tail than white noise
      d[i] = lp * (1 - i / d.length) ** 3
    }
  }
  return b
}

// One master gain into a compressor; the reverb returns into the master, so one fade silences everything.
function getBus(): Bus {
  if (bus) return bus
  const c = context()
  const master = c.createGain(), rev = c.createConvolver(), comp = c.createDynamicsCompressor(), wet = c.createGain()
  master.gain.value = 0.75
  comp.threshold.value = -18
  comp.ratio.value = 3
  rev.buffer = impulse(c)
  wet.gain.value = 0.5
  rev.connect(wet).connect(master)
  master.connect(comp).connect(c.destination)
  return (bus = { master, rev, comp })
}

// A gain node wired to `to` (dry) with `send` of it going to the reverb.
function out(level: number, send = 0.25, to: AudioNode = getBus().master) {
  const c = context(), g = c.createGain()
  g.gain.value = level
  g.connect(to)
  if (send) {
    const s = c.createGain()
    s.gain.value = send
    g.connect(s).connect(getBus().rev)
  }
  return g
}

function noise() {
  const c = context()
  if (!noiseBuf) {
    noiseBuf = c.createBuffer(1, c.sampleRate * 2, c.sampleRate)
    const d = noiseBuf.getChannelData(0)
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1
  }
  const s = c.createBufferSource()
  s.buffer = noiseBuf
  s.loop = true
  return s
}

function filter(type: BiquadFilterType, f: number, q = 0.8) {
  const b = context().createBiquadFilter()
  b.type = type
  b.frequency.value = f
  b.Q.value = q
  return b
}

// Attack then exponential decay, from silence.
function ping(g: AudioParam, t: number, peak: number, attack: number, secs: number) {
  g.setValueAtTime(0.0001, t)
  g.exponentialRampToValueAtTime(peak, t + attack)
  g.exponentialRampToValueAtTime(0.0001, t + secs)
}

// Karplus-Strong, rendered once per note and reused. The oud is a dark, short pluck; the qanun is bright and rings.
function pluckBuffer(kind: Voice, m: number) {
  const key = `${kind}${m}`
  let b = plucks.get(key)
  if (b) return b
  const c = context(), sr = c.sampleRate, f = hz(m)
  const n = Math.max(2, Math.round(sr / f - 0.5))
  const secs = kind === 'oud' ? 1.8 : 2.2
  const len = Math.floor(sr * secs)
  b = c.createBuffer(1, len, sr)
  const d = b.getChannelData(0)
  const soft = kind === 'oud' ? 0.35 : 0.85
  const raw = new Float32Array(n)
  let lp = 0
  for (let i = 0; i < n; i++) { lp += soft * (Math.random() * 2 - 1 - lp); raw[i] = lp }
  const pick = Math.floor(n * (kind === 'oud' ? 0.21 : 0.11)) // comb of the plucking position
  for (let i = 0; i < n; i++) d[i] = raw[i] - raw[(i + pick) % n] * 0.7
  const decay = Math.exp(-6.9 / (f * (kind === 'oud' ? 1.5 : 2.6)))
  for (let i = n; i < len; i++) d[i] = decay * 0.5 * (d[i - n] + (i > n ? d[i - n - 1] : d[0]))
  let peak = 0
  for (let i = 0; i < len; i++) peak = Math.max(peak, Math.abs(d[i]))
  for (let i = 0; i < len; i++) d[i] *= (0.9 / peak) * Math.min(1, (len - i) / (sr * 0.1))
  plucks.set(key, b)
  return b
}

function pluck(kind: Voice, m: number, t: number, level: number, to: AudioNode) {
  const s = context().createBufferSource(), g = context().createGain()
  s.buffer = pluckBuffer(kind, m)
  s.playbackRate.value = hz(m) / (context().sampleRate / (Math.max(2, Math.round(context().sampleRate / hz(m) - 0.5)) + 0.5))
  g.gain.value = level
  s.connect(g).connect(to)
  s.start(t)
}

function tone(type: OscillatorType, f: number, t: number, secs: number, peak: number, attack: number, to: AudioNode, slideTo?: number) {
  const o = context().createOscillator(), g = context().createGain()
  o.type = type
  o.frequency.setValueAtTime(f, t)
  if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + secs)
  ping(g.gain, t, peak, attack, secs)
  o.connect(g).connect(to)
  o.start(t)
  o.stop(t + secs + 0.05)
}

// Filtered noise swept from one frequency to another.
function sweep(t: number, secs: number, from: number, to: number, peak: number, out_: AudioNode, type: BiquadFilterType = 'bandpass', q = 0.9) {
  const s = noise(), f = filter(type, from, q), g = context().createGain()
  f.frequency.setValueAtTime(from, t)
  f.frequency.exponentialRampToValueAtTime(to, t + secs)
  ping(g.gain, t, peak, secs * 0.45, secs)
  s.connect(f).connect(g).connect(out_)
  s.start(t, Math.random())
  s.stop(t + secs + 0.05)
}

function dum(t: number, v: number, to: AudioNode) {
  tone('sine', 125, t, 0.42, v, 0.004, to, 52)
  sweep(t, 0.07, 500, 180, v * 0.35, to, 'lowpass')
}

function startScore() {
  if (score || !enabled || !wanted) return
  const c = context(), t = c.currentTime
  const music = out(1, 0, getBus().master)
  music.gain.setValueAtTime(0, t)
  music.gain.linearRampToValueAtTime(1, t + 2)
  const theme = new Audio(THEME) // streamed, not decoded whole
  theme.loop = true
  c.createMediaElementSource(theme).connect(out(THEME_LEVEL, 0, music))
  theme.play().catch(() => { /* cut off by a mute, or offline: the wind carries on */ })
  const loops: AudioScheduledSourceNode[] = []
  const loop = (s: AudioScheduledSourceNode) => { s.start(); loops.push(s) }

  const lfo = (rate: number, amount: number, target: AudioParam) => {
    const o = c.createOscillator(), g = c.createGain()
    o.frequency.value = rate
    g.gain.value = amount
    o.connect(g).connect(target)
    loop(o)
  }

  // desert wind, always; and the rush past the carpet, driven by flightWind
  const wind = noise(), bp = filter('bandpass', 420, 0.7)
  wind.connect(bp).connect(out(0.07, 0.2, music))
  lfo(0.09, 190, bp.frequency)
  loop(wind)
  const rush = noise(), rushBp = filter('bandpass', 900, 0.5), gust = out(0, 0, music)
  rush.connect(rushBp).connect(gust)
  loop(rush)
  gustLevel = -1

  score = { music, gust, loops, theme }
}

// Fade the master out, then stop the loops and drop every node. The next sound gets a fresh bus.
function teardown(fade: number) {
  const b = bus, s = score
  bus = null
  score = null
  if (!b || !ctx) return
  const t = ctx.currentTime
  b.master.gain.cancelScheduledValues(t)
  b.master.gain.setValueAtTime(b.master.gain.value, t)
  b.master.gain.linearRampToValueAtTime(0, t + fade)
  s?.loops.forEach((n) => n.stop(t + fade))
  setTimeout(() => {
    s?.theme.pause()
    b.comp.disconnect()
    b.master.disconnect()
    if (!bus) void ctx?.suspend()
  }, fade * 1000 + 100)
}

export const arabianAudio = {
  start() { wanted = true; startScore() },
  stop() { wanted = false; teardown(1.2) },
  setEnabled(on: boolean) {
    if (on === enabled) return
    enabled = on
    if (on) startScore()
    else teardown(0.25)
  },
  // 0..1, safe to call every frame
  flightWind(level: number) {
    if (!score || !ctx) return
    const v = Math.min(1, Math.max(0, level))
    if (Math.abs(v - gustLevel) < 0.02) return
    gustLevel = v
    score.gust.gain.setTargetAtTime(v * v * 0.22, ctx.currentTime, 0.15)
  },
  portal() {
    if (!enabled) return
    const t = context().currentTime, o = out(0.8, 0.6)
    sweep(t, 2.4, 200, 4200, 0.22, o)
    ;[62, 69, 74, 78, 81].forEach((m, i) => tone('sine', hz(m), t + i * 0.12, 2.6, 0.05, 0.9, o, hz(m) * 1.01))
  },
  landing(secs: number) {
    if (!enabled) return
    const t = context().currentTime, o = out(0.8, 0.3), d = Math.max(0.6, secs)
    sweep(t, d, 130, 480, 0.4, o, 'lowpass')
    tone('sine', 130, t, d, 0.16, d * 0.3, o, 45)
    dum(t + d, 0.6, o)
    sweep(t + d, 1.4, 900, 240, 0.25, o, 'lowpass') // sand settling
  },
  // engines light, lift the ship off the sand, then burn away into the sky
  takeoff(lift: number, burn: number) {
    if (!enabled) return
    const t = context().currentTime, o = out(0.9, 0.3)
    sweep(t, lift + 0.6, 90, 700, 0.42, o, 'lowpass')
    tone('sine', 42, t, lift + burn, 0.22, lift, o, 150)
    sweep(t + 0.25, 1.8, 2600, 420, 0.2, o) // sand blown clear
    sweep(t + lift, burn, 260, 3800, 0.45, o)
  },
  sandBrush() {
    if (!enabled) return
    const t = context().currentTime
    if (t - lastBrush < 0.12) return
    lastBrush = t
    sweep(t, 0.28, 5200, 2400, 0.07, out(1, 0.1))
  },
  // climbs the maqam as the lamp warms
  rubChime(progress: number) {
    if (!enabled) return
    const t = context().currentTime
    if (t - lastRub < 0.16) return
    lastRub = t
    const f = hz(midi(7 + Math.round(Math.min(1, Math.max(0, progress)) * 9)))
    const o = out(1, 0.7)
    tone('sine', f, t, 0.8, 0.06, 0.008, o)
    tone('sine', f * 2.76, t, 0.35, 0.018, 0.004, o) // bell partial
  },
  genieWhoosh() {
    if (!enabled) return
    const t = context().currentTime, o = out(0.8, 0.7)
    sweep(t, 2.2, 120, 2600, 0.35, o)
    tone('sine', 55, t, 2.2, 0.2, 0.8, o, 110)
    for (const m of [50, 57, 62, 66]) for (const cents of [0.996, 1.004]) tone('triangle', hz(m) * cents, t + 0.5, 2.8, 0.035, 1, o)
  },
  carpetWhoosh() {
    if (!enabled) return
    const t = context().currentTime, o = out(0.7, 0.45)
    sweep(t, 1.4, 300, 1900, 0.3, o)
    for (let i = 0; i < 9; i++) pluck('qanun', midi(i), t + 0.25 + i * 0.055, 0.14, o)
  },
  registerChime() {
    if (!enabled) return
    const t = context().currentTime, o = out(1, 0.6)
    ;[[74, 0], [81, 0.11], [86, 0.22]].forEach(([m, d]) => pluck('qanun', m, t + d, 0.2, o))
    tone('sine', hz(86), t + 0.22, 1.2, 0.04, 0.01, o)
  },
}
