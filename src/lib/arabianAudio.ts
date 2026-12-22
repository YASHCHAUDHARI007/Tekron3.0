// The Arabian Nights soundscape, all synthesised: an original piece in maqam Hijaz on D, desert wind and the
// story's one-shots. Nothing creates an AudioContext or makes a sound until setEnabled(true).

const BPM = 74
const STEP = 60 / BPM / 4 // a sixteenth
const HIJAZ = [0, 1, 4, 5, 7, 8, 10] // D Eb F# G A Bb C
const midi = (deg: number) => 62 + 12 * Math.floor(deg / 7) + HIJAZ[((deg % 7) + 7) % 7]
const hz = (m: number) => 440 * 2 ** ((m - 69) / 12)

// Sixteen bars, call and response. A token is step:degree, with ~ for tremolo and g for a grace note.
type Voice = 'oud' | 'qanun'
const FORM: [Voice, string, number][] = [ // voice, phrase, bass degree
  ['oud', '0:0 3:1 4:2 6:1 8:0 12:-1 14:0', -7],
  ['qanun', '0:4 3:3 4:2 6:3 8:4~', -7],
  ['oud', '0:2 2:3 3:4 6:5 8:4 10:3 12:2 14:1', -4],
  ['qanun', '0:2g 3:1 4:0~', -7],
  ['oud', '0:0 3:1 4:2 6:3 8:4 11:4 12:3 14:4', -7],
  ['qanun', '0:5g 2:4 3:3 4:4~ 10:3 12:2 14:3', -4],
  ['oud', '0:4 3:3 4:2 6:1 8:2 11:3 12:2 14:1', -6],
  ['qanun', '0:2 2:1 4:0~ 12:-3 14:-1', -7],
  ['qanun', '0:7~ 6:6 8:7 10:8 12:9~', -7],
  ['oud', '0:7 3:6 4:5 6:4 8:5 11:4 12:3', -4],
  ['qanun', '0:9g 3:8 4:7 6:8 8:9 10:10 12:9 14:8', -8],
  ['oud', '0:7 4:6 6:5 8:4~', -3],
  ['oud', '0:0 3:1 4:2 6:1 8:0 12:2 14:3', -7],
  ['qanun', '0:4 2:5 3:4 4:3 6:2 8:4~', -4],
  ['oud', '0:3 2:2 4:1 6:2 8:3 10:2 12:1 14:-1', -6],
  ['qanun', '0:0~ 8:0g', -7],
]
// ney lines by bar: [step, degree, length in steps]
const NEY: Record<number, [number, number, number][]> = {
  8: [[0, 7, 12], [12, 8, 4]], 9: [[0, 7, 14]], 10: [[0, 9, 8], [8, 10, 4], [12, 9, 4]], 11: [[0, 8, 6], [6, 7, 10]], 15: [[0, 4, 8], [8, 0, 8]],
}

type Bus = { master: GainNode; rev: ConvolverNode; comp: DynamicsCompressorNode }
type Score = { music: GainNode; gust: GainNode; loops: AudioScheduledSourceNode[]; timer: number }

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
function tek(t: number, v: number, to: AudioNode) {
  sweep(t, 0.09, 3400, 2600, v, to, 'bandpass', 1.6)
  tone('triangle', 440, t, 0.05, v * 0.35, 0.002, to, 330)
}

function ney(m: number, t: number, secs: number, to: AudioNode) {
  const c = context(), f = hz(m), g = c.createGain()
  g.gain.setValueAtTime(0, t)
  g.gain.linearRampToValueAtTime(0.085, t + Math.min(0.35, secs * 0.4))
  g.gain.setValueAtTime(0.085, t + secs * 0.75)
  g.gain.linearRampToValueAtTime(0, t + secs + 0.15)
  g.connect(to)
  const lfo = c.createOscillator(), depth = c.createGain()
  lfo.frequency.value = 5.2
  depth.gain.setValueAtTime(0, t)
  depth.gain.linearRampToValueAtTime(f * 0.011, t + Math.min(1, secs)) // vibrato blooms late
  lfo.connect(depth)
  const nodes: AudioScheduledSourceNode[] = [lfo]
  for (const [type, mult, level] of [['sine', 1, 0.8], ['triangle', 2, 0.12]] as const) {
    const o = c.createOscillator(), a = c.createGain()
    o.type = type
    o.frequency.setValueAtTime(f * mult * 0.97, t)
    o.frequency.exponentialRampToValueAtTime(f * mult, t + 0.12) // scoop into the note
    depth.connect(o.frequency)
    a.gain.value = level
    o.connect(a).connect(g)
    nodes.push(o)
  }
  const breath = noise(), bp = filter('bandpass', f * 2, 6), bg = c.createGain()
  bg.gain.value = 0.55
  breath.connect(bp).connect(bg).connect(g)
  nodes.push(breath)
  for (const n of nodes) { n.start(t); n.stop(t + secs + 0.2) }
}

// Small seeded variation, so each pass differs a little but never randomly wanders.
function seeded(a: number) {
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function scheduleBar(bar: number, pass: number, t: number, parts: { oud: AudioNode; qanun: AudioNode; drum: AudioNode; ney: AudioNode }) {
  const rand = seeded(pass * 16 + bar + 1)
  const [voice, phrase, bass] = FORM[bar]
  const at = (step: number) => t + step * STEP + (step % 2 ? 0.012 : 0) // a touch of swing
  const tokens = phrase.split(' ')
  tokens.forEach((token, i) => {
    const [step, rest] = token.split(':')
    const s = Number(step), deg = parseInt(rest, 10), m = midi(deg)
    const next = i + 1 < tokens.length ? Number(tokens[i + 1].split(':')[0]) : 16
    const level = (s % 4 ? 0.75 : 1) * (0.9 + rand() * 0.2)
    if (pass && s % 4 === 2 && rand() < 0.15) return // later passes breathe
    if (rest.endsWith('g') || (pass && s === 0 && rand() < 0.3)) pluck(voice, midi(deg + 1), at(s) - 0.07, level * 0.4, parts[voice])
    if (rest.endsWith('~')) {
      const gap = STEP / 2, count = Math.min(16, Math.floor(((next - s) * STEP) / gap))
      for (let k = 0; k < count; k++) pluck(voice, m, at(s) + k * gap, level * (k ? 0.34 + 0.2 * Math.sin((k / count) * Math.PI) : 0.8), parts[voice])
    } else pluck(voice, m, at(s), level, parts[voice])
    if (voice === 'qanun' && pass % 2 && s === 0) pluck(voice, m + 12, at(s) + 0.02, 0.25, parts.qanun)
  })
  pluck('oud', midi(bass), t, 0.7, parts.oud)
  if (bar === 15) pluck('oud', midi(-14), at(8), 0.8, parts.oud)

  // maqsum: dum tek . tek dum . tek .  (in eighths); the drum sits out the very first two bars
  if (pass || bar > 1) {
    dum(at(0), 0.5, parts.drum)
    dum(at(8), 0.42, parts.drum)
    for (const s of [2, 6, 12]) tek(at(s), 0.2, parts.drum)
    for (const s of [4, 10, 14, 15]) if (rand() < (bar % 4 === 3 ? 0.75 : 0.28)) tek(at(s), 0.07, parts.drum)
  }
  // the ney answers from the middle section, and on every third pass also opens the tune
  const lines = NEY[bar] ?? (pass % 3 === 2 && bar < 4 ? NEY[8 + bar] : undefined)
  lines?.forEach(([s, deg, len]) => ney(midi(deg), at(s), len * STEP, parts.ney))
}

function startScore() {
  if (score || !enabled || !wanted) return
  const c = context(), t = c.currentTime
  const music = out(1, 0, getBus().master)
  music.gain.setValueAtTime(0, t)
  music.gain.linearRampToValueAtTime(1, t + 2)
  const parts = { oud: out(0.3, 0.22, music), qanun: out(0.17, 0.45, music), drum: out(0.3, 0.14, music), ney: out(0.7, 0.6, music) }
  const loops: AudioScheduledSourceNode[] = []
  const loop = (s: AudioScheduledSourceNode) => { s.start(); loops.push(s) }

  // drone on D and A, its filter slowly breathing
  const drone = out(0.035, 0.4, music), lp = filter('lowpass', 420, 0.7)
  lp.connect(drone)
  for (const f of [73.42, 110]) for (const cents of [-6, 7]) {
    const o = c.createOscillator()
    o.type = 'sawtooth'
    o.frequency.value = f
    o.detune.value = cents
    o.connect(lp)
    loop(o)
  }
  const lfo = (rate: number, amount: number, target: AudioParam) => {
    const o = c.createOscillator(), g = c.createGain()
    o.frequency.value = rate
    g.gain.value = amount
    o.connect(g).connect(target)
    loop(o)
  }
  lfo(0.06, 140, lp.frequency)

  // desert wind, always; and the rush past the carpet, driven by flightWind
  const wind = noise(), bp = filter('bandpass', 420, 0.7)
  wind.connect(bp).connect(out(0.07, 0.2, music))
  lfo(0.09, 190, bp.frequency)
  loop(wind)
  const rush = noise(), rushBp = filter('bandpass', 900, 0.5), gust = out(0, 0, music)
  rush.connect(rushBp).connect(gust)
  loop(rush)
  gustLevel = -1

  let next = t + 0.3, bar = 0, pass = 0
  const tick = () => {
    if (next < c.currentTime) next = c.currentTime + 0.05 // the tab was throttled: carry on, do not replay
    while (next < c.currentTime + 0.2) {
      scheduleBar(bar, pass, next, parts)
      next += STEP * 16
      if (++bar === FORM.length) { bar = 0; pass++ }
    }
  }
  tick()
  score = { music, gust, loops, timer: window.setInterval(tick, 60) }
}

// Fade the master out, then stop the loops and drop every node. The next sound gets a fresh bus.
function teardown(fade: number) {
  const b = bus, s = score
  bus = null
  score = null
  if (s) clearInterval(s.timer)
  if (!b || !ctx) return
  const t = ctx.currentTime
  b.master.gain.cancelScheduledValues(t)
  b.master.gain.setValueAtTime(b.master.gain.value, t)
  b.master.gain.linearRampToValueAtTime(0, t + fade)
  s?.loops.forEach((n) => n.stop(t + fade))
  setTimeout(() => {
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
