// The Genie's local knowledge. The three events are placeholders: he never states dates, fees or prizes for them.
import { ARABIAN_EVENTS, type ArabianEvent } from './arabianEvents'
import { FEST } from './festData'

export type GenieEntry = { keywords: string[]; answer: string }

export const GENIE_QUICK = ['Tell me about the 3 Palaces', 'How do I fly the carpet?', 'Teleport near a Palace'] as const

export const GENIE_REPLAY = 'Replay Lamp Ritual'

export const genieGreeting = (name: string | null) => `${name ? `At your service, ${name}.` : 'Ask, and I will answer.'} The palaces, the carpet, the lamp: what shall it be?`
export const genieBriefing = (name: string | null) =>
  `Greetings, ${name ?? 'traveler'}! Welcome to 0850, the Arabian Nights era of Tekron 3.0.\nThree event palaces wait across the dunes. Find a gate and you find a challenge.\nTake this flying carpet and explore. I will be close by if you need me.`

const where = (e: ArabianEvent) =>
  `${Math.round(Math.hypot(e.x, e.z))} m from where you landed, ${e.x < -40 ? 'to the north-west' : e.x > 40 ? 'to the north-east' : 'due north'}`
const describe = (e: ArabianEvent) => `${e.palace} holds ${e.event} (${e.kind.toLowerCase()}), ${where(e)}. ${e.summary}`
const SOON = 'Full registration opens soon.'

export const GENIE_QUICK_ANSWERS: Record<(typeof GENIE_QUICK)[number], string> = {
  'Tell me about the 3 Palaces': `${ARABIAN_EVENTS.map(describe).join('\n\n')}\n\n${SOON}`,
  'How do I fly the carpet?':
    'W A S D to glide, Space to climb, C to sink, and Shift for a burst of speed. Drag or click to look around. On a touch screen, hold Fly, Up or Down and swipe to look.',
  'Teleport near a Palace': 'As you wish. Which palace shall I set you before?',
}

export const GENIE_ENTRIES: GenieEntry[] = [
  ...ARABIAN_EVENTS.map((e) => ({
    keywords: [e.id, ...`${e.palace} ${e.event}`.toLowerCase().split(/[^a-z]+/).filter((w) => w.length > 3)],
    answer: `${describe(e)} ${SOON}`,
  })),
  { keywords: ['palace', 'palaces', 'event', 'events', 'challenge', 'challenges', 'gate', 'gates'], answer: GENIE_QUICK_ANSWERS['Tell me about the 3 Palaces'] },
  { keywords: ['fly', 'flying', 'carpet', 'magic carpet', 'controls', 'control', 'keys', 'move', 'boost', 'steer'], answer: GENIE_QUICK_ANSWERS['How do I fly the carpet?'] },
  { keywords: ['register', 'registration', 'sign up', 'signup', 'enroll', 'join', 'slot'], answer: `Fly to a palace gate and choose Register, or press E. That marks your slot for this visit. ${SOON} For a crew account, type register on its own.` },
  { keywords: ['date', 'dates', 'when', 'schedule', 'timing', 'prize', 'prizes', 'fee', 'fees', 'team'], answer: `That is not written yet, and I will not guess. Dates, rules and rewards for these three events are still to be announced. ${SOON}` },
  { keywords: ['lamp', 'rub', 'wish', 'wishes'], answer: 'My lamp waited in the sand until you lifted it and rubbed it. No three wishes today, but I will answer what I can.' },
  { keywords: ['who are you', 'genie', 'your name'], answer: 'I am the Genie of the lamp, your guide through the 0850 era. Ask me the way and I will point it.' },
  { keywords: ['era', 'arabian', 'nights', '0850', '850', 'where am i', 'desert'], answer: 'This is 0850, the Arabian Nights era of Tekron 3.0: open dunes, lit beacons and three palaces that each guard a challenge.' },
  { keywords: ['tekron', 'fest', 'venue', 'where is', 'location', 'university'], answer: `Tekron 3.0 is a tech fest told as a journey through time, hosted by ${FEST.hosts}. It meets at ${FEST.venue.name}, Pune, in ${FEST.year}. The dates are not announced yet.` },
  { keywords: ['back', 'leave', 'lab', 'home', 'return', 'exit'], answer: 'Choose Time Lab at the top left and you are home in a blink.' },
  { keywords: ['hello', 'hi', 'hey', 'greetings', 'salaam', 'namaste'], answer: 'Peace upon you, traveller. What do you seek?' },
]

export const GENIE_FALLBACK = 'Even I do not know that one. Ask me about the three palaces, the carpet, the lamp or Tekron 3.0.'
