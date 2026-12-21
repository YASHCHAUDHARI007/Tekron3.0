import { AnimatePresence, motion } from 'framer-motion'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { GREETING, QUICK_PROMPTS } from '../data/chitrangdaKnowledge'
import { reducedMotion } from '../lab/rig'
import { askChitrangda, type ChatMessage } from '../services/chitrangdaService'
import { useGame } from '../store/useGame'

const AVATAR = '/sprites/chitrangda-avatar.png'
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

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

function Panel({ onClose }: { onClose: () => void }) {
  const [log, setLog] = useState<ChatMessage[]>([{ role: 'assistant', content: GREETING }])
  const [busy, setBusy] = useState(false)
  const [draft, setDraft] = useState('')
  const end = useRef<HTMLDivElement>(null)
  const input = useRef<HTMLInputElement>(null)
  useEffect(() => { input.current?.focus() }, [])
  useEffect(() => { end.current?.scrollIntoView({ block: 'end' }) }, [log, busy])

  async function send(text: string) {
    const q = text.trim()
    if (!q || busy) return
    const history = [...log, { role: 'user' as const, content: q }]
    setLog(history)
    setDraft('')
    setBusy(true)
    const [answer] = await Promise.all([askChitrangda(q, history), sleep(650)])
    setBusy(false)
    if (reducedMotion()) return setLog([...history, { role: 'assistant', content: answer }])
    // stream the reply in word by word
    const words = answer.split(/(\s+)/)
    for (let i = 1; i <= words.length; i += 2) {
      setLog([...history, { role: 'assistant', content: words.slice(0, i).join('') }])
      await sleep(28)
    }
    setLog([...history, { role: 'assistant', content: answer }])
  }
  const submit = (e: FormEvent) => { e.preventDefault(); void send(draft) }

  return (
    <motion.section
      role="dialog" aria-label="Chat with Chitrangda" className="chat"
      initial={{ opacity: 0, scale: 0.94, y: 12 }} animate={{ opacity: 1, scale: 1, y: 0 }} exit={{ opacity: 0, scale: 0.96, y: 8, transition: { duration: 0.18 } }}
      transition={{ type: 'spring', stiffness: 380, damping: 32 }}
      onKeyDown={(e) => e.key === 'Escape' && onClose()}
    >
      <header className="chat-head">
        <img src={AVATAR} alt="" width={40} height={40} />
        <div className="flex-1">
          <p className="chat-name">Chitrangda</p>
          <p className="chat-status">CHRONO-AI ASSISTANT // ONLINE</p>
        </div>
        <button type="button" className="icon-btn" aria-label="Close chat" onClick={onClose}>
          <svg width="14" height="14" viewBox="0 0 16 16" aria-hidden><path d="M2 2l12 12M14 2L2 14" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" /></svg>
        </button>
      </header>
      <div className="chat-log" aria-live="polite">
        {log.map((m, i) => <p key={i} className={`msg ${m.role === 'user' ? 'msg-me' : 'msg-bot'}`}>{m.content}</p>)}
        {busy && <p className="msg msg-bot typing" aria-label="Chitrangda is typing"><i /><i /><i /></p>}
        <div ref={end} />
      </div>
      {log.length === 1 && (
        <div className="chips">
          {QUICK_PROMPTS.map((q) => <button key={q} type="button" className="chip" onClick={() => void send(q)}>{q}</button>)}
        </div>
      )}
      <form className="chat-form" onSubmit={submit}>
        <label htmlFor="chit-input" className="sr-only">Message Chitrangda</label>
        <input id="chit-input" ref={input} value={draft} onChange={(e) => setDraft(e.target.value)} placeholder="Ask about eras, events, registration…" autoComplete="off" maxLength={300} />
        <button type="submit" className="btn btn-solid" disabled={busy || !draft.trim()}>Send</button>
      </form>
    </motion.section>
  )
}

export default function Chitrangda() {
  const open = useGame((s) => s.chat)
  const visible = useGame((s) => s.phase === 'hub' || s.phase === 'door')
  const fab = useRef<HTMLButtonElement>(null)
  const set = (chat: boolean) => useGame.getState().set({ chat })
  if (!visible) return null
  return (
    <div className="fixed bottom-4 right-4 z-[45] flex flex-col items-end gap-4 sm:bottom-7 sm:right-7">
      <AnimatePresence>{open && <Panel onClose={() => { set(false); fab.current?.focus() }} />}</AnimatePresence>
      <div className="chit-wrap relative">
        <button ref={fab} type="button" className="chit-fab" aria-expanded={open} aria-label={open ? 'Close chat with Chitrangda' : 'Ask Chitrangda'} onClick={() => set(!open)}>
          <img src={AVATAR} alt="" width={60} height={60} />
          <Ring />
          <span className="online" aria-hidden />
        </button>
        {!open && <span className="chit-tip" aria-hidden>Ask Chitrangda</span>}
      </div>
    </div>
  )
}
