import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { GALLERY } from '../data/festData'
import { LoadImg } from '../ui/Loading'
import SubPageLayout from './SubPageLayout'
import '../styles/page-gallery.css'

const CATS = ['All', 'Competitions', 'Pro nights'] as const

// [columns of 6, rows] per tile, keyed by how many photos are shown, so each filter closes its grid
const SPANS: Record<number, [number, number][]> = {
  1: [[4, 2]],
  5: [[4, 2], [2, 1], [2, 1], [3, 2], [3, 2]],
  6: [[4, 2], [2, 1], [2, 1], [3, 2], [3, 1], [3, 1]],
}

const tag = (p: (typeof GALLERY)[number]) => `IMG_${String(GALLERY.indexOf(p) + 1).padStart(3, '0')}`

export default function Gallery() {
  const [cat, setCat] = useState<(typeof CATS)[number]>('All')
  const [at, setAt] = useState<number | null>(null)
  const ref = useRef<HTMLDialogElement>(null)
  const list = GALLERY.filter((p) => cat === 'All' || p.category === cat)
  const open = at === null ? null : list[at]
  const step = (by: number) => setAt((i) => (i === null ? i : (i + by + list.length) % list.length))

  useEffect(() => {
    if (at !== null && !ref.current!.open) ref.current!.showModal()
  }, [at])

  return (
    <SubPageLayout path="/gallery" eyebrow="Visual archive" title="Gallery"
      brief="Drone runs, robot football, late hackathon hours and concert night. Open a photo to see it full size.">
      <div className="flex flex-col gap-7">
        <div className="pg-tabs" role="tablist" aria-label="Category">
          {CATS.map((c) => (
            <button key={c} type="button" role="tab" aria-selected={cat === c} className="pg-tab" onClick={() => setCat(c)}>
              {c} <span className="pg-muted">{c === 'All' ? GALLERY.length : GALLERY.filter((p) => p.category === c).length}</span>
            </button>
          ))}
        </div>

        <div className="gal-grid">
          {list.map((p, i) => {
            const [c, r] = (SPANS[list.length] ?? SPANS[6])[i % 6]
            return (
              <button key={`${cat}-${p.src}`} type="button" className="pg-card gal-shot" aria-label={`View photo: ${p.caption}`}
                style={{ '--c': c, '--r': r, '--ar': `${p.w} / ${p.h}` } as CSSProperties} onClick={() => setAt(i)}>
                <span className="gal-frame">
                  <LoadImg src={p.src} alt={p.caption} width={p.w} height={p.h} loading="lazy" />
                  <span className="gal-strip"><span className="gal-tag">{tag(p)}</span>{p.caption}</span>
                </span>
              </button>
            )
          })}
        </div>

        <p className="pg-muted text-sm">This archive is from Tekron 2.0. More photos will be added.</p>
      </div>

      <dialog ref={ref} className="pg-dialog gal-box" aria-label="Photo viewer" onClose={() => setAt(null)}
        onClick={(e) => e.target === e.currentTarget && ref.current?.close()}
        onKeyDown={(e) => {
          if (e.key === 'ArrowLeft') step(-1)
          else if (e.key === 'ArrowRight') step(1)
          else return
          e.preventDefault()
        }}>
        {open && (
          <figure>
            <button type="button" className="icon-btn gal-close" aria-label="Close" onClick={() => ref.current?.close()}>
              <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden><path d="M2 2l12 12M14 2L2 14" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /></svg>
            </button>
            <LoadImg key={open.src} src={open.src} alt={open.caption} width={open.w} height={open.h} />
            <div className="gal-bar">
              <figcaption aria-live="polite"><span className="gal-tag">{tag(open)}</span>{open.caption}</figcaption>
              {list.length > 1 && (
                <div className="flex gap-2">
                  <button type="button" className="btn" aria-label="Previous photo" onClick={() => step(-1)}><span aria-hidden>‹</span> Prev</button>
                  <button type="button" className="btn" aria-label="Next photo" onClick={() => step(1)}>Next <span aria-hidden>›</span></button>
                </div>
              )}
            </div>
          </figure>
        )}
      </dialog>
    </SubPageLayout>
  )
}
