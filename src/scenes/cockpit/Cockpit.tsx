import { useEffect, useRef, useState } from 'react'
import gsap from 'gsap'
import type { Era } from '../../lib/api'
import WarpCanvas from '../../engine/WarpCanvas'
import { useTick } from '../../engine/loop'
import { ERAS, ERA_ORDER } from '../../worlds/eras'
import { useGame } from '../../store/useGame'
import { Frame, Skyline } from './CockpitArt'
import './cockpit.css'

const NOW = '2026'
const IDLE_WARP = { speed: 0.06, tint: '#cfd8ff', glow: '#8a6bff' }
const hex = (c: string, a: string) => c + a

/** Short mechanical click; only when the player has sound on. */
function click() {
  if (!useGame.getState().sound) return
  try {
    const ctx = new AudioContext()
    const o = ctx.createOscillator()
    const g = ctx.createGain()
    o.type = 'square'
    o.frequency.setValueAtTime(220, ctx.currentTime)
    o.frequency.exponentialRampToValueAtTime(70, ctx.currentTime + 0.06)
    g.gain.setValueAtTime(0.08, ctx.currentTime)
    g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.08)
    o.connect(g).connect(ctx.destination)
    o.start()
    o.stop(ctx.currentTime + 0.09)
    o.onended = () => ctx.close()
  } catch {
    /* audio unavailable */
  }
  navigator.vibrate?.(12)
}

export default function Cockpit() {
  const go = useGame((s) => s.go)
  const travel = useGame((s) => s.travel)
  const user = useGame((s) => s.user)
  const [locked, setLocked] = useState<Era | null>(null)
  const [warp, setWarp] = useState(IDLE_WARP)
  const [announce, setAnnounce] = useState('')

  const busy = useRef(false)
  const tl = useRef<gsap.core.Timeline | null>(null)
  const shell = useRef<HTMLDivElement>(null)
  const skyline = useRef<HTMLDivElement>(null)
  const burst = useRef<HTMLDivElement>(null)
  const fill = useRef<HTMLDivElement>(null)
  const light = useRef<HTMLDivElement>(null)
  const flash = useRef<HTMLDivElement>(null)
  const cover = useRef<HTMLDivElement>(null)
  const count = useRef<HTMLDivElement>(null)
  const confirm = useRef<HTMLParagraphElement>(null)
  const cells = useRef<(HTMLSpanElement | null)[]>([])
  const lamps = useRef<(HTMLSpanElement | null)[]>([])
  const fx = useRef({ on: false, amp: 0, zoom: 1 })

  // Camera shake + push-in on the cockpit shell (transform only, written per frame; no React state).
  useTick((_, t) => {
    const f = fx.current
    const el = shell.current
    if (!f.on || !el) return
    const a = f.amp
    const x = (Math.sin(t * 61) + Math.sin(t * 37 + 1)) * 5 * a
    const y = (Math.sin(t * 53 + 2) + Math.sin(t * 29)) * 4 * a
    el.style.transform = `translate3d(${x.toFixed(2)}px,${y.toFixed(2)}px,0) rotate(${(Math.sin(t * 43) * 0.35 * a).toFixed(3)}deg) scale(${(1.02 * f.zoom + a * 0.012).toFixed(4)})`
  })

  const setDigits = (digits: string) => cells.current.forEach((c, i) => c && (c.textContent = digits[i]))

  const start = (era: Era) => {
    if (busy.current) return
    busy.current = true
    click()
    const e = ERAS[era]
    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches
    setLocked(era)
    setAnnounce(`Travelling to ${e.name}, year ${e.year}`)
    confirm.current!.textContent = `Destination ${e.year}`
    light.current!.style.background = `radial-gradient(ellipse 90% 80% at 50% 45%, ${hex(e.colors.glow, '22')} 0%, ${hex(e.colors.deep, '66')} 70%, ${hex(e.colors.bg, '99')} 100%)`
    fill.current!.style.background = `linear-gradient(0deg, ${e.colors.main} 0%, ${e.colors.deep} 38%, ${e.colors.bg} 85%)`
    cover.current!.style.background = e.colors.bg
    burst.current!.style.background = `repeating-conic-gradient(from 0deg at 50% 50%, ${hex(e.colors.glow, 'dd')} 0deg 1.2deg, transparent 1.2deg 7deg)`
    flash.current!.style.background = `radial-gradient(circle at 50% 50%, #fff 0%, ${e.colors.glow} 45%, ${hex(e.colors.glow, '00')} 100%)`

    const t = gsap.timeline({ onComplete: () => travel(era) })
    tl.current = t
    if (reduced) {
      setDigits(e.year)
      t.to(light.current, { opacity: 1, duration: 0.5 }, 0).to(fill.current, { opacity: 1, duration: 0.8, ease: 'power1.inOut' }, 0)
      return
    }

    const f = fx.current
    f.on = true
    const roll = { p: 0 }
    const last: string[] = [...NOW]
    const startDigits = [...NOW].map(Number)
    const flip = (el: HTMLElement) =>
      el.animate([{ transform: 'rotateX(-85deg)', opacity: 0.4 }, { transform: 'rotateX(0)', opacity: 1 }], { duration: 120, easing: 'ease-out' })

    // 1 Anticipation: pull back, light locks the pressed key, the skyline falls away
    t.to(f, { zoom: 0.99, duration: 0.5, ease: 'power2.out' }, 0)
    t.to(skyline.current, { opacity: 0, duration: 0.7 }, 0.1)
    t.call(() => setWarp({ speed: 0.12, tint: e.colors.text, glow: e.colors.glow }), [], 0.25)
    // 2 Cabin lights shift to the era; chronometer rolls to the destination
    t.to(light.current, { opacity: 1, duration: 0.9, ease: 'power1.out' }, 0.3)
    t.to(roll, {
      p: 1, duration: 1.5, ease: 'none',
      onUpdate: () => {
        cells.current.forEach((c, i) => {
          if (!c) return
          const d = roll.p >= 0.45 + i * 0.18 ? e.year[i] : String((Math.floor(roll.p * 26 + i * 3) + startDigits[i]) % 10)
          if (d !== last[i]) {
            last[i] = d
            c.textContent = d
            flip(c)
          }
        })
      },
    }, 0.2)
    // 3 Countdown while the shake builds and the cabin pushes forward
    t.to(f, { zoom: 1.05, duration: 2.2, ease: 'power3.in' }, 0.5)
    t.to(f, { amp: 0.3, duration: 1.4, ease: 'power2.in' }, 1)
    ;[3, 2, 1].forEach((n, i) => {
      const at = 1 + i * 0.55
      t.call(() => {
        count.current!.textContent = String(n)
        lamps.current[i]?.classList.add('on')
      }, [], at)
      t.fromTo(count.current, { scale: 1.5, opacity: 0 }, { scale: 1, opacity: 1, duration: 0.22, ease: 'power3.out' }, at)
      t.to(count.current, { opacity: 0, duration: 0.2 }, at + 0.35)
    })
    // 4 Acceleration: the windows flood with streaks
    t.call(() => setWarp({ speed: 0.5, tint: e.colors.text, glow: e.colors.glow }), [], 2.1)
    t.call(() => setWarp({ speed: 1, tint: e.colors.text, glow: e.colors.glow }), [], 2.6)
    t.to(f, { amp: 1, duration: 0.6, ease: 'power2.in' }, 2.6)
    t.fromTo(burst.current, { scale: 0.3, opacity: 0 }, { scale: 1.2, opacity: 0.8, duration: 0.6, ease: 'power2.in' }, 2.6)
    // 5 Peak: flash and burst
    t.fromTo(flash.current, { opacity: 0, scale: 0.6 }, { opacity: 1, scale: 1.4, duration: 0.14, ease: 'power2.out' }, 3.2)
    t.to(burst.current, { opacity: 0, scale: 2, duration: 0.7, ease: 'power2.out' }, 3.25)
    t.to(flash.current, { opacity: 0, duration: 0.7, ease: 'power2.in' }, 3.38)
    // 6 Release: streaks slow, glass fills with the destination sky
    t.call(() => setWarp({ speed: 0.12, tint: e.colors.text, glow: e.colors.glow }), [], 3.4)
    t.to(f, { amp: 0, zoom: 1, duration: 0.9, ease: 'power3.out' }, 3.35)
    t.to(fill.current, { opacity: 1, duration: 0.9, ease: 'power1.inOut' }, 3.4)
    t.to(cover.current, { opacity: 1, duration: 0.4, ease: 'power1.in' }, 4.25)
  }

  useEffect(() => {
    const onKey = (ev: KeyboardEvent) => {
      if (ev.metaKey || ev.ctrlKey || ev.altKey) return
      const era = ERA_ORDER[Number(ev.key) - 1]
      if (era) start(era)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  useEffect(() => () => void tl.current?.kill(), [])

  const layer = 'pointer-events-none absolute inset-0'
  return (
    <div className="cockpit fixed inset-0 overflow-hidden bg-ink" data-warp={locked ? '' : undefined}>
      <div ref={shell} className="absolute inset-0" style={{ transform: 'scale(1.02)' }}>
        <div className="absolute inset-0"><WarpCanvas {...warp} /></div>
        <div ref={skyline} className={layer}><Skyline /></div>
        <div ref={burst} className={layer} style={{ opacity: 0, maskImage: 'radial-gradient(circle, transparent 8%, #000 45%, transparent 75%)', WebkitMaskImage: 'radial-gradient(circle, transparent 8%, #000 45%, transparent 75%)' }} />
        <div ref={fill} className={layer} style={{ opacity: 0 }} />
        <div className={layer}><Frame /></div>
        <div className={`${layer} hum`} style={{ background: 'radial-gradient(ellipse 70% 40% at 50% 100%, #5ce1ff22, transparent 70%), radial-gradient(ellipse 60% 30% at 50% 0%, #f2c14e18, transparent 70%)' }} />

        {/* chronometer */}
        <div className="absolute left-1/2 z-[3] -translate-x-1/2" style={{ bottom: 'calc(var(--ch) + 6px)' }}>
          <div className="rounded-xl border-2 border-[#05061c] bg-gradient-to-b from-[#ffe9a8] via-brass to-[#b88a22] p-[5px]">
            <div className="rounded-lg border-2 border-[#05061c] bg-[#070924] px-3 pb-1.5 pt-2 text-center">
              <div role="img" aria-label={`Year ${locked ? ERAS[locked].year : NOW}`} className="flex justify-center gap-1">
                {[...NOW].map((d, i) => (
                  <div key={i} className="flap"><span ref={(el) => { cells.current[i] = el }}>{d}</span></div>
                ))}
              </div>
              <p ref={confirm} className="mt-1 min-h-4 text-xs text-mute">Choose a destination</p>
            </div>
          </div>
        </div>

        {/* console */}
        <div className="absolute inset-x-0 bottom-0 z-[3]" style={{ height: 'var(--ch)' }}>
          <div className="console-trim" />
          <div className="console-body" />
          <div className="absolute left-1/2 top-2 flex -translate-x-1/2 gap-2" aria-hidden>
            {[0, 1, 2].map((i) => <span key={i} ref={(el) => { lamps.current[i] = el }} className="lamp" />)}
          </div>
          <div className="relative mx-auto grid h-full max-w-[680px] grid-cols-3 items-end gap-[clamp(4px,2vw,28px)] px-[clamp(8px,2vw,24px)] pb-[clamp(10px,2.4vh,22px)]">
            {ERA_ORDER.map((id, i) => {
              const e = ERAS[id]
              const state = !locked ? 'idle' : locked === id ? 'locked' : 'dim'
              return (
                <button
                  key={id}
                  type="button"
                  className="eb mx-auto"
                  data-state={state}
                  disabled={!!locked}
                  aria-label={`Travel to ${e.name}, year ${e.year}`}
                  aria-keyshortcuts={String(i + 1)}
                  onClick={() => start(id)}
                  style={{ '--c': id !== 'retro' ? e.colors.glow : e.colors.main, '--g': id !== 'retro' ? e.colors.main : e.colors.glow } as React.CSSProperties}
                >
                  <span className="eb-well">
                    <span className="eb-halo" />
                    <span className="eb-skirt" />
                    <span className="eb-cap"><span className="eb-key" aria-hidden>{i + 1}</span></span>
                  </span>
                  <span className="eb-plaque">
                    <b className={e.font}>{e.name}</b>
                    <i>{e.year}</i>
                  </span>
                </button>
              )
            })}
          </div>
        </div>

        <div className="pointer-events-none absolute left-1/2 z-[4] -translate-x-1/2" style={{ top: '30%' }}>
          <div ref={count} aria-hidden className="font-display text-[clamp(110px,24vh,220px)] font-black leading-none text-paper opacity-0" style={{ textShadow: '0 0 40px #5ce1ffcc, 0 4px 0 #05061c' }} />
        </div>
        <div ref={light} className={`${layer} z-[5]`} style={{ opacity: 0 }} />
      </div>

      <div ref={flash} className={`${layer} z-[6]`} style={{ opacity: 0 }} />
      <div ref={cover} className={`${layer} z-[7]`} style={{ opacity: 0 }} />

      <button
        type="button"
        disabled={!!locked}
        onClick={() => go('hub')}
        className="absolute left-3 top-3 z-[8] flex min-h-11 items-center gap-2 rounded-full border border-brass/40 bg-ink/70 px-4 text-sm text-paper transition-opacity hover:border-brass disabled:opacity-0"
      >
        <svg width="14" height="14" viewBox="0 0 14 14" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M9 2H3v10h6M6 7h7M10 4l3 3-3 3" /></svg>
        Leave the time machine
      </button>
      {user && (
        <div className="pointer-events-none absolute right-3 top-3 z-[8] flex items-center gap-2 rounded-full border border-brass/30 bg-ink/60 py-1.5 pl-4 pr-1.5 text-sm text-mute">
          {user.name.split(' ')[0]}
          <span className="rounded-full bg-brass px-2.5 py-0.5 font-display text-sm font-bold tracking-wide text-ink">Pilot</span>
        </div>
      )}
      <p role="status" aria-live="polite" className="sr-only">{announce}</p>
    </div>
  )
}
