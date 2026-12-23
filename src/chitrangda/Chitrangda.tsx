import { useNavigate } from 'react-router-dom'
import { AnimatePresence, motion, useIsPresent, type TargetAndTransition } from 'framer-motion'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { GREETING, QUICK_PROMPTS } from './knowledge'
import { reducedMotion } from '../lab/rig'
import { sfx } from '../lib/sound'
import { setFaviconState } from '../lib/favicon'
import { askChitrangda, type ChatMessage } from './service'
import { useApp, type ChatMode } from '../store/useApp'
import { zoom } from '../lab/cinematic'
import { isHere, placeName, travel } from '../lab/travel'
import { parseChatNavigationIntent } from '../utils/chatNavigationIntent'
import { useAuth } from '../services/AuthContext'
import { AVATARS, EMAIL_RE, MIN_PASSWORD, USERNAME_RE, emailTaken, firstName, normUsername, usernameTaken, type NewUser, type PublicUser } from '../services/authService'

const AVATAR = '/images/chitrangda-avatar.png'
const FIGURE = '/images/chitrangda/idle.webp'
// Open-mouth patches cut from the talking frames; laid over the idle body so hair and pose never flicker.
const MOUTHS = ['/images/chitrangda/mouth-a.webp', '/images/chitrangda/mouth-b.webp']
const EASE = [0.22, 1, 0.36, 1] as const
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

// Conversational cadence: quick letters, a breath at commas, a real pause at the end of a sentence.
const pause = (ch: string) => (/[.?!]/.test(ch) ? 140 + Math.random() * 80 : ch === ',' ? 80 : ch === '\n' ? 160 : 16 + Math.random() * 6)

function Ring() {
  return (
    <svg viewBox="0 0 74 74" aria-hidden focusable="false">
      <circle cx="37" cy="37" r="35.5" strokeWidth="0.6" />
      <g className="dial">
        {Array.from({ length: 60 }, (_, i) => {
          const a = (i / 60) * Math.PI * 2
          const r0 = i % 5 ? 33 : 31
          return <line key={i} x1={37 + Math.sin(a) * r0} y1={37 - Math.cos(a) * r0} x2={37 + Math.sin(a) * 34.5} y2={37 - Math.cos(a) * 34.5} strokeWidth={i % 5 ? 0.35 : 0.8} />
        })}
      </g>
    </svg>
  )
}

// Account flows: one question per step. ask() is her line; check() returns an error line, or null to move on.
type RegKey = Exclude<keyof NewUser, 'avatar'> | 'avatar'
type RegStep = { key: RegKey; ask: (d: Partial<NewUser>) => string; check?: (v: string) => Promise<string | null> | string | null }
const REGISTER: RegStep[] = [
  { key: 'fullName', ask: () => "Welcome to Tekron 3.0! Let's get your crew credentials set up. First, what's your full name?",
    check: (v) => (v.length < 2 ? 'I need your full name to set up the account. What should I call you?' : null) },
  { key: 'email', ask: (d) => `Nice to meet you, ${firstName({ fullName: d.fullName ?? '' })}. What's your email address?`,
    check: async (v) => (!EMAIL_RE.test(v) ? "That doesn't look like an email address. Try something like name@college.edu." : (await emailTaken(v)) ? 'That email already has a crew account. Use another one, or switch to login.' : null) },
  { key: 'college', ask: () => 'Which college or university are you joining us from?',
    check: (v) => (v.length < 2 ? 'Which college or university is that? Type its name.' : null) },
  { key: 'username', ask: () => 'Pick a username: 3 to 20 lowercase letters, numbers or underscores.',
    check: async (v) => (!USERNAME_RE.test(normUsername(v)) ? 'Usernames use 3 to 20 letters, numbers or underscores, no spaces. Try another.' : (await usernameTaken(v)) ? 'That username is taken. Try another one.' : null) },
  { key: 'avatar', ask: () => 'Select your space-time chrononaut avatar:' },
  { key: 'password', ask: () => `Last step: choose a password of at least ${MIN_PASSWORD} characters.`,
    check: (v) => (v.length < MIN_PASSWORD ? `That's too short. Passwords need at least ${MIN_PASSWORD} characters.` : null) },
]
const LOGIN_ASK = ['Welcome back! Please enter your username or email to access your Tekron 3.0 account.', 'Got it. Now enter your password.']
const MASK = '••••••••'
type Flow = { mode: 'chat' } | { mode: 'register'; step: number; data: Partial<NewUser> } | { mode: 'login'; step: number; id: string }
export type Action = { label: string; run: () => void }

// Who is on stage. Chitrangda is the default; an era's own assistant brings its own figure, words and answers.
export type Guide = {
  name: string
  person: string // as written in labels
  skin?: string // extra class on the figure and the console
  figure: { src: string; width: number; height: number; mouths?: string[] }
  tag?: string // small line above the name
  placeholder: string
  prompts: readonly string[]
  pinned?: boolean // prompts stay up for the whole chat
  greet: (user: PublicUser | null) => string
  greeted?: () => void
  ask: (query: string, history: ChatMessage[]) => Promise<string>
  command?: (query: string) => Action[] | 'done' | null // a request to do something: buttons to offer with the answer, or carried out
  voyage: { launch: (place: string) => string; choose: string; home: string; here: (place: string) => string } // said before a trip asked for in the chat
  cancelled: string
  back?: string // label of the button that closes the console after login; EXPLORE EVENTS without it
  cta?: Action // always on screen
  exit?: TargetAndTransition // how the figure leaves
  delay?: number // ms before the console follows the figure in
}
const CHITRANGDA: Guide = {
  name: 'CHITRANGDA', person: 'Chitrangda', figure: { src: FIGURE, width: 512, height: 535, mouths: MOUTHS },
  placeholder: 'Ask about eras, events, registration…', prompts: QUICK_PROMPTS, ask: askChitrangda,
  greet: (user) => (user ? `Welcome back, ${firstName(user)}! How can I help you navigate Tekron 3.0 today?` : GREETING),
  voyage: {
    launch: (place) => `Course set for the ${place}. Hold on.`,
    choose: 'Opening the era select. Pick your destination.',
    home: 'Taking you back to the Time Lab.',
    here: (place) => `You're already in the ${place}.`,
  },
  cancelled: 'No problem. Ask me anything about Tekron 3.0.',
}

export function Stage({ onClose, guide = CHITRANGDA }: { onClose: () => void; guide?: Guide }) {
  const auth = useAuth()
  const mode = useApp((s) => s.chatMode)
  const [flow, setFlowState] = useState<Flow>({ mode: 'chat' })
  const flowRef = useRef<Flow>(flow)
  const setFlow = (f: Flow) => { flowRef.current = f; setFlowState(f) }
  const [actions, setActions] = useState<Action[]>([])
  const [reveal, setReveal] = useState(false)
  const [log, setLog] = useState<ChatMessage[]>([])
  const [busy, setBusy] = useState(false)
  const [speaking, setSpeaking] = useState(false)
  useEffect(() => setFaviconState({ speaking }), [speaking]) // the tab icon pulses while she talks
  const [said, setSaid] = useState('') // full reply for screen readers; the typewriter itself stays silent
  const [draft, setDraft] = useState('')
  const end = useRef<HTMLDivElement>(null)
  const input = useRef<HTMLInputElement>(null)
  const cta = useRef<HTMLButtonElement>(null)
  const sway = useRef<HTMLDivElement>(null)
  const mouth = useRef<HTMLImageElement>(null)
  const skip = useRef(false)
  const thread = useRef<ChatMessage[]>([]) // full messages; the log may hold a half-typed reply
  const talking = useRef<Promise<void>>(Promise.resolve())
  const alive = useRef(true)
  const request = useRef(0) // a newer question, an account flow or closing the console calls off a trip not yet begun
  const present = useIsPresent()
  useEffect(() => { if (!present) request.current++ }, [present])

  useEffect(() => { end.current?.scrollIntoView({ block: 'end' }) }, [log, busy])

  // Mouth follows the characters: open on letters (alternating shapes), closed on spaces and punctuation.
  const flap = useRef(0)
  const setMouth = (ch: string | null) => {
    const m = mouth.current
    if (!m) return
    if (!ch || !/[a-z0-9]/i.test(ch)) { m.style.opacity = '0'; return }
    if (++flap.current % 3 === 1) m.src = guide.figure.mouths![(flap.current / 3) & 1]
    m.style.opacity = '1'
  }

  function speak(before: ChatMessage[], text: string) {
    thread.current = [...before, { role: 'assistant', content: text }]
    talking.current = type(before, text)
    return talking.current
  }
  async function type(before: ChatMessage[], text: string) {
    sfx.chime()
    setSaid(text)
    if (reducedMotion()) { setLog([...before, { role: 'assistant', content: text }]); return }
    skip.current = false
    setSpeaking(true)
    for (let i = 1; i <= text.length && alive.current && !skip.current; i++) {
      setLog([...before, { role: 'assistant', content: text.slice(0, i) }])
      setMouth(text[i - 1])
      await sleep(pause(text[i - 1]))
    }
    if (!alive.current) return
    setMouth(null)
    setLog([...before, { role: 'assistant', content: text }])
    setSpeaking(false)
  }

  // Shows the user's line (masked for passwords), lets her think for a beat, then speaks what answer() returns.
  async function turn(shown: string, answer: (history: ChatMessage[]) => Promise<string>) {
    if (speaking) { skip.current = true; await talking.current } // a new question cuts her line short
    const history = [...thread.current, { role: 'user' as const, content: shown }]
    setLog(history)
    setDraft('')
    setActions([])
    setBusy(true)
    const [line] = await Promise.all([answer(history), sleep(450)])
    if (!alive.current) return
    setBusy(false)
    await speak(history, line)
  }

  // Starts an account flow; her first question follows whatever is already on screen.
  async function start(m: Exclude<ChatMode, 'chat'>) {
    request.current++
    if (speaking) { skip.current = true; await talking.current }
    setActions([])
    setReveal(false)
    if (m === 'login' && auth.user) {
      setFlow({ mode: 'chat' })
      return speak(thread.current, `You're already logged in, ${firstName(auth.user)}. Open your profile from the avatar at the top right.`)
    }
    setFlow(m === 'register' ? { mode: 'register', step: 0, data: {} } : { mode: 'login', step: 0, id: '' })
    requestAnimationFrame(() => input.current?.focus())
    return speak(thread.current, m === 'register' ? REGISTER[0].ask({}) : LOGIN_ASK[0])
  }
  const cancel = () => { setFlow({ mode: 'chat' }); setActions([]); void speak(thread.current, guide.cancelled) }
  const toLab = () => onClose()
  const toProfile = () => useApp.getState().set({ chat: false, chatMode: 'chat', profile: true })
  const navigate = useNavigate()
  const toEvents = () => { navigate('/'); zoom(1); useApp.getState().set({ phase: 'era', chat: false, chatMode: 'chat' }) }

  async function answerRegister(f: Extract<Flow, { mode: 'register' }>, v: string, shown: string) {
    const step = REGISTER[f.step]
    await turn(shown, async () => {
      const err = (await step.check?.(v)) ?? null
      if (err) return err
      const data = { ...f.data, [step.key]: step.key === 'username' ? normUsername(v) : v }
      if (f.step < REGISTER.length - 1) {
        setFlow({ mode: 'register', step: f.step + 1, data })
        if (REGISTER[f.step + 1].key === 'password') setReveal(false)
        return REGISTER[f.step + 1].ask(data)
      }
      try {
        const u = await auth.register(data as NewUser)
        setFlow({ mode: 'chat' })
        setActions([{ label: 'OPEN MY PROFILE', run: toProfile }, { label: guide.back ?? 'BACK TO TIME LAB', run: toLab }])
        return `All set, ${firstName(u)}! Your Tekron 3.0 crew credentials are active and you are logged in.`
      } catch (e) {
        setFlow({ mode: 'chat' })
        setActions([{ label: 'START AGAIN', run: () => void start('register') }])
        return `I couldn't save that account: ${(e as Error).message}`
      }
    })
    requestAnimationFrame(() => input.current?.focus())
  }

  async function answerLogin(f: Extract<Flow, { mode: 'login' }>, v: string, shown: string) {
    await turn(shown, async () => {
      if (f.step === 0) { setFlow({ mode: 'login', step: 1, id: v }); setReveal(false); return LOGIN_ASK[1] }
      const u = await auth.login(f.id, v)
      setFlow({ mode: 'chat' })
      if (!u) {
        setActions([{ label: 'TRY AGAIN', run: () => void start('login') }, { label: 'REGISTER', run: () => void start('register') }])
        return "Hmm, that username or password didn't match our records. Want to try again or register a new account?"
      }
      setActions([{ label: 'VIEW PROFILE', run: toProfile }, guide.back ? { label: guide.back, run: onClose } : { label: 'EXPLORE EVENTS', run: toEvents }])
      return `Okay, you are logged in! Welcome back, ${firstName(u)}.`
    })
    requestAnimationFrame(() => input.current?.focus())
  }

  async function send(text: string) {
    const q = text.trim()
    if (!q || busy) return
    const f = flowRef.current
    const secret = (f.mode === 'register' && REGISTER[f.step].key === 'password') || (f.mode === 'login' && f.step === 1)
    if (f.mode === 'register') return answerRegister(f, secret ? text : q, secret ? MASK : q)
    if (f.mode === 'login') return answerLogin(f, secret ? text : q, secret ? MASK : q)
    // typing the word itself switches into the flow
    if (/^(log ?in|sign ?in)$/i.test(q) || /^(register|sign ?up)$/i.test(q)) {
      setLog([...thread.current, { role: 'user', content: q }])
      thread.current = [...thread.current, { role: 'user', content: q }]
      setDraft('')
      return start(/^(log ?in|sign ?in)$/i.test(q) ? 'login' : 'register')
    }
    const mine = ++request.current
    // never while an account flow is running (returned above) or about to start
    const trip = useApp.getState().chatMode === 'chat' ? parseChatNavigationIntent(q) : null
    if (trip) {
      const here = isHere(trip), { voyage } = guide
      await turn(q, async () => (here ? voyage.here(placeName(trip)) : trip.type === 'LAUNCH_ERA' ? voyage.launch(placeName(trip)) : trip.type === 'CHOOSE_ERA' ? voyage.choose : voyage.home))
      if (!here && alive.current && mine === request.current) travel(trip)
      return
    }
    const offer = guide.command?.(q)
    if (offer === 'done') return
    await turn(q, (history) => guide.ask(q, history))
    if (offer && alive.current) setActions(offer)
  }
  const pickAvatar = (a: NewUser['avatar']) => {
    const f = flowRef.current
    if (f.mode === 'register' && !busy) void answerRegister(f, a, AVATARS[a].label)
  }
  const submit = (e: FormEvent) => { e.preventDefault(); void send(draft) }

  // Greets as she steps up; Esc closes from anywhere.
  useEffect(() => {
    alive.current = true
    guide.figure.mouths?.forEach((src) => { new Image().src = src })
    const t = setTimeout(() => {
      if (guide.cta) cta.current?.focus({ preventScroll: true }); else input.current?.focus()
      if (mode === 'chat') void speak([], guide.greet(auth.user)).then(() => { if (alive.current) guide.greeted?.() })
    }, 380 + (guide.delay ?? 0))
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', onKey)
    return () => { alive.current = false; clearTimeout(t); window.removeEventListener('keydown', onKey) }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- one entrance per visit; the guide never changes while on stage
  }, [])

  // LOGIN / REGISTER (on opening, or pressed while she is open) starts that flow, then the request is cleared so the
  // same button works again later
  const first = useRef(true)
  useEffect(() => {
    if (mode === 'chat') return
    const t = setTimeout(() => { useApp.getState().set({ chatMode: 'chat' }); void start(mode) }, first.current ? 380 : 0)
    first.current = false
    return () => clearTimeout(t)
  }, [mode])

  // Damped pointer parallax: she shifts a few pixels with the viewer, as if standing in the room.
  useEffect(() => {
    if (reducedMotion()) return
    const target = { x: 0, y: 0 }, cur = { x: 0, y: 0 }
    const move = (e: PointerEvent) => { target.x = (e.clientX / innerWidth - 0.5) * 10; target.y = (e.clientY / innerHeight - 0.5) * 4 }
    let raf = 0
    const tick = () => {
      cur.x += (target.x - cur.x) * 0.06
      cur.y += (target.y - cur.y) * 0.06
      if (sway.current) sway.current.style.transform = `translate3d(${cur.x.toFixed(2)}px, ${cur.y.toFixed(2)}px, 0)`
      raf = requestAnimationFrame(tick)
    }
    window.addEventListener('pointermove', move)
    raf = requestAnimationFrame(tick)
    return () => { cancelAnimationFrame(raf); window.removeEventListener('pointermove', move) }
  }, [])

  const last = log.length - 1
  const avatarStep = flow.mode === 'register' && REGISTER[flow.step].key === 'avatar'
  // the input adapts to the question: email keyboard, masked password, autofill hints for password managers
  const field = flow.mode === 'register'
    ? ({
        fullName: { label: 'Full name', placeholder: 'Full name', type: 'text', auto: 'name', secret: false },
        email: { label: 'Email address', placeholder: 'name@college.edu', type: 'email', auto: 'email', secret: false },
        college: { label: 'College or university', placeholder: 'College or university', type: 'text', auto: 'organization', secret: false },
        username: { label: 'Username', placeholder: 'username', type: 'text', auto: 'username', secret: false },
        avatar: { label: 'Avatar', placeholder: '', type: 'text', auto: 'off', secret: false },
        password: { label: 'Password', placeholder: `At least ${MIN_PASSWORD} characters`, type: 'text', auto: 'new-password', secret: true },
      } as const)[REGISTER[flow.step].key]
    : flow.mode === 'login'
      ? flow.step === 0
        ? { label: 'Username or email', placeholder: 'Username or email', type: 'text', auto: 'username', secret: false }
        : { label: 'Password', placeholder: 'Password', type: 'text', auto: 'current-password', secret: true }
      : { label: `Message ${guide.person}`, placeholder: guide.placeholder, type: 'text', auto: 'off', secret: false }
  const enter = { duration: 0.34, ease: EASE, delay: 0.08 + (guide.delay ?? 0) / 1000 }
  return (
    <>
      <motion.div className="chit-scrim" aria-hidden initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.34, ease: EASE }} />
      <motion.div
        className={`chit-figure ${guide.skin ?? ''} ${speaking ? 'is-speaking' : ''}`} aria-hidden
        initial={{ opacity: 0, y: 28, x: 10, scale: 0.97 }} animate={{ opacity: 1, y: 0, x: 0, scale: 1 }}
        exit={guide.exit ?? { opacity: 0, y: 20, scale: 0.98, transition: { duration: 0.22 } }} transition={{ duration: 0.34, ease: EASE }}
      >
        <div className="chit-floor" />
        <div ref={sway} className="chit-sway">
          <div className="chit-breathe">
            <div className="chit-nod">
              <div className="chit-body">
                <div className="chit-rim" />
                <img src={guide.figure.src} alt="" width={guide.figure.width} height={guide.figure.height} draggable={false} />
                {guide.figure.mouths && <img ref={mouth} className="chit-mouth" src={guide.figure.mouths[0]} alt="" width={80} height={56} draggable={false} />}
              </div>
            </div>
          </div>
        </div>
      </motion.div>

      <motion.section
        role="dialog" aria-label={`Chat with ${guide.person}`} className={`chit-console ${guide.skin ?? ''}`}
        initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 10, transition: { duration: 0.18 } }}
        transition={enter}
      >
        <span className="tick tick-tl" aria-hidden /><span className="tick tick-tr" aria-hidden />
        <span className="tick tick-bl" aria-hidden /><span className="tick tick-br" aria-hidden />
        <span className="chit-link" aria-hidden />
        <header className="chit-head">
          <div className="flex-1">
            {guide.tag && <p className="chit-tag">{guide.tag}</p>}
            <p className="chit-name">{guide.name}</p>
            <p className="chit-status">
              {speaking ? <><span className="chit-wave" aria-hidden><i /><i /><i /><i /></span>SPEAKING</> : <><span className="chit-dot" aria-hidden />ONLINE · LISTENING</>}
            </p>
          </div>
          <button type="button" className="chit-close" aria-label="Close chat" onClick={onClose}>
            <svg width="14" height="14" viewBox="0 0 16 16" aria-hidden><path d="M2 2l12 12M14 2L2 14" stroke="currentColor" strokeWidth="1.5" strokeLinecap="square" /></svg>
          </button>
        </header>
        {flow.mode !== 'chat' && (
          <div className="chit-flow">
            <span className="chit-step">{flow.mode === 'register' ? `STEP ${flow.step + 1} / ${REGISTER.length}` : `LOGIN · STEP ${flow.step + 1} / 2`}</span>
            <span className="flex-1" />
            {flow.mode === 'register'
              ? <button type="button" onClick={() => void start('login')}>Switch to Login</button>
              : <button type="button" onClick={() => void start('register')}>New here? Register</button>}
            <button type="button" onClick={cancel}>Cancel</button>
          </div>
        )}
        <div className="chit-log">
          {log.map((m, i) => (
            m.role === 'user'
              ? <p key={i} className="msg msg-me">{m.content}</p>
              : <p key={i} className={`msg msg-bot ${speaking && i === last ? 'is-live' : ''}`} onClick={speaking && i === last ? () => { skip.current = true } : undefined} title={speaking && i === last ? 'Click to show the full reply' : undefined}>{m.content}</p>
          ))}
          {busy && <p className="msg msg-bot typing" aria-label={`${guide.person} is thinking`}><i /><i /><i /></p>}
          <div ref={end} />
        </div>
        <p className="sr-only" aria-live="polite">{speaking || !said ? '' : said}</p>
        {actions.length > 0 && !speaking && (
          <div className="chips">
            {actions.map((a) => <button key={a.label} type="button" className="chip chip-act" onClick={a.run}>{a.label}</button>)}
          </div>
        )}
        {flow.mode === 'chat' && actions.length === 0 && (guide.pinned || log.length <= 1) && (
          <div className="chips">
            {guide.prompts.map((q) => <button key={q} type="button" className="chip" onClick={() => void send(q)}>{q}</button>)}
          </div>
        )}
        {guide.cta && <button ref={cta} type="button" className="btn btn-solid chit-cta" onClick={guide.cta.run}>{guide.cta.label}</button>}
        {avatarStep ? (
          <div className="chit-avatars" role="group" aria-label="Choose your chrononaut avatar">
            {(Object.keys(AVATARS) as NewUser['avatar'][]).map((a) => (
              <button key={a} type="button" className="avatar-card" disabled={busy || speaking} onClick={() => pickAvatar(a)}>
                <img className="pixel" src={AVATARS[a].src} alt="" width={84} height={84} />
                <span>{AVATARS[a].label}</span>
              </button>
            ))}
          </div>
        ) : (
          <form className="chit-form" onSubmit={submit} noValidate>
            <label htmlFor="chit-input" className="sr-only">{field.label}</label>
            <input
              id="chit-input" ref={input} value={draft} onChange={(e) => setDraft(e.target.value)} placeholder={field.placeholder}
              type={field.secret && !reveal ? 'password' : field.type} autoComplete={field.auto} maxLength={field.secret ? 128 : 300}
              autoCapitalize="none" spellCheck={!field.secret && field.type === 'text' && flow.mode === 'chat'}
            />
            {field.secret && (
              <button type="button" className="chit-eye" aria-label={reveal ? 'Hide password' : 'Show password'} aria-pressed={reveal} onClick={() => setReveal((r) => !r)}>
                <svg width="18" height="18" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden>
                  <path d="M1.5 10S4.5 4 10 4s8.5 6 8.5 6-3 6-8.5 6S1.5 10 1.5 10Z" /><circle cx="10" cy="10" r="2.5" />
                  {reveal && <path d="M3 17L17 3" strokeLinecap="round" />}
                </svg>
              </button>
            )}
            <button type="submit" className="chit-send" disabled={busy || !draft.trim()}>SEND</button>
          </form>
        )}
      </motion.section>
    </>
  )
}

// launcher = false on pages with their own assistant: she then only steps in for the login and register flows.
export default function Chitrangda({ launcher = true }: { launcher?: boolean }) {
  const open = useApp((s) => s.chat)
  const visible = useApp((s) => s.phase === 'hub')
  const fab = useRef<HTMLButtonElement>(null)
  const set = (chat: boolean) => useApp.getState().set({ chat, chatMode: 'chat' })
  if (!visible) return null
  return (
    <>
      <AnimatePresence>{open && <Stage onClose={() => { set(false); requestAnimationFrame(() => fab.current?.focus()) }} />}</AnimatePresence>
      {launcher && <div className="chit-wrap fixed bottom-4 right-4 z-[45] sm:bottom-7 sm:right-7" data-hidden={open || undefined} inert={open}>
        <button ref={fab} type="button" className="chit-fab" aria-expanded={open} aria-label="Talk to Chitrangda" onClick={() => set(true)}>
          <img src={AVATAR} alt="" width={60} height={60} />
          <Ring />
          <span className="online" aria-hidden />
        </button>
        <span className="chit-tip" aria-hidden>Talk to Chitrangda</span>
      </div>}
    </>
  )
}
