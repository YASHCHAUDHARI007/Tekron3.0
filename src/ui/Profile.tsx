import { useEffect, useRef } from 'react'
import { useNavigate } from 'react-router-dom'
import { zoom } from '../lab/cinematic'
import { useAuth } from '../services/AuthContext'
import { AVATARS, type TekronUser } from '../services/authService'
import { useApp } from '../store/useApp'

const date = (iso: string) => new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })

// Crew profile: identity, avatar switch and the events dossier. Native dialog.
export default function Profile() {
  const open = useApp((s) => s.profile)
  const { user, setAvatar, logout } = useAuth()
  const ref = useRef<HTMLDialogElement>(null)
  const show = open && !!user
  useEffect(() => {
    const d = ref.current!
    if (show && !d.open) d.showModal()
    else if (!show && d.open) d.close()
  }, [show])
  const navigate = useNavigate()
  const close = () => ref.current?.close()
  const explore = () => { close(); navigate('/'); zoom(1); useApp.getState().set({ phase: 'era' }) }

  return (
    <dialog ref={ref} className="profile" aria-labelledby="profile-name" onClose={() => useApp.getState().set({ profile: false })}
      onClick={(e) => e.target === e.currentTarget && close()}>
      {user && (
        <div className="profile-body">
          <button type="button" className="icon-btn profile-close" aria-label="Close profile" onClick={close}>
            <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden><path d="M2 2l12 12M14 2L2 14" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /></svg>
          </button>

          <header className="profile-head">
            <div className="profile-portrait"><img className="pixel" src={AVATARS[user.avatar].src} alt={AVATARS[user.avatar].label} width={112} height={112} /></div>
            <div className="min-w-0">
              <p className="profile-kicker">Crew dossier · {user.id}</p>
              <h2 id="profile-name" className="profile-name">{user.fullName}</h2>
              <p className="profile-handle">@{user.username}</p>
            </div>
          </header>

          <dl className="profile-facts">
            <div><dt>Email</dt><dd>{user.email}</dd></div>
            <div><dt>College</dt><dd>{user.college}</dd></div>
            <div><dt>Crew ID</dt><dd className="font-mono">{user.id}</dd></div>
            <div><dt>Joined</dt><dd>{date(user.joinedAt)}</dd></div>
          </dl>

          <section aria-labelledby="profile-avatar-h">
            <h3 id="profile-avatar-h" className="profile-h">Chrononaut avatar</h3>
            <div className="profile-avatars">
              {(Object.keys(AVATARS) as TekronUser['avatar'][]).map((a) => (
                <button key={a} type="button" className="avatar-card" aria-pressed={user.avatar === a} onClick={() => void setAvatar(a)}>
                  <img className="pixel" src={AVATARS[a].src} alt="" width={72} height={72} />
                  <span>{AVATARS[a].label}</span>
                </button>
              ))}
            </div>
          </section>

          <section aria-labelledby="profile-events-h">
            <h3 id="profile-events-h" className="profile-h">Events dossier</h3>
            {user.events.length === 0 ? (
              <div className="profile-empty">
                <p>No events on your dossier yet. Register for a competition or an era event and it shows here with its result.</p>
                <button type="button" className="btn" onClick={explore}>Explore events</button>
              </div>
            ) : (
              <ul className="profile-events">
                {user.events.map((e) => (
                  <li key={e.id}>
                    <div className="min-w-0">
                      <p className="ev-name">{e.eventName}</p>
                      <p className="ev-meta">{[e.era && `${e.era} · ${e.eraLabel}`, e.category, e.teamName && `Team ${e.teamName}`].filter(Boolean).join(' · ')}</p>
                    </div>
                    <div className="ev-right">
                      <span className={`ev-status ev-${e.status.toLowerCase()}`}>{e.status}</span>
                      <span className="ev-result">{e.result}</span>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <footer className="profile-foot">
            <button type="button" className="btn" onClick={close}>Back to the lab</button>
            <button type="button" className="btn" onClick={() => { logout(); close() }}>Log out</button>
          </footer>
        </div>
      )}
    </dialog>
  )
}
