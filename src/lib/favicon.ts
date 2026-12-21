// Animated tab icon. Chrome freezes CSS animation inside an SVG favicon, so we paint the emblem to a canvas and
// swap the icon link's href. ~9 fps, paused while the tab is hidden; reduced motion repaints once a minute.
const S = 64
const C = S / 2

function draw(ctx: CanvasRenderingContext2D, t: number) {
  ctx.clearRect(0, 0, S, S)
  ctx.fillStyle = '#000'
  ctx.beginPath(); ctx.arc(C, C, 31, 0, Math.PI * 2); ctx.fill()

  // tick ring, turning clockwise; quarter ticks long and bright
  ctx.strokeStyle = '#fff'
  ctx.lineCap = 'round'
  for (let i = 0; i < 24; i++) {
    const a = t * 0.6 + (i / 24) * Math.PI * 2
    const major = i % 6 === 0
    ctx.globalAlpha = major ? 1 : 0.55
    ctx.lineWidth = major ? 2.6 : 1.4
    ctx.beginPath()
    ctx.moveTo(C + Math.sin(a) * (major ? 23 : 25.5), C - Math.cos(a) * (major ? 23 : 25.5))
    ctx.lineTo(C + Math.sin(a) * 29, C - Math.cos(a) * 29)
    ctx.stroke()
  }
  ctx.globalAlpha = 1

  // triangle with a slow silver breath, hollowed by the inner black triangle
  const l = Math.round(196 + 30 * (0.5 + 0.5 * Math.sin(t * 1.6)))
  ctx.fillStyle = `rgb(${l},${l + 4},${l + 10})`
  ctx.beginPath(); ctx.moveTo(C, 12); ctx.lineTo(50, 45); ctx.lineTo(14, 45); ctx.closePath(); ctx.fill()
  ctx.fillStyle = '#000'
  ctx.beginPath(); ctx.moveTo(C, 23); ctx.lineTo(44, 44.5); ctx.lineTo(20, 44.5); ctx.closePath(); ctx.fill()

  // live hour and minute hands on a hub ring
  const d = new Date()
  const m = d.getMinutes() + d.getSeconds() / 60, h = (d.getHours() % 12) + m / 60
  const hub = { x: C, y: 37 }
  const hand = (deg: number, len: number, w: number) => {
    const a = (deg * Math.PI) / 180
    ctx.lineWidth = w
    ctx.beginPath()
    ctx.moveTo(hub.x + Math.sin(a) * 2.8, hub.y - Math.cos(a) * 2.8)
    ctx.lineTo(hub.x + Math.sin(a) * len, hub.y - Math.cos(a) * len)
    ctx.stroke()
  }
  hand(m * 6, 9.5, 1.6)
  hand(h * 30, 6.5, 2.4)
  ctx.lineWidth = 1.8
  ctx.beginPath(); ctx.arc(hub.x, hub.y, 2.6, 0, Math.PI * 2); ctx.stroke()
}

export function startAnimatedFavicon() {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = S
  const ctx = canvas.getContext('2d')
  if (!ctx) return () => {}
  // one icon link only: browsers prefer the static SVG if it stays, so the static ones step aside at runtime
  document.querySelectorAll('link[rel="icon"]:not(#dynamic-favicon)').forEach((l) => l.remove())
  let link = document.getElementById('dynamic-favicon') as HTMLLinkElement | null
  if (!link) {
    link = Object.assign(document.createElement('link'), { id: 'dynamic-favicon', rel: 'icon', type: 'image/png' })
    document.head.appendChild(link)
  }
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches
  const t0 = performance.now()
  const paint = () => {
    if (document.hidden) return
    draw(ctx, reduce ? 0 : (performance.now() - t0) / 1000)
    link!.href = canvas.toDataURL('image/png')
  }
  paint()
  const id = setInterval(paint, reduce ? 60_000 : 110)
  document.addEventListener('visibilitychange', paint)
  return () => { clearInterval(id); document.removeEventListener('visibilitychange', paint) }
}
