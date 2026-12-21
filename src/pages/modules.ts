// The six Time Lab modules: rail plates on the hub, nav strip on the module pages.
export type Module = { path: string; label: string; sub: string; n: string }
export const MODULES: Module[] = [
  { path: '/competitions', label: 'Competitions', sub: 'Arena & challenges', n: '01' },
  { path: '/gallery', label: 'Gallery', sub: 'Visual archive', n: '02' },
  { path: '/about', label: 'About', sub: 'Mission briefing', n: '03' },
  { path: '/sponsors', label: 'Sponsors', sub: 'Allied partners', n: '04' },
  { path: '/contact', label: 'Contact', sub: 'Comms channel', n: '05' },
  { path: '/hospitality', label: 'Hospitality', sub: 'Crew quarters', n: '06' },
]
