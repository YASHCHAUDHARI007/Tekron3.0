import { useState, type IframeHTMLAttributes, type ImgHTMLAttributes } from 'react'
import EmblemMark from './EmblemMark'

// Full-screen loader for a module page whose code is still downloading.
export function PageLoader() {
  return <div className="page-loader" role="status" aria-label="Loading"><EmblemMark /></div>
}

// An image (or embedded map) that shows the drawing emblem in its frame until it has loaded.
export function LoadImg(props: ImgHTMLAttributes<HTMLImageElement>) {
  const [done, setDone] = useState(false)
  return (
    <span className="ld" data-done={done || undefined}>
      {!done && <EmblemMark className="ld-mark" />}
      <img {...props} ref={(el) => { if (el?.complete && el.naturalWidth) setDone(true) }} onLoad={() => setDone(true)} onError={() => setDone(true)} />
    </span>
  )
}

export function LoadFrame(props: IframeHTMLAttributes<HTMLIFrameElement>) {
  const [done, setDone] = useState(false)
  return (
    <span className="ld" data-done={done || undefined}>
      {!done && <EmblemMark className="ld-mark" />}
      <iframe {...props} onLoad={() => setDone(true)} />
    </span>
  )
}
