// The one sound the voyage makes: crossing deep space between eras. A gravity drone, a wide open chord in an endless
// hall, a rise that never seems to arrive, and starlight brushing past. All synthesised, driven by the warp frame by
// frame; the ship itself is silent. Nothing is created until the visitor turns sound on.

type Graph = ReturnType<typeof build>

let ctx: AudioContext | null = null
let graph: Graph | null = null
let enabled = false
let lastFrame = 0, silent = true, climb = 0, nextPass = 0

const noise = (c: BaseAudioContext, secs: number, sample: (w: number, t: number, ch: number) => number) => {
  const n = Math.floor(c.sampleRate * secs), b = c.createBuffer(2, n, c.sampleRate)
  for (let ch = 0; ch < 2; ch++) { const d = b.getChannelData(ch); for (let i = 0; i < n; i++) d[i] = sample(Math.random() * 2 - 1, i / n, ch) }
  return b
}
// Space itself: no walls, only a slow bloom and a six-second tail that darkens as it dies.
function vastness(c: BaseAudioContext) {
  const lp = [0, 0]
  return noise(c, 6, (w, t, ch) => { lp[ch] += (0.42 - 0.36 * t) * (w - lp[ch]); return lp[ch] * Math.min(1, t * 40) * Math.exp(-6 * t) })
}
// Pink-ish noise, tail blended into head so the loop has no seam.
function dust(c: BaseAudioContext) {
  const lp = [0, 0], b = noise(c, 6, (w, _, ch) => { lp[ch] = 0.96 * lp[ch] + 0.2 * w; return lp[ch] + 0.15 * w }), fade = Math.floor(c.sampleRate * 0.2)
  for (let ch = 0; ch < 2; ch++) { const d = b.getChannelData(ch); for (let i = 0; i < fade; i++) { const k = i / fade, j = d.length - fade + i; d[j] = d[j] * Math.sqrt(1 - k) + d[i] * Math.sqrt(k) } }
  return { b, start: 0.2 }
}

const RISERS = 7, LOW = 55 // octave-spaced voices of the endless rise

function build(c: BaseAudioContext) {
  const gain = (v = 0) => { const g = c.createGain(); g.gain.value = v; return g }
  const filter = (type: BiquadFilterType, f: number, q = 0.7) => { const b = c.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; return b }
  const pan = (x: number) => { const p = c.createStereoPanner(); p.pan.value = x; return p }
  const chain = (first: AudioNode, ...rest: (AudioNode | AudioParam)[]) => { let from = first; for (const n of rest) if (n instanceof AudioParam) from.connect(n); else from = from.connect(n) }
  const osc = (type: OscillatorType, f: number, cents = 0) => { const o = c.createOscillator(); o.type = type; o.frequency.value = f; o.detune.value = cents; o.start(); return o }

  // skip fades `out`; mute is the last node of all
  const out = gain(1), limiter = c.createDynamicsCompressor(), mute = gain(), hall = c.createConvolver()
  limiter.threshold.value = -10; limiter.ratio.value = 10; limiter.attack.value = 0.01; limiter.release.value = 0.3
  hall.buffer = vastness(c)
  chain(out, gain(0.55), limiter, gain(0.7), mute, c.destination); chain(hall, gain(1.1), out)

  // gravity: felt more than heard, breathing slowly
  const drone = gain(), lung = gain(0.75)
  for (const [f, v] of [[36.7, 0.5], [73.4, 0.3], [73.9, 0.2], [110, 0.12]]) chain(osc('sine', f), gain(v), lung)
  chain(osc('sine', 0.21), gain(0.25), lung.gain); chain(lung, drone, out)

  // the chord: stacked fifths and a ninth (D A D A E), each note three drifting voices across the whole width
  const pad = gain(), veil = filter('lowpass', 300, 0.5)
  for (const [f, v] of [[73.4, 0.2], [110, 0.17], [146.8, 0.14], [220, 0.11], [329.6, 0.08]])
    for (const [cents, x] of [[-9, -0.8], [2, 0], [8, 0.8]]) chain(osc('sawtooth', f, cents), gain(v), pan(x), veil)
  chain(osc('sine', 0.13), gain(90), veil.frequency)
  chain(veil, pad); chain(pad, gain(0.45), out); chain(pad, hall)

  // the endless rise: each voice climbs and fades out at the top as another fades in below
  const rise = gain()
  const risers = Array.from({ length: RISERS }, (_, i) => { const o = osc('sine', LOW * 2 ** i), g = gain(); chain(o, g, pan(i % 2 ? 0.45 : -0.45), rise); return { f: o.frequency, g: g.gain } })
  chain(rise, gain(0.5), out); chain(rise, hall)

  // the slipstream: soft wind circling the listener
  const { b, start } = dust(c), stream = c.createBufferSource(), wind = gain(), flow = filter('bandpass', 260, 0.9), orbit = pan(0)
  stream.buffer = b; stream.loop = true; stream.loopStart = start; stream.start()
  chain(stream, flow, orbit, wind, out); chain(wind, gain(0.5), hall)
  chain(osc('sine', 0.37), gain(0.7), orbit.pan)

  // starlight: glassy high notes, each twinkling at its own pace
  const glass = gain()
  for (const [f, v, rate, x] of [[1174.7, 0.3, 0.9, -0.6], [1760, 0.22, 1.3, 0.5], [2637, 0.13, 1.9, -0.2], [3520, 0.07, 2.3, 0.7]]) {
    const twinkle = gain(v / 2)
    chain(osc('sine', rate), gain(v / 2), twinkle.gain); chain(osc('sine', f), twinkle, pan(x), glass)
  }
  chain(glass, hall)

  return { c, out, mute, hall, dust: b, drone, pad, veil, rise, risers, wind, flow, glass, gain, filter, pan, chain }
}

const to = (p: AudioParam, v: number, tau: number) => p.setTargetAtTime(v, graph!.c.currentTime, tau)

// Something vast and bright slides by: a breath of noise that falls in pitch as it passes to one side.
function pass(speed: number) {
  const g = graph!, t = g.c.currentTime + 0.01, secs = 1.3 - 0.75 * speed, side = Math.random() < 0.5 ? -1 : 1
  const s = g.c.createBufferSource(), f = g.filter('bandpass', 900, 1.6), e = g.gain(), p = g.pan(0), top = 900 + Math.random() * 1500
  s.buffer = g.dust
  f.frequency.setValueAtTime(top, t); f.frequency.exponentialRampToValueAtTime(top * 0.35, t + secs)
  p.pan.setValueAtTime(side * 0.1, t); p.pan.linearRampToValueAtTime(side, t + secs)
  e.gain.setValueAtTime(0, t); e.gain.linearRampToValueAtTime(0.5 + 0.5 * speed, t + secs * 0.4); e.gain.linearRampToValueAtTime(0, t + secs)
  g.chain(s, f, e, p, g.out); g.chain(p, g.gain(0.6), g.hall)
  s.start(t, Math.random() * 4, secs)
}

export const travelAudio = {
  setEnabled(on: boolean) {
    if (on === enabled) return
    enabled = on
    if (on) {
      ctx ??= new AudioContext()
      graph ??= build(ctx)
      if (import.meta.env.DEV) Object.assign(window, { __ta: graph })
      void ctx.resume()
    }
    if (!ctx || !graph) return
    const m = graph.mute.gain, t = ctx.currentTime
    m.cancelScheduledValues(t); m.setValueAtTime(m.value, t); m.linearRampToValueAtTime(on ? 1 : 0, t + 0.04)
    if (!on) setTimeout(() => { if (!enabled) void ctx?.suspend() }, 120)
  },

  // Every drawn frame of the lab. depth: how far into the voyage's space we are 0..1; speed: warp speed; exit: the
  // white portal ahead 0..1.
  frame(depth: number, speed: number, exit: number) {
    if (!enabled || !graph || (depth <= 0 && silent)) return
    const now = performance.now(), dt = Math.min(0.1, (now - lastFrame) / 1000), g = graph
    if (dt < 0.03) return // 30 updates a second, smoothed by the audio thread
    lastFrame = now
    if (depth <= 0) { this.fade(0.5); return }
    if (silent) { silent = false; climb = 0; nextPass = now + 500; g.out.gain.cancelScheduledValues(0); to(g.out.gain, 1, 0.02) }
    const arrive = exit * exit
    to(g.drone.gain, depth * (0.5 + 0.12 * speed), 0.3)
    to(g.pad.gain, depth * (0.42 + 0.2 * speed + 0.35 * arrive), 0.3)
    to(g.veil.frequency, 320 + 900 * speed + 2600 * arrive, 0.15)
    to(g.rise.gain, depth * (0.1 + 0.32 * speed), 0.25)
    to(g.wind.gain, depth * (0.5 + 1.3 * speed), 0.25)
    to(g.flow.frequency, 260 * 7 ** speed, 0.15)
    to(g.glass.gain, depth * (0.16 + 0.2 * speed + 0.4 * arrive), 0.35)
    const before = climb
    climb = (climb + dt * (0.1 + 0.9 * speed)) % 1 // octaves
    g.risers.forEach((r, i) => {
      const f = LOW * 2 ** (i + climb), v = Math.sin((Math.PI * (i + climb)) / RISERS) ** 2 * 0.3 // silent at both ends
      if (climb < before) { // every voice steps down to where its neighbour just was, so nothing is heard to move
        const t = g.c.currentTime
        r.f.cancelScheduledValues(0); r.f.setValueAtTime(f, t); r.g.cancelScheduledValues(0); r.g.setValueAtTime(v, t)
      } else { to(r.f, f, 0.03); to(r.g, v, 0.03) }
    })
    if (now > nextPass) { pass(speed); nextPass = now + (750 - 560 * speed) * (0.6 + 0.8 * Math.random()) }
  },

  fade(tau: number) {
    if (!graph || silent) return
    silent = true
    for (const l of [graph.drone, graph.pad, graph.rise, graph.wind, graph.glass]) to(l.gain, 0, tau)
  },
  // Skip or reset: gone at once, tail and all.
  cut() {
    if (!graph) return
    this.fade(0.03)
    to(graph.out.gain, 0, 0.03)
  },
}

// The lab stops drawing when the era takes over; the voyage then dissolves into its own echo under the white.
setInterval(() => { if (!silent && performance.now() - lastFrame > 250) travelAudio.fade(0.45) }, 120)
