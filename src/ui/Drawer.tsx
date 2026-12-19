import { useEffect, useRef } from 'react'
import { useGame, type Drawer } from '../store/useGame'

const COPY: Record<Drawer, string> = {
  COMPETITIONS: 'The competition list is not published yet. Check back here once the Tekron 3.0 schedule is confirmed.',
  GALLERY: 'Photos and videos from past Tekron fests will live here. Nothing is uploaded yet.',
  ABOUT: 'The story of Tekron and the team behind it is still being written. This module is coming soon.',
  SPONSORS: 'Our sponsor wall is not open yet. Partners will be listed here as they are confirmed.',
  CONTACT: 'Contact details are not published yet. This module is coming soon.',
  HOSPITALITY: 'Travel and stay information for visiting teams will appear here. It is not available yet.',
}

export default function DrawerHost() {
  const drawer = useGame((s) => s.drawer)
  const last = useRef<Drawer>('ABOUT')
  const ref = useRef<HTMLDialogElement>(null)
  if (drawer) last.current = drawer
  useEffect(() => {
    const d = ref.current!
    if (drawer && !d.open) d.showModal()
    else if (!drawer && d.open) d.close()
  }, [drawer])
  const shown = last.current
  return (
    <dialog
      ref={ref}
      className="drawer"
      aria-labelledby="drawer-title"
      onClose={() => useGame.getState().set({ drawer: null })}
      onClick={(e) => e.target === e.currentTarget && ref.current?.close()}
    >
      <div className="flex h-full flex-col gap-6 p-7 sm:p-9">
        <div className="flex items-start justify-between gap-4">
          <h2 id="drawer-title" className="font-display text-4xl font-semibold tracking-[0.14em] text-paper">{shown}</h2>
          <button type="button" className="hud-chip" aria-label="Close" onClick={() => ref.current?.close()}>
            <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden><path d="M2 2l12 12M14 2L2 14" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /></svg>
          </button>
        </div>
        <p className="w-fit rounded-full border border-brass/60 px-3 py-1 text-sm text-brass">Coming soon</p>
        <p className="text-lg leading-relaxed text-mute">{COPY[shown]}</p>
        <button type="button" className="btn-ghost mt-auto self-start" onClick={() => ref.current?.close()}>Back to the lab</button>
      </div>
    </dialog>
  )
}
