import { useEffect, useState } from 'react'
import { useApp } from '../store/useApp'
import EmblemMark from './EmblemMark'
import { setFaviconState } from '../lib/favicon'

// Startup loader: the emblem draws itself out of black and dissolves back into black, one 1.5 s cycle at a time.
// It only ever leaves at the end of a cycle (the screen is empty then), once the 3D scene reports ready.
const MAX_WAIT = 8000 // never hold the page longer than this, even if an asset stalls

export default function Preloader() {
  const ready = useApp((s) => s.ready)
  const [state, setState] = useState<'run' | 'out' | 'gone'>('run')
  const reduced = typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches
  // reduced motion: no drawing cycle to wait for, so leave as soon as the scene is ready
  const out = state === 'out' || (reduced && ready)
  useEffect(() => {
    const id = setTimeout(() => setState((s) => (s === 'run' ? 'out' : s)), MAX_WAIT)
    return () => clearTimeout(id)
  }, [])

  const showing = state !== 'gone'
  useEffect(() => {
    setFaviconState({ loading: showing })
    return () => setFaviconState({ loading: false })
  }, [showing])

  if (!showing) return null
  return (
    <div
      className="preloader" data-out={out || undefined} role="status" aria-label="Loading the Time Lab"
      onTransitionEnd={(e) => { if (e.target === e.currentTarget && out) setState('gone') }}
    >
      <EmblemMark
        // fires as each cycle ends on an empty frame: the only point the loader may leave
        onAnimationIteration={(e) => { if (e.animationName === 'pl-cycle' && useApp.getState().ready) setState('out') }}
      />
    </div>
  )
}
