import { LIVERIES, LIVERY_ORDER } from '../config/shipLiveries'
import { useApp } from '../store/useApp'

// Hull livery switch, top left (mirrors the sound control). Hub only: hidden in era select and the cutscene.
export default function LiverySelect() {
  const livery = useApp((s) => s.livery)
  const hub = useApp((s) => s.phase === 'hub')
  return (
    <div role="radiogroup" aria-label="Hull livery" className="livery" inert={!hub} data-hidden={!hub || undefined}>
      <span className="livery-label" aria-hidden>Hull</span>
      {LIVERY_ORDER.map((id) => (
        <button
          key={id} type="button" role="radio" aria-checked={livery === id} aria-label={LIVERIES[id].name}
          data-tip={LIVERIES[id].name} className="livery-swatch" onClick={() => useApp.getState().setLivery(id)}
        >
          <i style={{ background: LIVERIES[id].swatch }} />
        </button>
      ))}
    </div>
  )
}
