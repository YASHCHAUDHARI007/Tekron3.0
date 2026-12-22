import { PerformanceMonitor } from '@react-three/drei'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { Bloom, EffectComposer, ToneMapping, Vignette } from '@react-three/postprocessing'
import { ToneMappingMode } from 'postprocessing'
import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import * as THREE from 'three'
import { ARABIAN_EVENTS, type PalaceId } from '../data/arabianEvents'
import { isHolding, reveal } from '../lab/cinematic'
import { arabianAudio } from '../lib/arabianAudio'
import { useAuth } from '../services/AuthContext'
import { localIntros } from '../services/authService'
import { useApp } from '../store/useApp'
import { PageLoader } from '../ui/Loading'
import ArabianHud from './arabian/ArabianHud'
import Desert, { brazierFires, loadTerrain } from './arabian/Desert'
import Director from './arabian/Director'
import Fires, { type FireSpot } from './arabian/Fire'
import GenieAssistant from './arabian/Genie'
import Landing from './arabian/Landing'
import { pending } from './arabian/materials'
import Palaces, { gates } from './arabian/Palaces'
import Relics from './arabian/Relics'
import { flight, useArabian } from './arabian/stage'
import { veil } from './arabian/tale'

const roadside: FireSpot[] = brazierFires().map((f) => ({ ...f, size: 0.95 }))

function World() {
  const [byPalace, setByPalace] = useState<Partial<Record<PalaceId, FireSpot[]>>>({})
  const onFires = useCallback((id: PalaceId, f: FireSpot[]) => setByPalace((p) => ({ ...p, [id]: f })), [])
  const spots = useMemo(() => [...roadside, ...Object.values(byPalace).flat()], [byPalace])
  return <><Desert /><Palaces onFires={onFires} /><Fires spots={spots} /><Landing /><Relics /></>
}

// Mounts once everything above it has loaded, waits for the textures the materials asked for, then lets the
// Director warm up and start the story.
function Start(story: { known: boolean; warped: boolean }) {
  const [go, setGo] = useState(false)
  useEffect(() => {
    let on = true
    const start = () => { if (on) setGo(true) }
    const cap = setTimeout(start, 20000)
    void loadTerrain().then(() => Promise.all(pending)).then(start, start)
    return () => { on = false; clearTimeout(cap) }
  }, [])
  return go ? <Director {...story} /> : null
}

const at = new THREE.Vector3()
function BeaconDriver({ els }: { els: React.RefObject<(HTMLDivElement | null)[]> }) {
  const { camera, size } = useThree()
  useFrame(() => {
    const { stage, leaving } = useArabian.getState(), on = stage === 'flight' && !leaving
    ARABIAN_EVENTS.forEach((e, i) => {
      const el = els.current[i]
      if (!el) return
      const g = gates[e.id], d = Math.hypot(g.x - flight.x, g.z - flight.z)
      at.set(e.x, g.y + 52, e.z).project(camera)
      const show = on && at.z < 1 && Math.abs(at.x) < 1.05 && at.y > -1 && at.y < 1.6 && d > 48
      el.style.opacity = show ? '1' : '0'
      if (!show) return
      el.style.transform = `translate(${((at.x * 0.5 + 0.5) * size.width).toFixed(1)}px, ${Math.max(132, (0.5 - at.y * 0.5) * size.height).toFixed(1)}px) translate(-50%, -100%)`
      const b = el.lastElementChild!, m = `${Math.round(d)} m`
      if (b.textContent !== m) b.textContent = m
    })
  })
  return null
}

export default function ArabianNightsScene() {
  const ready = useArabian((s) => s.ready)
  const [warped] = useState(isHolding) // came through the portal: the white is already up
  const { user, completeIntro } = useAuth()
  // the lamp ritual is a first-visit story; ?replay=1 tells it again
  const [known] = useState(() => new URLSearchParams(location.search).get('replay') !== '1'
    && [...(user?.completedEraIntros ?? []), ...localIntros()].includes('arabian-nights'))
  const owned = useArabian((s) => s.stage === 'mount' || s.stage === 'flight') // the carpet is theirs
  const [dpr, setDpr] = useState(1.5)
  const beacons = useRef<(HTMLDivElement | null)[]>([])

  useEffect(() => {
    document.title = 'Arabian Nights era — Tekron 3.0'
    arabianAudio.setEnabled(useApp.getState().sound)
    arabianAudio.start()
    const off = useApp.subscribe((s, p) => { if (s.sound !== p.sound) arabianAudio.setEnabled(s.sound) })
    return () => {
      off(); arabianAudio.stop()
      if (useApp.getState().phase === 'return' && !isHolding()) useApp.getState().set({ phase: 'hub' }) // Back pressed during the take-off
    }
  }, [])
  useEffect(() => { if (ready && owned && !known) completeIntro('arabian-nights') }, [ready, owned]) // once per visit
  useEffect(() => { if (ready) reveal(0.55, 'power4.out') }, [ready])

  return (
    <main className="fixed inset-0 z-40 overflow-hidden bg-black" aria-label="Arabian Nights era">
      <h1 className="sr-only">Arabian Nights era, year 0850</h1>
      <Canvas dpr={dpr} shadows="percentage" camera={{ fov: 52, near: 0.08, far: 4200 }} gl={{ antialias: false, powerPreference: 'high-performance' }}
        onCreated={(st) => { st.gl.localClippingEnabled = true; if (import.meta.env.DEV) Object.assign(window, { __ar: st, __ars: useArabian, __arf: flight }) }}>
        <PerformanceMonitor onDecline={() => setDpr((d) => Math.max(1, d - 0.25))} />
        <Suspense fallback={null}><World /><Start known={known} warped={warped} /></Suspense>
        <BeaconDriver els={beacons} />
        <EffectComposer multisampling={2}>
          <Bloom luminanceThreshold={0.92} luminanceSmoothing={0.12} intensity={0.65} mipmapBlur />
          <Vignette offset={0.3} darkness={0.5} />
          <ToneMapping mode={ToneMappingMode.ACES_FILMIC} />
        </EffectComposer>
      </Canvas>
      <div className="ar-beacons" aria-hidden>
        {ARABIAN_EVENTS.map((e, i) => <div key={e.id} className="ar-beacon" ref={(el) => { beacons.current[i] = el }}><span>{e.palace}</span><b /></div>)}
      </div>
      <div className="ar-veil" ref={(el) => { veil.el = el }} />
      {ready && <><ArabianHud /><GenieAssistant /></>}
      {!warped && <div className="ar-cover" data-done={ready || undefined}><PageLoader /></div>}
    </main>
  )
}
