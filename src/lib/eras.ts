import type { EraId } from '../store/useGame'

export const ERAS: Record<EraId, { name: string; year: number; key: string; a: string; b: string; line: string }> = {
  retro: { name: 'Retro 1900s', year: 1901, key: '1', a: '#d6a24e', b: '#ffefc0', line: 'Gaslight, brass and sepia streets.' },
  arabian: { name: 'Arabian Nights', year: 1001, key: '2', a: '#e8a23a', b: '#3fe0d0', line: 'Lantern markets and moonlit dunes.' },
  future: { name: 'The Future', year: 2099, key: '3', a: '#ff3d9a', b: '#3ef2ff', line: 'Neon towers and quiet starlanes.' },
}
export const ERA_ORDER: EraId[] = ['retro', 'arabian', 'future']
