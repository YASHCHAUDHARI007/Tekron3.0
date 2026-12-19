import type { Era } from '../lib/api'

// Shared per-era identity used by the cockpit console, world HUDs, event sheets and fest passes.
export const ERAS: Record<Era, { name: string; year: string; font: string; bodyFont: string; colors: { bg: string; deep: string; main: string; glow: string; text: string } }> = {
  retro: {
    name: 'Retro 1900s',
    year: '1901',
    font: 'font-retro',
    bodyFont: 'font-retro-body',
    colors: { bg: '#2a1d14', deep: '#8a5a35', main: '#d6a24e', glow: '#ffd27a', text: '#f2e3c6' },
  },
  arabian: {
    name: 'Arabian Nights',
    year: '1001',
    font: 'font-arabian',
    bodyFont: 'font-sans',
    colors: { bg: '#1b1446', deep: '#4a2a6e', main: '#e3a64f', glow: '#3fe0d0', text: '#f6e7c4' },
  },
  future: {
    name: 'The Future',
    year: '2099',
    font: 'font-future',
    bodyFont: 'font-future',
    colors: { bg: '#070a1f', deep: '#142a4a', main: '#3ef2ff', glow: '#ff3d9a', text: '#e6f6ff' },
  },
}

export const ERA_ORDER: Era[] = ['retro', 'arabian', 'future']
