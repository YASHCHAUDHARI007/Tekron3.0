import { Suspense, lazy, useEffect, useState } from 'react'
import { Navigate, Route, Routes, useLocation } from 'react-router-dom'
import { skip } from './lab/cinematic'
import Chitrangda from './chitrangda/Chitrangda'
import EraSelect from './ui/EraSelect'
import Hud from './ui/Hud'
import Navigation from './ui/Navigation'
import Arrival from './ui/Arrival'
import Preloader from './ui/Preloader'
import Profile from './ui/Profile'
import { PageLoader } from './ui/Loading'
import { useApp } from './store/useApp'

const Lab = lazy(() => import('./lab/Lab'))
const Competitions = lazy(() => import('./pages/Competitions'))
const Gallery = lazy(() => import('./pages/Gallery'))
const About = lazy(() => import('./pages/About'))
const Sponsors = lazy(() => import('./pages/Sponsors'))
const Contact = lazy(() => import('./pages/Contact'))
const Hospitality = lazy(() => import('./pages/Hospitality'))

export default function App() {
  const phase = useApp((s) => s.phase)
  const ready = useApp((s) => s.ready)
  const home = useLocation().pathname === '/'
  // The emblem preloader covers the lab until it is drawing: at startup, or later if a visitor who landed on a
  // module page heads to the lab before it finished loading. Module pages themselves never wait for the lab.
  const [preload, setPreload] = useState(home)
  if (home && !ready && !preload) setPreload(true)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape' && useApp.getState().phase === 'warp') skip() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])
  useEffect(() => { if (home) document.title = 'Tekron 3.0 — A Journey Through Time' }, [home])
  return (
    <main className="fixed inset-0 overflow-hidden bg-ink">
      {/* The lab stays mounted under the module pages but stops drawing, so returning to it is instant. */}
      <div className="absolute inset-0" inert={!home}>
        <Suspense fallback={null}>
          <Lab frameloop={!home || phase === 'arrival' ? 'never' : 'always'} />
        </Suspense>
      </div>
      {/* Hidden, not unmounted: the cutscene keeps references to these overlays. */}
      <div style={{ display: home ? undefined : 'none' }}>
        <div className="vignette pointer-events-none absolute inset-0" />
        <Navigation />
        <EraSelect />
        <Arrival />
        <Hud />
      </div>
      <Suspense fallback={<PageLoader />}>
        <Routes>
          <Route path="/" element={null} />
          <Route path="/competitions" element={<Competitions />} />
          <Route path="/competition" element={<Navigate to="/competitions" replace />} />
          <Route path="/gallery" element={<Gallery />} />
          <Route path="/about" element={<About />} />
          <Route path="/sponsors" element={<Sponsors />} />
          <Route path="/contact" element={<Contact />} />
          <Route path="/hospitality" element={<Hospitality />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </Suspense>
      <Profile />
      <Chitrangda />
      {preload && <Preloader />}
    </main>
  )
}
