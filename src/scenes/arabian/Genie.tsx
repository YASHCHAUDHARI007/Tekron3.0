import { AnimatePresence, motion } from 'framer-motion'
import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from 'react'
import { GENIE_GREETING, GENIE_QUICK } from '../../data/genieKnowledge'
import { ARABIAN_EVENTS } from '../../data/arabianEvents'
import { askGenie } from '../../services/genieService'
import type { ChatMessage } from '../../chitrangda/service'
import { reducedMotion } from '../../lab/rig'
import { useApp } from '../../store/useApp'
import { actions, useArabian } from './stage'
import '../../styles/arabian.css'

const PORTRAIT = '/images/genie/portrait.webp'
const FLIGHT_KEYS = ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'Space', 'KeyC', 'ShiftLeft', 'ShiftRight']

function Ring() {
  return (
    <svg viewBox="0 0 74 74" aria-hidden focusable="false">
      <circle cx="37" cy="37" r="35.5" strokeWidth="1.2" />
      <circle cx="37" cy="37" r="31.5" strokeWidth="0.4" />
      <g className="dial">
        {Array.from({ length: 48 }, (_, i) => {
          const a = (i / 48) * Math.PI * 2, r0 = i % 6 ? 33.5 : 31.5
          return <line key={i} x1={37 + Math.sin(a) * r0} y1={37 - Math.cos(a) * r0} x2={37 + Math.sin(a) * 35} y2={37 - Math.cos(a) * 35} strokeWidth={i % 6 ? 0.4 : 1.1} />
        })}
      </g>
    </svg>
  )
}

// Stands in until the portrait loads, and if it never does.
function Lamp() {
  return (
    <svg className="ar-lamp" viewBox="0 0 40 40" aria-hidden focusable="false">
      <path d="M8 23c0-4 4-6 10-6s9 2 11 4l8-4c-1 5-4 9-9 10-2 3-6 4-10 4s-8-2-9-4c-3 0-5-2-5-4 0-3 3-4 5-2M15 17c0-2 2-3 3-3s3 1 3 3M18 14v-3M12 34h13" />
    </svg>
  )
}

function Drawer({ log, setLog, onClose }: { log: ChatMessage[]; setLog: (l: ChatMessage[]) => void; onClose: (refocus: boolean) => void }) {
  const last = log[log.length - 1]
  const [typed, setTyped] = useState(() => (last?.role === 'assistant' ? last.content.length : 0))
  const [busy, setBusy] = useState(false)
  const [picking, setPicking] = useState(false)
  const [draft, setDraft] = useState('')
  const input = useRef<HTMLInputElement>(null)
  const end = useRef<HTMLDivElement>(null)
  const alive = useRef(true)
  const typing = last?.role === 'assistant' && typed < last.content.length && !reducedMotion()

  useEffect(() => {
    alive.current = true
    FLIGHT_KEYS.forEach((k) => actions.key(k, false)) // nothing stays held while the keyboard belongs to the chat
    input.current?.focus()
    if (!log.length) setLog([{ role: 'assistant', content: GENIE_GREETING }])
    const onKey = (e: globalThis.KeyboardEvent) => { if (e.key === 'Escape') onClose(true) }
    window.addEventListener('keydown', onKey)
    return () => { alive.current = false; window.removeEventListener('keydown', onKey) }
  }, [])

  useEffect(() => {
    if (!typing) return
    const ch = last.content[typed - 1] ?? ''
    const t = setTimeout(() => setTyped(typed + 1), /[.?!]/.test(ch) ? 160 : ch === ',' ? 80 : 18)
    return () => clearTimeout(t)
  }, [typing, typed, last])

  useEffect(() => { end.current?.scrollIntoView({ block: 'end' }) }, [log, typed, busy, picking])

  async function send(text: string) {
    const q = text.trim()
    if (!q || busy) return
    const history: ChatMessage[] = [...log, { role: 'user', content: q }]
    setLog(history)
    setDraft('')
    setPicking(false)
    setBusy(true)
    const [answer] = await Promise.all([askGenie(q, history), new Promise((r) => setTimeout(r, 350))])
    if (!alive.current) return
    setBusy(false)
    setTyped(0)
    setLog([...history, { role: 'assistant', content: answer }])
    setPicking(q === GENIE_QUICK[2])
  }
  const submit = (e: FormEvent) => { e.preventDefault(); void send(draft) }
  const jump = (id: (typeof ARABIAN_EVENTS)[number]['id']) => { actions.teleport(id); onClose(false) }
  // the flight controls listen on window: nothing typed or pressed in here may reach them
  const hold = (e: KeyboardEvent) => {
    e.stopPropagation()
    if (e.type === 'keydown' && e.key === 'Escape') onClose(true)
  }

  return (
    <motion.section
      role="dialog" aria-label="Chat with the Genie" className="chit-console ar-drawer" onKeyDown={hold} onKeyUp={hold}
      initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 10, transition: { duration: 0.18 } }}
      transition={{ duration: 0.34, ease: [0.22, 1, 0.36, 1] }}
    >
      <header className="chit-head">
        <div className="flex-1">
          <p className="chit-name">THE GENIE</p>
          <p className="chit-status">Keeper of the lamp</p>
        </div>
        <button type="button" className="chit-close" aria-label="Close chat" onClick={() => onClose(true)}>
          <svg width="14" height="14" viewBox="0 0 16 16" aria-hidden><path d="M2 2l12 12M14 2L2 14" stroke="currentColor" strokeWidth="1.5" strokeLinecap="square" /></svg>
        </button>
      </header>
      <div className="chit-log">
        {log.map((m, i) => {
          if (m.role === 'user') return <p key={i} className="msg msg-me">{m.content}</p>
          const live = typing && i === log.length - 1
          return (
            <p key={i} className={`msg msg-bot ${live ? 'is-live' : ''}`} aria-hidden={live || undefined}
              onClick={live ? () => setTyped(m.content.length) : undefined} title={live ? 'Click to show the full reply' : undefined}>
              {live ? m.content.slice(0, typed) : m.content}
            </p>
          )
        })}
        {busy && <p className="msg msg-bot typing" aria-label="The Genie is thinking"><i /><i /><i /></p>}
        <div ref={end} />
      </div>
      <p className="sr-only" aria-live="polite">{last?.role === 'assistant' ? last.content : ''}</p>
      {picking && !typing ? (
        <div className="chips" role="group" aria-label="Choose a palace">
          {ARABIAN_EVENTS.map((e) => <button key={e.id} type="button" className="chip" onClick={() => jump(e.id)}>{e.palace}</button>)}
        </div>
      ) : (
        <div className="chips">
          {GENIE_QUICK.map((q) => <button key={q} type="button" className="chip" onClick={() => void send(q)}>{q}</button>)}
          <button type="button" className="chip" onClick={() => { actions.replay(); onClose(false) }}>Replay Lamp Ritual</button>
        </div>
      )}
      <form className="chit-form" onSubmit={submit} noValidate>
        <label htmlFor="genie-input" className="sr-only">Message the Genie</label>
        <input id="genie-input" ref={input} value={draft} onChange={(e) => setDraft(e.target.value)} placeholder="Ask about palaces, the carpet…" autoComplete="off" maxLength={300} />
        <button type="submit" className="chit-send" disabled={busy || !draft.trim()}>SEND</button>
      </form>
    </motion.section>
  )
}

export default function GenieAssistant() {
  const docked = useArabian((s) => s.docked)
  const open = useArabian((s) => s.open)
  const chat = useApp((s) => s.chat)
  const leaving = useArabian((s) => s.leaving)
  const [log, setLog] = useState<ChatMessage[]>([])
  const [art, setArt] = useState<'loading' | 'ok' | 'missing'>('loading')
  const fab = useRef<HTMLButtonElement>(null)
  const set = (v: boolean) => useArabian.setState({ open: v })

  useEffect(() => { if (chat) set(false) }, [chat]) // Chitrangda's console takes the same corner
  if (!docked || chat) return null

  const close = (refocus: boolean) => {
    set(false)
    requestAnimationFrame(() => (refocus ? fab.current?.focus() : (document.activeElement as HTMLElement | null)?.blur()))
  }
  return (
    <>
      <AnimatePresence>{open && <Drawer log={log} setLog={setLog} onClose={close} />}</AnimatePresence>
      <div className="chit-wrap ar-fab-wrap fixed bottom-4 right-4 sm:bottom-7 sm:right-7" data-hidden={open || undefined} data-leaving={leaving || undefined} inert={open || leaving}>
        <button ref={fab} type="button" className="chit-fab ar-fab" aria-expanded={open} aria-label="Talk to the Genie" onClick={() => set(true)}>
          {art !== 'ok' && <Lamp />}
          {art !== 'missing' && <img src={PORTRAIT} alt="" width={60} height={60} style={{ opacity: art === 'ok' ? 1 : 0 }} onLoad={() => setArt('ok')} onError={() => setArt('missing')} />}
          <Ring />
          <span className="online" aria-hidden />
        </button>
        <span className="chit-tip" aria-hidden>Talk to the Genie</span>
      </div>
    </>
  )
}
