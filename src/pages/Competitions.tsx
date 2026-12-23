import { useEffect, useMemo, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { COMPETITIONS, type Competition, type CompetitionCategory } from '../data/festData'
import { useAuth } from '../services/AuthContext'
import { useApp } from '../store/useApp'
import SubPageLayout from './SubPageLayout'

const CATS: ('All' | CompetitionCategory)[] = ['All', 'Coding', 'Robotics', 'Gaming', 'Music']

export default function Competitions() {
  const [cat, setCat] = useState<(typeof CATS)[number]>('All')
  const [q, setQ] = useState('')
  const [params, setParams] = useSearchParams()
  const open = COMPETITIONS.find((c) => c.id === params.get('c')) ?? null
  const list = useMemo(() => {
    const t = q.trim().toLowerCase()
    return COMPETITIONS.filter((c) => (cat === 'All' || c.category === cat) && (!t || `${c.title} ${c.category} ${c.summary}`.toLowerCase().includes(t)))
  }, [cat, q])

  return (
    <SubPageLayout path="/competitions" eyebrow="Arena & challenges" title="Competitions"
      brief="Hackathons, robot football, drone racing, esports and a battle of the bands. Pick a challenge, read the rulebook and lock in your spot.">
      <div className="flex flex-col gap-7">
      <section aria-label="Filter competitions" className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div className="pg-tabs" role="tablist" aria-label="Category">
          {CATS.map((c) => (
            <button key={c} type="button" role="tab" aria-selected={cat === c} className="pg-tab" onClick={() => setCat(c)}>
              {c} <span className="pg-muted">{c === 'All' ? COMPETITIONS.length : COMPETITIONS.filter((x) => x.category === c).length}</span>
            </button>
          ))}
        </div>
        <label className="md:w-72">
          <span className="sr-only">Search competitions</span>
          <input className="pg-input" type="search" placeholder="Search competitions" value={q} onChange={(e) => setQ(e.target.value)} />
        </label>
      </section>

      <section aria-live="polite" className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {list.map((c) => (
          <button key={`${cat}-${c.id}`} type="button" className="pg-card comp-card" onClick={() => setParams({ c: c.id })}>
            <span className="flex items-center justify-between gap-3">
              <span className="pg-badge">{c.category}</span>
              <span className="pg-muted text-xs">{c.mode}</span>
            </span>
            <span className="comp-title">{c.title}</span>
            <span className="comp-prize">{c.prizePool}<small>Prize pool (2.0)</small></span>
            <span className="comp-summary">{c.summary}</span>
            <span className="comp-meta"><span>{c.teamSize}</span><span>Date {c.date}</span></span>
          </button>
        ))}
        {list.length === 0 && <p className="pg-muted">No competitions match “{q}”. Clear the search or pick another category.</p>}
      </section>
      </div>

      <Dossier c={open} onClose={() => setParams({}, { replace: false })} />
    </SubPageLayout>
  )
}

function Dossier({ c, onClose }: { c: Competition | null; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null)
  const { user, registerForEvent } = useAuth()
  useEffect(() => {
    const d = ref.current!
    if (c && !d.open) d.showModal()
    else if (!c && d.open) d.close()
  }, [c])
  const registered = !!(c && user?.events.some((e) => e.id === `comp-${c.id}`))

  const register = () => {
    if (!c) return
    if (!user) { // Chitrangda signs them in first; the dossier stays one click away
      onClose()
      useApp.getState().set({ chat: true, chatMode: 'login' })
      return
    }
    void registerForEvent({ id: `comp-${c.id}`, eventName: c.title, category: c.category })
  }

  return (
    <dialog ref={ref} className="pg-dialog" aria-labelledby="comp-h" onClose={() => c && onClose()} onClick={(e) => e.target === e.currentTarget && ref.current?.close()}>
      {c && (
        <div className="comp-dossier">
          <button type="button" className="icon-btn comp-close" aria-label="Close" onClick={() => ref.current?.close()}>
            <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden><path d="M2 2l12 12M14 2L2 14" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /></svg>
          </button>
          <p className="pg-eyebrow">Competition dossier // {c.category}</p>
          <h2 id="comp-h" className="comp-dossier-title">{c.title}</h2>
          <div className="flex flex-wrap gap-2">
            <span className="pg-badge pg-badge-solid">{c.prizePool} pool</span>
            <span className="pg-badge">{c.teamSize}</span>
            <span className="pg-badge">{c.mode}</span>
            <span className="pg-badge">Date {c.date}</span>
          </div>
          <p className="pg-text">{c.summary}</p>
          {c.sections.map((s) => (
            <section key={s.title}>
              <h3 className="comp-sec">{s.title}</h3>
              <ul className="comp-list">{s.items.map((i) => <li key={i}>{i}</li>)}</ul>
            </section>
          ))}
          {c.contacts.length > 0 && (
            <section>
              <h3 className="comp-sec">Point of contact (Tekron 2.0)</h3>
              <ul className="comp-list">{c.contacts.map((p) => <li key={p.phone}>{p.name}, <a href={`tel:${p.phone.replace(/\s/g, '')}`}>{p.phone}</a></li>)}</ul>
            </section>
          )}
          <div className="comp-cta">
            <button type="button" className="btn btn-solid" disabled={registered} onClick={register}>
              {registered ? 'Registered ✓' : user ? 'Register for competition' : 'Log in to register'}
            </button>
            <p className="pg-muted text-sm">
              {registered ? 'It is on your crew dossier. Open your profile from the avatar at the top right.'
                : user ? 'Adds it to your crew dossier. Team details are collected when Tekron 3.0 registration opens.'
                  : 'Chitrangda will sign you in or set up a crew account first.'}
            </p>
          </div>
        </div>
      )}
    </dialog>
  )
}
