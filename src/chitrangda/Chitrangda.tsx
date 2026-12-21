import { AnimatePresence, motion } from 'framer-motion'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { GREETING, QUICK_PROMPTS } from './knowledge'
import { reducedMotion } from '../lab/rig'
import { sfx } from '../lib/sound'
import { askChitrangda, type ChatMessage } from './service'
import { useApp } from '../store/useApp'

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

function Stage({ onClose }: { onClose: () => void }) {
  const [log, setLog] = useState<ChatMessage[]>([])
  const [busy, setBusy] = useState(false)
  const [speaking, setSpeaking] = useState(false)
  const [said, setSaid] = useState('') // full reply for screen readers; the typewriter itself stays silent
  const [draft, setDraft] = useState('')
  const end = useRef<HTMLDivElement>(null)
  const input = useRef<HTMLInputElement>(null)
  const sway = useRef<HTMLDivElement>(null)
  const mouth = useRef<HTMLImageElement>(null)
  const skip = useRef(false)
  const thread = useRef<ChatMessage[]>([]) // full messages; the log may hold a half-typed reply
  const talking = useRef<Promise<void>>(Promise.resolve())
  const alive = useRef(true)

  useEffect(() => { end.current?.scrollIntoView({ block: 'end' }) }, [log, busy])

  // Mouth follows the characters: open on letters (alternating shapes), closed on spaces and punctuation.
  const flap = useRef(0)
  const setMouth = (ch: string | null) => {
    const m = mouth.current
    if (!m) return
    if (!ch || !/[a-z0-9]/i.test(ch)) { m.style.opacity = '0'; return }
    if (++flap.current % 3 === 1) m.src = MOUTHS[(flap.current / 3) & 1]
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

  async function send(text: string) {
    const q = text.trim()
    if (!q || busy) return
    if (speaking) { skip.current = true; await talking.current } // a new question cuts her line short
    const history = [...thread.current, { role: 'user' as const, content: q }]
    setLog(history)
    setDraft('')
    setBusy(true)
    const [answer] = await Promise.all([askChitrangda(q, history), sleep(450)])
    if (!alive.current) return
    setBusy(false)
    await speak(history, answer)
  }
  const submit = (e: FormEvent) => { e.preventDefault(); void send(draft) }

  // Greets as she steps up; Esc closes from anywhere.
  useEffect(() => {
    alive.current = true
    MOUTHS.forEach((src) => { new Image().src = src })
    const t = setTimeout(() => { input.current?.focus(); void speak([], GREETING) }, 380)
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', onKey)
    return () => { alive.current = false; clearTimeout(t); window.removeEventListener('keydown', onKey) }
  }, [])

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
  return (
    <>
      <motion.div className="chit-scrim" aria-hidden initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.34, ease: EASE }} />
      <motion.div
        className={`chit-figure ${speaking ? 'is-speaking' : ''}`} aria-hidden
        initial={{ opacity: 0, y: 28, x: 10, scale: 0.97 }} animate={{ opacity: 1, y: 0, x: 0, scale: 1 }}
        exit={{ opacity: 0, y: 20, scale: 0.98, transition: { duration: 0.22 } }} transition={{ duration: 0.34, ease: EASE }}
      >
        <div className="chit-floor" />
        <div ref={sway} className="chit-sway">
          <div className="chit-breathe">
            <div className="chit-nod">
              <div className="chit-body">
                <div className="chit-rim" />
                <img src={FIGURE} alt="" width={512} height={535} draggable={false} />
                <img ref={mouth} className="chit-mouth" src={MOUTHS[0]} alt="" width={80} height={56} draggable={false} />
              </div>
            </div>
          </div>
        </div>
      </motion.div>

      <motion.section
        role="dialog" aria-label="Chat with Chitrangda" className="chit-console"
        initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 10, transition: { duration: 0.18 } }}
        transition={{ duration: 0.34, ease: EASE, delay: 0.08 }}
      >
        <span className="tick tick-tl" aria-hidden /><span className="tick tick-tr" aria-hidden />
        <span className="tick tick-bl" aria-hidden /><span className="tick tick-br" aria-hidden />
        <span className="chit-link" aria-hidden />
        <header className="chit-head">
          <div className="flex-1">
            <p className="chit-name">CHITRANGDA</p>
            <p className="chit-status">
              {speaking ? <><span className="chit-wave" aria-hidden><i /><i /><i /><i /></span>SPEAKING</> : <><span className="chit-dot" aria-hidden />ONLINE · LISTENING</>}
            </p>
          </div>
          <button type="button" className="chit-close" aria-label="Close chat" onClick={onClose}>
            <svg width="14" height="14" viewBox="0 0 16 16" aria-hidden><path d="M2 2l12 12M14 2L2 14" stroke="currentColor" strokeWidth="1.5" strokeLinecap="square" /></svg>
          </button>
        </header>
        <div className="chit-log">
          {log.map((m, i) => (
            m.role === 'user'
              ? <p key={i} className="msg msg-me">{m.content}</p>
              : <p key={i} className={`msg msg-bot ${speaking && i === last ? 'is-live' : ''}`} onClick={speaking && i === last ? () => { skip.current = true } : undefined} title={speaking && i === last ? 'Click to show the full reply' : undefined}>{m.content}</p>
          ))}
          {busy && <p className="msg msg-bot typing" aria-label="Chitrangda is thinking"><i /><i /><i /></p>}
          <div ref={end} />
        </div>
        <p className="sr-only" aria-live="polite">{speaking || !said ? '' : said}</p>
        {log.length <= 1 && (
          <div className="chips">
            {QUICK_PROMPTS.map((q) => <button key={q} type="button" className="chip" onClick={() => void send(q)}>{q}</button>)}
          </div>
        )}
        <form className="chit-form" onSubmit={submit}>
          <label htmlFor="chit-input" className="sr-only">Message Chitrangda</label>
          <input id="chit-input" ref={input} value={draft} onChange={(e) => setDraft(e.target.value)} placeholder="Ask about eras, events, registration…" autoComplete="off" maxLength={300} />
          <button type="submit" className="chit-send" disabled={busy || !draft.trim()}>SEND</button>
        </form>
      </motion.section>
    </>
  )
}

export default function Chitrangda() {
  const open = useApp((s) => s.chat)
  const visible = useApp((s) => s.phase === 'hub' || s.phase === 'arrival')
  const fab = useRef<HTMLButtonElement>(null)
  const set = (chat: boolean) => useApp.getState().set({ chat })
  if (!visible) return null
  return (
    <>
      <AnimatePresence>{open && <Stage onClose={() => { set(false); requestAnimationFrame(() => fab.current?.focus()) }} />}</AnimatePresence>
      <div className="chit-wrap fixed bottom-4 right-4 z-[45] sm:bottom-7 sm:right-7" data-hidden={open || undefined} inert={open}>
        <button ref={fab} type="button" className="chit-fab" aria-expanded={open} aria-label="Talk to Chitrangda" onClick={() => set(true)}>
          <img src={AVATAR} alt="" width={60} height={60} />
          <Ring />
          <span className="online" aria-hidden />
        </button>
        <span className="chit-tip" aria-hidden>Talk to Chitrangda</span>
      </div>
    </>
  )
}
