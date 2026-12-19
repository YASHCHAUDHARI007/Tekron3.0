import { useState } from 'react'

type Props = {
  x: number // world units, bubble tail points here
  y: number
  visible: boolean
  verb: string // "enter", "board", "talk"
  keyName?: string // keyboard key shown on the cap
}

/** World-anchored proximity prompt with a brass key cap. Place inside the Diorama children. */
export default function Prompt({ x, y, visible, verb, keyName = 'E' }: Props) {
  const [touch] = useState(() => matchMedia('(pointer: coarse)').matches)
  return (
    <div
      aria-hidden={!visible}
      className="pointer-events-none absolute left-0 top-0 whitespace-nowrap"
      style={{ transform: `translate3d(${x}px, ${y}px, 0)`, zIndex: 100000 }}
    >
      <div
        className="transition-[opacity,transform] duration-200 ease-out"
        style={{ opacity: visible ? 1 : 0, transform: `translate(-50%, ${visible ? -100 : -80}%)` }}
      >
        <div className="flex items-center gap-2 rounded-full border-2 border-brass bg-ink/90 py-1.5 pl-4 pr-4 text-[22px] font-semibold leading-none text-paper">
          <span>{touch ? 'Tap' : 'Press'}</span>
          <kbd className="grid min-w-9 place-items-center rounded-md border-2 border-[#8a6516] bg-gradient-to-b from-[#ffe08a] to-brass px-2 py-1.5 font-display text-[22px] font-bold text-ink shadow-[0_3px_0_#8a6516]">
            {touch ? 'A' : keyName}
          </kbd>
          <span>to {verb}</span>
        </div>
        <span aria-hidden className="mx-auto -mt-px block size-3 rotate-45 border-b-2 border-r-2 border-brass bg-ink/90" style={{ marginTop: -8 }} />
      </div>
    </div>
  )
}
