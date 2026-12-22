import { Suspense, lazy, useEffect, useState } from 'react'
import { Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom'
import { isHolding, land, reset, route, settleLab, skip, type HomeState } from './lab/cinematic'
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
const ArabianNights = lazy(() => import('./scenes/ArabianNightsScene'))
const EraPlaceholder = lazy(() => import('./scenes/EraPlaceholder'))

export default function App() {
  const ready = useApp((s) => s.ready)
  const returning = useApp((s) => s.phase === 'return')
  const { pathname, state } = useLocation()
  const home = pathname === '/'
  const navigate = useNavigate()
  useEffect(() => { route.go = (path, state) => void navigate(path, { state }) }, [navigate])
  // The emblem preloader covers the lab until it is drawing: at startup, or later if a visitor who landed on a
  // module page heads to the lab before it finished loading. Module pages themselves never wait for the lab. Coming home from an
  // era has its own cover: the white.
  const [preload, setPreload] = useState(home)
  if (home && !ready && !preload && !returning) setPreload(true)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const { phase } = useApp.getState()
      if (e.key === 'Escape' && (phase === 'warp' || (phase === 'return' && location.pathname === '/'))) skip()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])
  useEffect(() => {
    if (!home) {
      if (useApp.getState().phase === 'return' && !isHolding()) reset() // Back pressed halfway through the landing
      return
    }
    document.title = 'Tekron 3.0 — A Journey Through Time'
    const from = state as HomeState | null
    if (from?.returnFromEra) navigate('/', { replace: true, state: null }) // so a refresh never replays it
    if (from?.returnFromEra && isHolding()) land(from.skipped)
    else settleLab()
    // eslint-disable-next-line react-hooks/exhaustive-deps -- runs on arriving at or leaving the lab, with the state it came with
  }, [home])
  return (
    <main className="fixed inset-0 overflow-hidden bg-ink">
      {/* The lab stays mounted under the module pages but stops drawing, so returning to it is instant. */}
      <div className="absolute inset-0" inert={!home}>
        <Suspense fallback={null}>
          <Lab frameloop={home ? 'always' : 'never'} />
        </Suspense>
      </div>
      {/* Hidden, not unmounted, so coming back is instant. */}
      <div style={{ display: home ? undefined : 'none' }}>
        <div className="vignette pointer-events-none absolute inset-0" />
        <Navigation />
        <EraSelect />
        <Hud />
      </div>
      <Arrival />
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
          <Route path="/era/arabian-nights" element={<ArabianNights />} />
          <Route path="/era/retro" element={<EraPlaceholder era="retro" />} />
          <Route path="/era/dystopian" element={<EraPlaceholder era="future" />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </Suspense>
      <Profile />
      <Chitrangda launcher={pathname !== '/era/arabian-nights'} />
      {preload && <Preloader />}
    </main>
  )
}
