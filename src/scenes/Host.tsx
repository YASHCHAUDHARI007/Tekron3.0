import { useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { api, ApiError } from '../lib/api'
import { useGame } from '../store/useGame'
import Backdrop from '../art/Backdrop'
import Chitrangda from '../art/Chitrangda'
import DialogueBox, { AskForm, ChoiceList } from '../ui/DialogueBox'

type Node =
  | { t: 'say'; text: string; next?: () => void }
  | { t: 'choice'; text: string; options: { label: string; run: () => void; quiet?: boolean }[] }
  | { t: 'ask'; text: string; label: string; type: string; autoComplete?: string; inputMode?: 'numeric' | 'email' | 'text'; initial?: string; error?: string | null; check: (v: string) => string | null; done: (v: string) => void }

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
type Form = { name: string; age: number; college: string; email: string; password: string }

const PANELS = {
  sponsors: { title: 'Sponsors', body: "We haven't announced our sponsors yet. Once partners are confirmed they'll be listed here." },
  team: { title: 'Team', body: "The crew page isn't ready yet. Names and roles will appear here once the Tekron 3.0 team is finalised." },
}

export default function Host() {
  const user = useGame((s) => s.user)
  const welcomed = useGame((s) => s.welcomed)
  const [node, setNode] = useState<Node | null>(null)
  const [panel, setPanel] = useState<keyof typeof PANELS | null>(null)
  const form = useRef<Partial<Form>>({})

  const first = (n: string) => n.trim().split(/\s+/)[0] ?? n

  const menu = (name: string, text?: string) =>
    setNode({
      t: 'choice',
      text: text ?? `Where to, ${name}? The time machine is fuelled and ready when you are.`,
      options: [
        { label: 'Time machine', run: () => useGame.getState().go('machine') },
        { label: 'Sponsors', run: () => setPanel('sponsors'), quiet: true },
        { label: 'Team', run: () => setPanel('team'), quiet: true },
        { label: 'Sign out', run: () => void useGame.getState().signOut().then(start), quiet: true },
      ],
    })

  function start() {
    form.current = {}
    setNode({
      t: 'say',
      text: "Hey, welcome to Tekron 3.0! I'm Chitrangda and I run the crew at Newton School of Technology, ADYPU Pune. This year our fest travels through time.",
      next: () =>
        setNode({
          t: 'choice',
          text: "Before we board, I'll need a few details for your pass. Is this your first time here?",
          options: [
            { label: "I'm new here", run: () => askName() },
            { label: 'I already have an account', run: () => askSignInEmail() },
          ],
        }),
    })
  }

  const askName = () =>
    setNode({
      t: 'ask', text: 'Great! First, what should I put on your pass? Your full name, please.', label: 'Full name', type: 'text', autoComplete: 'name', initial: form.current.name,
      check: (v) => (v.trim().split(/\s+/).length < 2 || v.trim().length < 3 ? 'I need your first and last name, like "Asha Rao".' : v.trim().length > 80 ? 'That one is a bit long. Keep it under 80 characters.' : null),
      done: (v) => { form.current.name = v.trim(); askAge() },
    })
  const askAge = () =>
    setNode({
      t: 'ask', text: `Nice to meet you, ${first(form.current.name!)}. How old are you?`, label: 'Age', type: 'text', inputMode: 'numeric', autoComplete: 'off', initial: form.current.age?.toString(),
      check: (v) => { const n = Number(v); return !/^\d+$/.test(v.trim()) || n < 10 || n > 100 ? 'Enter your age as a number between 10 and 100.' : null },
      done: (v) => { form.current.age = Number(v); askCollege() },
    })
  const askCollege = () =>
    setNode({
      t: 'ask', text: 'Which college are you from?', label: 'College', type: 'text', autoComplete: 'organization', initial: form.current.college,
      check: (v) => (v.trim().length < 2 ? 'Tell me your college name so I can put it on the pass.' : v.trim().length > 120 ? 'Keep the college name under 120 characters.' : null),
      done: (v) => { form.current.college = v.trim(); askEmail() },
    })
  const askEmail = (text = "What's your email? It's how you'll sign in next time.") =>
    setNode({
      t: 'ask', text, label: 'Email', type: 'email', inputMode: 'email', autoComplete: 'email', initial: form.current.email,
      check: (v) => (!EMAIL.test(v.trim()) ? 'That email looks off. It should look like name@college.edu.' : null),
      done: (v) => { form.current.email = v.trim().toLowerCase(); form.current.password ? create() : askPassword() },
    })
  const askPassword = () =>
    setNode({
      t: 'ask', text: 'Last one. Pick a password, at least 8 characters. I will not show it on screen.', label: 'Password', type: 'password', autoComplete: 'new-password',
      check: (v) => (v.length < 8 ? 'Make it at least 8 characters.' : v.length > 72 ? 'Keep it to 72 characters or fewer.' : null),
      done: (v) => { form.current.password = v; create() },
    })

  async function create() {
    setNode({ t: 'say', text: 'Printing your pass…' })
    try {
      const u = await api.signUp(form.current as Form)
      form.current = {}
      useGame.getState().signedIn(u)
      setNode({ t: 'say', text: `You're in, ${first(u.name)}! Your pass is ready.`, next: () => menu(first(u.name)) })
    } catch (e) {
      const err = e as ApiError
      if (err.status === 409)
        setNode({
          t: 'choice', text: 'There is already an account with that email. Want to sign in instead?',
          options: [
            { label: 'Sign in instead', run: () => askSignInEmail(form.current.email) },
            { label: 'Use a different email', run: () => { form.current.email = ''; askEmail('No problem. Which email should I use?') }, quiet: true },
          ],
        })
      else if (err.status === 0)
        setNode({ t: 'choice', text: "I can't reach the Tekron server right now. Check your connection and we'll try again.", options: [{ label: 'Try again', run: () => void create() }] })
      else
        setNode({ t: 'choice', text: `The server said: ${err.message}. Let's fix that.`, options: [{ label: 'Start over', run: () => { form.current = {}; askName() } }] })
    }
  }

  const askSignInEmail = (initial?: string) =>
    setNode({
      t: 'ask', text: 'Welcome back! What email did you sign up with?', label: 'Email', type: 'email', inputMode: 'email', autoComplete: 'username', initial,
      check: (v) => (!EMAIL.test(v.trim()) ? 'That email looks off. It should look like name@college.edu.' : null),
      done: (v) => askSignInPassword(v.trim().toLowerCase()),
    })
  const askSignInPassword = (email: string) =>
    setNode({
      t: 'ask', text: 'And your password?', label: 'Password', type: 'password', autoComplete: 'current-password',
      check: (v) => (v ? null : 'Enter your password.'),
      done: (pw) => void signIn(email, pw),
    })
  async function signIn(email: string, password: string) {
    setNode({ t: 'say', text: 'Checking your pass…' })
    try {
      const u = await api.signIn({ email, password })
      useGame.getState().signedIn(u)
      setNode({ t: 'say', text: `Welcome back, ${first(u.name)}!`, next: () => menu(first(u.name)) })
    } catch (e) {
      const err = e as ApiError
      const text = err.status === 0 ? "I can't reach the Tekron server right now. Check your connection and try again." : err.status === 401 ? "That email and password don't match. Try again, or create a new account." : err.message
      setNode({
        t: 'choice', text,
        options: [
          { label: 'Try again', run: () => askSignInEmail(email) },
          { label: 'Create an account', run: () => askName(), quiet: true },
        ],
      })
    }
  }

  useEffect(() => {
    if (user && !welcomed) setNode({ t: 'say', text: `Welcome back, ${first(user.name)}!`, next: () => menu(first(user.name)) })
    else if (user) menu(first(user.name), `Back in 2027, ${first(user.name)}. Where to next?`)
    else start()
    // run once on mount: later transitions are driven by the node callbacks
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    if (!panel) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setPanel(null)
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [panel])

  const ask = node?.t === 'ask' ? node : null
  const [err, setErr] = useState<string | null>(null)
  useEffect(() => setErr(null), [node])

  return (
    <div className="absolute inset-0">
      <Backdrop />
      <h1 className="absolute left-4 top-3 font-display text-3xl font-semibold tracking-wide text-paper sm:left-6 sm:text-4xl">
        Tekron <span className="text-brass">3.0</span>
      </h1>
      <motion.div
        initial={{ x: 30, opacity: 0 }}
        animate={{ x: 0, opacity: 1 }}
        transition={{ duration: 0.8, ease: [0.2, 0.7, 0.2, 1] }}
        className="pointer-events-none absolute bottom-0 left-1/2 aspect-[360/760] h-[min(86dvh,175vw)] -translate-x-1/2 sm:-translate-x-[95%]"
      >
        <Chitrangda className="h-full w-full" />
      </motion.div>
      <div className="absolute inset-x-0 bottom-0 z-10 px-3 pb-3 sm:px-6 sm:pb-6">
        {node && (
          <DialogueBox
            key={JSON.stringify([node.t, node.text, ask?.label])}
            speaker="Chitrangda"
            text={node.text}
            advance={node.t === 'say' ? node.next : undefined}
          >
            {node.t === 'choice' && <ChoiceList options={node.options} />}
            {ask && (
              <AskForm
                label={ask.label}
                type={ask.type}
                autoComplete={ask.autoComplete}
                inputMode={ask.inputMode}
                initial={ask.initial}
                error={err}
                onSubmit={(v) => {
                  const m = ask.check(v)
                  if (m) setErr(m)
                  else ask.done(v)
                }}
              />
            )}
          </DialogueBox>
        )}
      </div>
      <AnimatePresence>
        {panel && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="absolute inset-0 z-20 grid place-items-center bg-ink/70 p-4 backdrop-blur-sm"
            onClick={() => setPanel(null)}
          >
            <motion.div
              role="dialog"
              aria-modal="true"
              aria-labelledby="panel-h"
              initial={{ y: 24, scale: 0.97 }}
              animate={{ y: 0, scale: 1 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-md border-2 border-brass bg-ink-2 p-6"
            >
              <p className="font-display text-lg text-signal">Coming soon</p>
              <h2 id="panel-h" className="font-display text-5xl font-semibold text-paper">{PANELS[panel].title}</h2>
              <p className="mt-3 text-lg text-mute">{PANELS[panel].body}</p>
              <button autoFocus type="button" onClick={() => setPanel(null)} className="mt-5 min-h-11 cursor-pointer border-2 border-brass bg-brass px-6 font-display text-xl font-semibold text-ink hover:bg-[#ffd36e]">
                Back to Chitrangda
              </button>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}
