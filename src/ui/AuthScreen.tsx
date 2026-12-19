import { useState, type FormEvent } from 'react'
import { api } from '../lib/api'
import { useGame } from '../store/useGame'

// Functional Phase-1 form; restyled in Phase 2.
export default function AuthScreen() {
  const signedIn = useGame((s) => s.signedIn)
  const [mode, setMode] = useState<'signup' | 'signin'>('signup')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const f = Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>
    setBusy(true)
    setError('')
    try {
      const user =
        mode === 'signup'
          ? await api.signUp({ name: f.name, age: Number(f.age), college: f.college, email: f.email, password: f.password })
          : await api.signIn({ email: f.email, password: f.password })
      await signedIn(user)
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setBusy(false)
    }
  }

  const input = 'w-full rounded-lg border border-white/15 bg-white/5 px-3 py-2 outline-none focus:border-white/50'
  return (
    <div className="fixed inset-0 grid place-items-center bg-black/50 p-4">
      <form onSubmit={submit} className="w-full max-w-sm space-y-3 rounded-2xl border border-white/10 bg-black/60 p-6">
        <h1 className="text-2xl font-semibold">Tekron 3.0</h1>
        <div className="flex gap-2 text-sm">
          {(['signup', 'signin'] as const).map((m) => (
            <button key={m} type="button" onClick={() => setMode(m)} className={mode === m ? 'underline' : 'text-white/50'}>
              {m === 'signup' ? 'Sign up' : 'Sign in'}
            </button>
          ))}
        </div>
        {mode === 'signup' && (
          <>
            <input className={input} name="name" placeholder="Full name" required maxLength={80} autoComplete="name" />
            <input className={input} name="age" type="number" placeholder="Age" required min={10} max={100} />
            <input className={input} name="college" placeholder="College name" required maxLength={120} />
          </>
        )}
        <input className={input} name="email" type="email" placeholder="Email" required autoComplete="email" />
        <input className={input} name="password" type="password" placeholder="Password" required minLength={6} maxLength={72}
          autoComplete={mode === 'signup' ? 'new-password' : 'current-password'} />
        {error && <p role="alert" className="text-sm text-rose-300">{error}</p>}
        <button disabled={busy} className="w-full rounded-lg bg-white py-2 font-medium text-black disabled:opacity-50">
          {busy ? '…' : mode === 'signup' ? 'Create account' : 'Sign in'}
        </button>
      </form>
    </div>
  )
}
