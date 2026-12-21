import { useEffect, useState, type ReactNode } from 'react'
import { Link, NavLink } from 'react-router-dom'
import AuthButton from '../ui/AuthButton'
import SoundButton from '../ui/SoundButton'
import { MODULES } from './modules'
import '../styles/pages.css'

// Shell for the six module pages: sticky console bar, page hero, body. The 3D lab waits, paused, underneath.
export default function SubPageLayout({ path, eyebrow, title, brief, children }: {
  path: string; eyebrow: string; title: string; brief: string; children: ReactNode
}) {
  const [menu, setMenu] = useState(false)
  const n = MODULES.find((m) => m.path === path)!.n
  useEffect(() => { document.title = `${title} · Tekron 3.0` }, [title])

  return (
    <div className="pg" id="page-top">
      <div className="pg-bg" aria-hidden />
      <header className="pg-bar">
        <div className="pg-bar-l">
          <Link to="/" className="pg-brand" aria-label="Tekron 3.0 Time Lab">
            <span className="pg-emblem"><img src="/images/tekron-emblem-core.png" alt="" width={34} height={34} /></span>
            <span className="pg-word">TEKRON 3.0</span>
          </Link>
          <Link to="/" className="btn pg-back" aria-label="Back to the Time Lab"><span aria-hidden>←</span><span className="pg-back-t">Time Lab</span></Link>
        </div>
        <nav className="pg-nav" aria-label="Modules">
          {MODULES.map((m) => (
            <NavLink key={m.path} to={m.path} className="pg-link"><span className="pg-link-n">{m.n}</span>{m.label}</NavLink>
          ))}
        </nav>
        <div className="pg-bar-r">
          <AuthButton />
          <SoundButton />
          <button type="button" className="icon-btn pg-menu" aria-expanded={menu} aria-controls="pg-drawer" aria-label="Modules menu" onClick={() => setMenu(!menu)}>
            <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden><path d={menu ? 'M4 4l10 10M14 4L4 14' : 'M2 5h14M2 9h14M2 13h14'} stroke="currentColor" strokeWidth="1.6" /></svg>
          </button>
        </div>
      </header>
      {menu && (
        <nav id="pg-drawer" className="pg-drawer" aria-label="Modules">
          {MODULES.map((m) => (
            <NavLink key={m.path} to={m.path} className="pg-drawer-link" onClick={() => setMenu(false)}>
              <span className="pg-link-n">{m.n}</span>{m.label}<span className="pg-drawer-sub">{m.sub}</span>
            </NavLink>
          ))}
        </nav>
      )}

      <section className="pg-hero">
        <p className="pg-eyebrow">{n} // {eyebrow}</p>
        <h1 className="pg-title">{title}</h1>
        <p className="pg-brief">{brief}</p>
      </section>

      <div className="pg-body">{children}</div>

      <footer className="pg-foot">
        <p>Details on this page are from Tekron 2.0 and will be updated as Tekron 3.0 is confirmed.</p>
        <p>Made by humans of <strong>NST-SDC</strong></p>
      </footer>
    </div>
  )
}
