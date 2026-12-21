import { ERAS, yearLabel } from '../lib/eras'
import { dom, reset } from '../lab/cinematic'
import { useApp } from '../store/useApp'

export default function Arrival() {
  const era = useApp((s) => s.era) ?? 'arabian'
  const phase = useApp((s) => s.phase)
  const e = ERAS[era]
  return (
    <>
      <div className="pointer-events-none fixed inset-0 z-30">
        <div ref={(el) => { dom.flash = el }} className="invisible absolute inset-0" style={{ opacity: 0, background: 'radial-gradient(circle at 50% 50%, #fff 0%, #fff 36%, rgba(236,241,250,.92) 50%, rgba(255,255,255,.4) 58%, rgba(255,255,255,0) 70%)' }} />
      </div>
      {/* above every UI layer, so nothing bleeds through the white */}
      <div id="portal-whiteout" ref={(el) => { dom.white = el }} className="pointer-events-none invisible fixed inset-0 z-[9999] bg-white" style={{ opacity: 0 }} />
      {phase === 'warp' && <p role="status" className="sr-only">Travelling to the {e.name}, year {e.year}.</p>}
      <section ref={(el) => { dom.arrival = el }} className="arrival invisible fixed inset-0 z-20 overflow-hidden" style={{ opacity: 0 }} aria-label={e.name} inert={phase !== 'arrival'}>
        <div ref={(el) => { dom.content = el }} className="invisible relative flex h-full flex-col items-center justify-center gap-5 px-6 text-center" style={{ opacity: 0 }}>
          <p className="border border-white/20 px-4 py-2 text-sm text-silver">Era sector initializing, coming soon</p>
          <p className="arr-year">{yearLabel(e.year)}</p>
          <h2 className="font-display text-4xl font-semibold tracking-[0.14em] sm:text-6xl">{e.name}</h2>
          <p className="max-w-md text-base text-mute">{e.blurb}. This sector is still being built.</p>
          <button type="button" onClick={reset} className="btn btn-solid mt-3">Return to Time Lab</button>
        </div>
      </section>
    </>
  )
}
