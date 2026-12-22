import { AnimatePresence, motion } from 'framer-motion'
import { useEffect, useRef, useState, type MouseEvent } from 'react'
import { Link } from 'react-router-dom'
import { ARABIAN_EVENTS, type ArabianEvent } from '../../data/arabianEvents'
import { arabianAudio } from '../../lib/arabianAudio'
import { reducedMotion } from '../../lab/rig'
import { useAuth } from '../../services/AuthContext'
import { firstName } from '../../services/authService'
import AuthButton from '../../ui/AuthButton'
import SoundButton from '../../ui/SoundButton'
import { gates } from './Palaces'
import { actions, flight, useArabian } from './stage'
import '../../styles/arabian.css'

const rise = {
  initial: { opacity: 0, y: 14 },
  animate: { opacity: 1, y: 0 },
  exit: { opacity: 0, y: 10, transition: { duration: 0.18 } },
  transition: { duration: 0.34, ease: [0.22, 1, 0.36, 1] as const },
}

function Skip({ top = false }: { top?: boolean }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') actions.skip() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])
  return <button type="button" className="btn ar-skip" data-top={top || undefined} onClick={() => actions.skip()}>Skip</button>
}

function Rub() {
  const rub = useArabian((s) => s.rub)
  const pct = Math.round(Math.min(1, Math.max(0, rub)) * 100)
  return (
    <motion.div className="ar-low ar-rub" {...rise}>
      <div className="ar-ring" role="progressbar" aria-label="Lamp rubbed" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct}>
        <svg width="84" height="84" viewBox="0 0 84 84" aria-hidden>
          <defs>
            <linearGradient id="ar-gold" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0" stopColor="#fff0c4" /><stop offset="0.5" stopColor="#d8b16a" /><stop offset="1" stopColor="#8f6a30" />
            </linearGradient>
          </defs>
          <circle cx="42" cy="42" r="36" className="ar-ring-track" />
          <circle cx="42" cy="42" r="36" className="ar-ring-fill" pathLength={100} strokeDasharray="100" strokeDashoffset={100 - pct} transform="rotate(-90 42 42)" />
        </svg>
        <span>{pct}%</span>
      </div>
      <p className="ar-title">Rub the lamp</p>
      <p className="ar-hint">
        <span className="ar-fine">Drag back and forth across it, or hold <kbd className="ar-key">R</kbd></span>
        <span className="ar-coarse">Swipe back and forth across it</span>
      </p>
    </motion.div>
  )
}

function Dialogue() {
  const { user } = useAuth()
  const lines = [
    `Greetings, ${user ? firstName(user) : 'traveler'}! Welcome to 0850, the Arabian Nights era of Tekron 3.0.`,
    'Three event palaces wait across the dunes. Find a gate and you find a challenge.',
    'Take this flying carpet and explore. I will be close by if you need me.',
  ]
  const [line, setLine] = useState(0)
  const [typed, setTyped] = useState(0)
  const text = lines[line]
  const done = typed >= text.length || reducedMotion()
  const finished = useRef(false)
  const button = useRef<HTMLButtonElement>(null)

  function advance() {
    if (!done) setTyped(text.length)
    else if (line < lines.length - 1) { setLine(line + 1); setTyped(0) }
    else if (!finished.current) { finished.current = true; actions.dialogueDone() }
  }

  useEffect(() => {
    if (done) return
    const ch = text[typed - 1] ?? ''
    const t = setTimeout(() => setTyped(typed + 1), /[.?!]/.test(ch) ? 170 : ch === ',' ? 90 : 22)
    return () => clearTimeout(t)
  }, [done, typed, text])

  useEffect(() => { button.current?.focus({ preventScroll: true }) }, [])
  // Enter and Space work from anywhere; on a focused control the browser already turns them into a click.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.repeat || (e.key !== 'Enter' && e.key !== ' ') || (e.target as Element).closest?.('button, a, input, textarea, dialog')) return
      e.preventDefault()
      advance()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  return (
    <motion.div className="ar-low ar-talk" {...rise}>
      <div className="ar-panel ar-talk-box" role="group" aria-label="The Genie speaks" onClick={advance}>
        <p className="ar-plate">The Genie</p>
        {/* the longest line reserves the height, so the box never jumps while typing */}
        <p className="ar-line" aria-hidden>
          <span className="ar-ghost">{lines.reduce((a, b) => (b.length > a.length ? b : a))}</span>
          <span>{done ? text : text.slice(0, typed)}</span>
        </p>
        <p className="sr-only" aria-live="polite">{text}</p>
        <button ref={button} type="button" className="btn ar-next">{line < lines.length - 1 ? 'Continue' : 'Step onto the carpet'}</button>
      </div>
    </motion.div>
  )
}

const FOV = 150 // degrees of heading across the compass strip
const POINTS = Array.from({ length: 24 }, (_, i) => ({ deg: i * 15, label: i % 6 ? '' : 'NESW'[i / 6] }))
const wrap = (d: number) => ((((d + 180) % 360) + 360) % 360) - 180

// Reads the flight state in its own rAF and writes straight to the DOM: no React renders while flying.
function Compass() {
  const marks = useRef<(HTMLSpanElement | null)[]>([])
  const palaces = useRef<(HTMLSpanElement | null)[]>([])
  const dists = useRef<(HTMLElement | null)[]>([])
  useEffect(() => {
    let raf = 0
    const tick = () => {
      const heading = (-flight.yaw * 180) / Math.PI // yaw turns left, bearings run clockwise from -Z
      POINTS.forEach((p, i) => {
        const el = marks.current[i]
        if (!el) return
        const off = wrap(p.deg - heading)
        el.style.visibility = Math.abs(off) > FOV / 2 ? 'hidden' : 'visible'
        el.style.transform = `translateX(${((off / FOV) * 100).toFixed(2)}cqw)`
      })
      const taken: number[] = [] // where the marks placed so far sit
      ARABIAN_EVENTS.forEach((e, i) => {
        const el = palaces.current[i], d = dists.current[i]
        if (!el || !d) return
        const g = gates[e.id], dx = g.x - flight.x, dz = g.z - flight.z
        const off = wrap((Math.atan2(dx, -dz) * 180) / Math.PI - heading)
        const x = Math.max(-46, Math.min(46, (off / FOV) * 100)) // behind you: pinned to the nearer edge
        el.style.transform = `translateX(${x.toFixed(2)}cqw)`
        const m = `${Math.round(Math.hypot(dx, dz))} m`
        d.style.visibility = taken.some((tx) => Math.abs(tx - x) < 13) ? 'hidden' : 'visible' // two in line: one number
        taken.push(x)
        if (d.textContent !== m) d.textContent = m
      })
      raf = requestAnimationFrame(tick)
    }
    tick()
    return () => cancelAnimationFrame(raf)
  }, [])
  return (
    <div className="ar-compass" role="img" aria-label="Compass with bearings to the three palaces">
      <div className="ar-strip">
        {POINTS.map((p, i) => <span key={p.deg} ref={(el) => { marks.current[i] = el }} className="ar-point" data-major={p.label ? true : undefined}>{p.label}</span>)}
      </div>
      {ARABIAN_EVENTS.map((e, i) => (
        <span key={e.id} ref={(el) => { palaces.current[i] = el }} className="ar-mark" title={e.palace}>
          <i /><b ref={(el) => { dists.current[i] = el }} />
        </span>
      ))}
    </div>
  )
}

const LEGEND: [string[], string][] = [[['W', 'A', 'S', 'D'], 'Fly'], [['Space'], 'Up'], [['C'], 'Down'], [['Shift'], 'Boost'], [['Drag'], 'or click to look']]
const HOLD = [['KeyW', 'Fly'], ['Space', 'Up'], ['KeyC', 'Down']] as const

function Controls({ gate }: { gate: boolean }) {
  const [shown, setShown] = useState(true)
  useEffect(() => () => HOLD.forEach(([code]) => actions.key(code, false)), [])
  return (
    <>
      <div className="ar-legend ar-fine" data-gate={gate || undefined}>
        {shown && (
          <dl id="ar-legend" className="ar-panel">
            {LEGEND.map(([keys, what]) => (
              <div key={what}>
                <dt>{keys.map((k) => <kbd key={k} className="ar-key">{k}</kbd>)}</dt>
                <dd>{what}</dd>
              </div>
            ))}
          </dl>
        )}
        {/* mouse clicks leave focus alone, so Space keeps climbing instead of pressing this again */}
        <button type="button" className="btn ar-toggle" aria-expanded={shown} aria-controls="ar-legend" onMouseDown={(e) => e.preventDefault()} onClick={() => setShown(!shown)}>
          {shown ? 'Hide controls' : 'Controls'}
        </button>
      </div>
      <div className="ar-hold ar-coarse" onContextMenu={(e) => e.preventDefault()}>
        {HOLD.map(([code, label]) => (
          <button
            key={code} type="button" className="btn"
            onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); actions.key(code, true) }}
            onLostPointerCapture={() => actions.key(code, false)}
            onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') actions.key(code, true) }}
            onKeyUp={() => actions.key(code, false)}
          >{label}</button>
        ))}
      </div>
    </>
  )
}

function Gate({ e }: { e: ArabianEvent }) {
  const done = useArabian((s) => s.registered.includes(e.id))
  return (
    <motion.section className="ar-panel ar-gate" aria-label={`${e.palace}: ${e.event}`} {...rise}>
      <div className="ar-gate-head">
        <p className="ar-palace">{e.palace}</p>
        <p className="ar-badge">0850 // Arabian Nights</p>
      </div>
      <h2 className="ar-event">{e.event}</h2>
      <p className="ar-kind">{e.kind}</p>
      <p className="ar-summary">{e.summary}</p>
      <button
        type="button" className="btn btn-solid ar-register" disabled={done} onMouseDown={(ev) => ev.preventDefault()}
        onClick={() => useArabian.setState((s) => (s.registered.includes(e.id) ? s : { registered: [...s.registered, e.id] }))}
      >
        {done ? 'Registered ✓' : <>Register <kbd className="ar-key ar-fine" aria-hidden>E</kbd></>}
      </button>
    </motion.section>
  )
}

// Beside the parked starship: the same way home as the button at the top left.
function Departure() {
  return (
    <motion.section className="ar-panel ar-gate" aria-label="Starship" {...rise}>
      <p className="ar-badge ar-standby">Tekron Starfighter // Engines on standby</p>
      <button type="button" className="btn btn-solid ar-register" onMouseDown={(ev) => ev.preventDefault()} onClick={() => actions.depart()}>
        Return to Time Lab <kbd className="ar-key ar-fine" aria-hidden>E</kbd>
      </button>
    </motion.section>
  )
}

// Lower centre of the flight: the gate banner, with the one-time confirmation above it.
function GateStack() {
  const gate = useArabian((s) => s.gate)
  const aboard = useArabian((s) => s.aboard && !s.leaving)
  const count = useArabian((s) => s.registered.length)
  const seen = useRef(count)
  const [toast, setToast] = useState(false)
  useEffect(() => {
    const added = count > seen.current
    seen.current = count
    if (!added) return
    arabianAudio.registerChime() // covers both the button and the E key
    setToast(true)
  }, [count])
  useEffect(() => {
    if (!toast) return
    const t = setTimeout(() => setToast(false), 4200)
    return () => clearTimeout(t)
  }, [toast])
  const e = ARABIAN_EVENTS.find((x) => x.id === gate)
  return (
    <div className="ar-low ar-gate-stack">
      <div role="status">
        <AnimatePresence>{toast && <motion.p className="ar-toast" {...rise}>Event slot marked. Full registration opens soon.</motion.p>}</AnimatePresence>
      </div>
      <AnimatePresence mode="wait">{e ? <Gate key={e.id} e={e} /> : aboard && <Departure key="ship" />}</AnimatePresence>
    </div>
  )
}

// One line for a traveller who already has the carpet; it never takes the pointer or the focus.
function Welcome() {
  const { user } = useAuth()
  const on = useArabian((s) => s.welcome)
  useEffect(() => {
    if (!on) return
    const t = setTimeout(() => useArabian.setState({ welcome: false }), 2800)
    return () => clearTimeout(t)
  }, [on])
  return (
    <div className="ar-welcome" role="status">
      <AnimatePresence>
        {on && <motion.p className="ar-panel" {...rise}>Welcome back, {user ? firstName(user) : 'Traveler'} — your Flying Carpet is ready.</motion.p>}
      </AnimatePresence>
    </div>
  )
}

export default function ArabianHud() {
  const stage = useArabian((s) => s.stage)
  const speaking = useArabian((s) => s.speaking)
  const banner = useArabian((s) => !!s.gate || s.aboard)
  const leaving = useArabian((s) => s.leaving)
  // a plain click plays the take-off; a new-tab click is still a link
  const home = (e: MouseEvent) => { if (!(e.metaKey || e.ctrlKey || e.shiftKey || e.altKey)) { e.preventDefault(); actions.depart() } }
  return (
    <>
    {leaving && <div className="ar-hud"><Skip top /></div>}
    <div className="ar-hud" data-leaving={leaving || undefined} inert={leaving}>
      {stage === 'arrival' ? <Skip /> : (
        <>
          <Link to="/" className="btn ar-back" onClick={home}>← Time Lab</Link>
          <div className="ar-tools"><AuthButton /><SoundButton /></div>
        </>
      )}
      <AnimatePresence>
        {stage === 'buried' && (
          <motion.div className="ar-low ar-pick" {...rise}>
            <button type="button" className="btn ar-pick-btn" onClick={() => actions.pickUp()}>
              <kbd className="ar-key ar-fine" aria-hidden>E</kbd>Pick up the lamp
            </button>
            <p className="ar-hint"><span className="ar-fine">or click it</span><span className="ar-coarse">or tap it</span></p>
          </motion.div>
        )}
        {stage === 'rub' && <Rub />}
        {stage === 'genie' && speaking && <Dialogue />}
      </AnimatePresence>
      {stage === 'flight' && (
        <>
          <Compass />
          <Controls gate={banner} />
          <GateStack />
          <Welcome />
        </>
      )}
    </div>
    </>
  )
}
