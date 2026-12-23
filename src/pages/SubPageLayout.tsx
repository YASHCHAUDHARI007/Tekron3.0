import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { Link, NavLink } from 'react-router-dom'
import AuthButton from '../ui/AuthButton'
import SoundButton from '../ui/SoundButton'
import { MODULES } from './modules'
import '../styles/pages.css'

const REVEAL = '.pg-h2, .pg-card, .pg-tabs, .about-intro, .contact-general, .contact-form, .contact-map, .hosp-stalls li, .hosp-steps li, .hosp-travel tbody tr'

// Page blocks rise into place as they scroll into view, one after another. Runs on every render because filters mount new
// cards; blocks already marked are left alone.
function useReveal() {
  const root = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const fresh = [...root.current!.querySelectorAll<HTMLElement>(REVEAL)].filter((el) => el.dataset.reveal === undefined)
    if (!fresh.length) return
    const io = new IntersectionObserver((entries) => {
      entries.filter((e) => e.isIntersecting).forEach(({ target }, i) => {
        const el = target as HTMLElement
        el.style.setProperty('--i', String(Math.min(i, 8)))
        el.dataset.reveal = 'in'
        io.unobserve(el)
      })
    }, { root: root.current, rootMargin: '0px 0px -6% 0px' })
    fresh.forEach((el) => { el.dataset.reveal = ''; io.observe(el) })
  })
  return root
}

// Shell for the six module pages: sticky console bar, page hero, body. The 3D lab waits, paused, underneath.
export default function SubPageLayout({ path, eyebrow, title, brief, children }: {
  path: string; eyebrow: string; title: string; brief: string; children: ReactNode
}) {
  const [menu, setMenu] = useState(false)
  const root = useReveal()
  const n = MODULES.find((m) => m.path === path)!.n
  useEffect(() => { document.title = `${title} · Tekron 3.0` }, [title])

  return (
    <div ref={root} className="pg" id="page-top">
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
            <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden><g stroke="currentColor" strokeWidth="1.6"><path d="M2 5h14" /><path d="M2 9h14" /><path d="M2 13h14" /></g></svg>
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
