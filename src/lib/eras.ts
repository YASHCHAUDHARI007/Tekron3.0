export type EraId = 'arabian' | 'retro' | 'future'

export const HOME_YEAR = 2027

export const ERAS: Record<EraId, { name: string; blurb: string; year: number; key: string }> = {
  arabian: { name: 'Arabian Nights era', blurb: 'Lantern markets and moonlit dunes', year: 850, key: '1' },
  retro: { name: 'Retro 1900s era', blurb: 'Gaslight, brass and sepia streets', year: 1920, key: '2' },
  future: { name: 'Future era', blurb: 'Glass towers and quiet starlanes', year: 2199, key: '3' },
}
export const ERA_ORDER: EraId[] = ['arabian', 'retro', 'future']
export const yearLabel = (y: number) => String(y).padStart(4, '0')
