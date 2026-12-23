import { AnimatePresence } from 'framer-motion'
import { useEffect, useRef } from 'react'
import { Stage, type Guide } from '../../chitrangda/Chitrangda'
import { ARABIAN_EVENTS } from '../../data/arabianEvents'
import { GENIE_QUICK, GENIE_REPLAY, genieBriefing, genieGreeting } from '../../data/genieKnowledge'
import { reducedMotion } from '../../lab/rig'
import { firstName } from '../../services/authService'
import { askGenie } from '../../services/genieService'
import { useApp } from '../../store/useApp'
import { actions, useArabian } from './stage'
import '../../styles/arabian.css'

const SPRITE = '/images/genie-sprite.png'
new Image().src = SPRITE // in the cache before he is called
const close = () => useArabian.setState({ open: false })

const CHAT: Guide = {
  name: 'THE GENIE', person: 'the Genie', skin: 'ar-genie', tag: 'DJINN // 0850 ERA GUIDE',
  figure: { src: SPRITE, width: 161, height: 262 },
  placeholder: 'Ask about palaces, the carpet…', prompts: [...GENIE_QUICK, GENIE_REPLAY], pinned: true,
  greet: (user) => genieGreeting(user && firstName(user)),
  ask: askGenie,
  command: (q) => {
    if (/\breplay\b/i.test(q)) { actions.replay(); return 'done' }
    if (/\bteleport\b/i.test(q)) return ARABIAN_EVENTS.map((e) => ({ label: e.palace, run: () => { actions.teleport(e.id); close() } }))
    return null
  },
  voyage: {
    launch: (place) => `As you wish. The starship will carry you to the ${place}.`,
    choose: 'As you wish. Back to the lab, where you may choose your era.',
    home: 'As you wish. The starship will carry you home to the Time Lab.',
    here: (place) => `You already stand in the ${place}, traveller.`,
  },
  cancelled: 'As you wish. Ask me anything about this era or Tekron 3.0.',
  back: 'BACK TO THE CARPET',
}
// Fresh from the lamp: he welcomes the traveller, hands over the carpet, and stays until it is mounted.
const BRIEFING: Guide = {
  ...CHAT, skin: 'ar-genie ar-emerge', prompts: GENIE_QUICK.slice(0, 2), command: undefined, delay: 1150,
  greet: (user) => genieBriefing(user && firstName(user)),
  greeted: () => useArabian.setState({ granted: true }),
  // an arc into the launcher's corner: .ar-emerge puts the transform origin at the launcher's centre
  exit: reducedMotion() ? { opacity: 0 } : { scale: 0.1, y: [0, -90, 0], opacity: [1, 1, 0], filter: ['brightness(1)', 'brightness(2.4)'], transition: { duration: 0.95, ease: [0.5, 0, 0.6, 1], y: { duration: 0.95, ease: ['easeOut', 'easeIn'] }, opacity: { duration: 0.95, times: [0, 0.8, 1] } } },
  cta: { label: 'Mount flying carpet', run: () => actions.dialogueDone() },
}

function Ring() {
  return (
    <svg viewBox="0 0 74 74" aria-hidden focusable="false">
      <circle cx="37" cy="37" r="35.5" strokeWidth="1.2" />
      <g className="dial">
        {Array.from({ length: 48 }, (_, i) => {
          const a = (i / 48) * Math.PI * 2, r0 = i % 6 ? 33.5 : 31.5
          return <line key={i} x1={37 + Math.sin(a) * r0} y1={37 - Math.cos(a) * r0} x2={37 + Math.sin(a) * 35} y2={37 - Math.cos(a) * 35} strokeWidth={i % 6 ? 0.4 : 1.1} />
        })}
      </g>
    </svg>
  )
}

export default function GenieAssistant() {
  const docked = useArabian((s) => s.docked)
  const open = useArabian((s) => s.open)
  const briefing = useArabian((s) => s.speaking)
  const flying = useArabian((s) => s.stage === 'flight' && !s.leaving)
  const fab = useRef<HTMLButtonElement>(null)

  // once he is out of the lamp he also runs LOGIN and REGISTER here; before that Chitrangda still does
  useEffect(() => useApp.subscribe((s, p) => {
    const { docked, speaking, leaving } = useArabian.getState()
    if (s.chat && !p.chat && (docked || speaking) && !leaving) { useApp.getState().set({ chat: false }); if (!speaking) useArabian.setState({ open: true }) }
    if (s.profile && !p.profile) close()
  }), [])

  return (
    <>
      <AnimatePresence>
        {briefing && <Stage key="briefing" guide={BRIEFING} onClose={() => actions.dialogueDone()} />}
        {open && docked && <Stage key="chat" guide={CHAT} onClose={() => { close(); useApp.getState().set({ chatMode: 'chat' }); requestAnimationFrame(() => fab.current?.focus()) }} />}
      </AnimatePresence>
      {docked && (
        <div className="chit-wrap ar-fab-wrap fixed bottom-4 right-4 sm:bottom-7 sm:right-7" data-hidden={open || undefined} data-leaving={!flying || undefined} inert={open || !flying}>
          <button ref={fab} type="button" className="chit-fab ar-fab" aria-expanded={open} aria-label="Talk to the Genie" onClick={() => useArabian.setState({ open: true })}>
            <img src="/images/genie-avatar.png" alt="" width={60} height={60} />
            <Ring />
            <span className="online" aria-hidden />
          </button>
          <span className="chit-tip" aria-hidden>Talk to the Genie</span>
        </div>
      )}
    </>
  )
}
