import { ERAS } from '../lib/eras'
import { dom } from '../lab/cinematic'
import { useApp } from '../store/useApp'
import EmblemMark from './EmblemMark'

// The warp's two light layers. Mounted at the app root, outside the hub overlays, so the whiteout survives the route
// change from the lab to the era page.
export default function Arrival() {
  const era = useApp((s) => s.era)
  const warp = useApp((s) => s.phase === 'warp')
  return (
    <>
      <div className="pointer-events-none fixed inset-0 z-30">
        <div ref={(el) => { dom.flash = el }} className="invisible absolute inset-0" style={{ opacity: 0, background: 'radial-gradient(circle at 50% 50%, #fff 0%, #fff 36%, rgba(236,241,250,.92) 50%, rgba(255,255,255,.4) 58%, rgba(255,255,255,0) 70%)' }} />
      </div>
      {/* above every UI layer, so nothing bleeds through the white */}
      <div id="portal-whiteout" ref={(el) => { dom.white = el }} className="pointer-events-none invisible fixed inset-0 z-[99999] grid place-items-center bg-white" style={{ opacity: 0 }}>
        <div className="white-mark" aria-hidden><EmblemMark /></div>
      </div>
      {warp && era && <p role="status" className="sr-only">Travelling to the {ERAS[era].name}, year {ERAS[era].year}.</p>}
    </>
  )
}
