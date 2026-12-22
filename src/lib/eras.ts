export type EraId = 'arabian' | 'retro' | 'future'

export const ERAS: Record<EraId, { name: string; blurb: string; year: number; key: string; path: string }> = {
  arabian: { name: 'Arabian Nights era', blurb: 'Lantern markets and moonlit dunes', year: 850, key: '1', path: '/era/arabian-nights' },
  retro: { name: 'Retro 1900s era', blurb: 'Gaslight, brass and sepia streets', year: 1920, key: '2', path: '/era/retro' },
  future: { name: 'Dystopian era', blurb: 'Neon rain over a city that never logs off', year: 2199, key: '3', path: '/era/dystopian' },
}
export const ERA_ORDER: EraId[] = ['arabian', 'retro', 'future']
export const yearLabel = (y: number) => String(y).padStart(4, '0')
