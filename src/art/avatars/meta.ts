export const AVATARS = [
  { id: 'nova', name: 'Nova', role: 'Time pilot', blurb: 'Flies the machine with one hand and drinks cold chai with the other. Never been lost, only early.' },
  { id: 'rook', name: 'Rook', role: 'Engineer', blurb: 'Keeps the gears turning with a wrench and a spare antenna. If it ticks, Rook can fix it.' },
  { id: 'sable', name: 'Sable', role: 'Coder and scholar', blurb: 'Reads every era like documentation. Carries a holo-tablet and a very long coat.' },
  { id: 'pip', name: 'Pip', role: 'Hover bot', blurb: 'Small, round and always floating. Beeps once for yes, twice for let us go.' },
] as const

export type AvatarId = (typeof AVATARS)[number]['id']

export const ACCENTS = ['#f2c14e', '#5ce1ff', '#ff7a6b', '#6ff0b0', '#a98bff', '#ff8fb8'] as const
