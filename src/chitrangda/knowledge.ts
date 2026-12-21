// Local knowledge for Chitrangda, drawn from src/data/festData.ts. Facts not yet announced are stated as such rather than invented.
import { COMPETITIONS, CONTACTS, FEST, HOSPITALITY, PARTNERS, PEOPLE, SPONSOR_TIERS } from '../data/festData'

const list = (xs: string[]) => xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`
const names = (kind: string) => list(PEOPLE.filter((p) => p.kind === kind).map((p) => p.name))
export type Entry = { keywords: string[]; answer: string }

export const QUICK_PROMPTS = ['What is Tekron 3.0?', 'Tell me about the 3 eras', 'How do I register?', 'Schedule & venue'] as const

export const QUICK_ANSWERS: Record<(typeof QUICK_PROMPTS)[number], string> = {
  'What is Tekron 3.0?':
    "Tekron 3.0 is our tech fest, staged as a journey through time. This lab is the launch bay: every module around you opens a part of the fest, and EVENTS boards the starship for a jump to one of three eras.",
  'Tell me about the 3 eras':
    'There are three destinations.\n0850, Arabian Nights: lantern markets and moonlit dunes.\n1920, Retro 1900s: gaslight, brass and sepia streets.\n2199, the Future: glass towers and quiet starlanes.\nPick EVENTS, then an era, and I will see you on the other side.',
  'How do I register?':
    "You can create your crew account now: type register, or use REGISTER at the top right. Event registration opens era by era once the schedule is out, and your events will show on your profile.",
  'Schedule & venue':
    `Tekron 3.0 is at ${FEST.venue.name}, ${FEST.venue.address}, on the ${FEST.venue.campus}. The dates for 2027 aren't announced yet; the schedule will appear here once it's confirmed.`,
}

export const ENTRIES: Entry[] = [
  { keywords: ['event', 'events', 'launch', 'expedition'], answer: 'Events live behind the EVENTS control at the bottom of the lab. Choose an era and the starship takes you there. Each era will hold its own line-up once the schedule is published.' },
  { keywords: ['era', 'eras', 'arabian', 'retro', '1920', '0850', '850', 'future', '2199', 'time travel'], answer: QUICK_ANSWERS['Tell me about the 3 eras'] },
  { keywords: ['register', 'registration', 'sign up', 'signup', 'ticket', 'pass', 'enroll'], answer: QUICK_ANSWERS['How do I register?'] },
  { keywords: ['schedule', 'date', 'dates', 'when', 'venue', 'where', 'location', 'timing'], answer: QUICK_ANSWERS['Schedule & venue'] },
  { keywords: ['competition', 'competitions', 'contest', 'prize', 'prizes', 'challenges'], answer: `The arena lists ${COMPETITIONS.length} competitions, carried over from Tekron 2.0 until the 3.0 line-up is final: ${list(COMPETITIONS.map((c) => `${c.title} (${c.category}, ${c.prizePool})`))}. Open COMPETITIONS for rulebooks, and register from any dossier once you're logged in.` },
  // one entry per competition, keyed on its name
  ...COMPETITIONS.map((c) => ({
    keywords: [c.id, ...c.title.toLowerCase().replace(/[()]/g, '').split(/\s+/).filter((w) => w.length > 3 && w !== 'last')],
    answer: `${c.title}: ${c.summary} Team size: ${c.teamSize}. Prize pool last edition: ${c.prizePool}. Date: ${c.date}. Full rules are in its dossier under COMPETITIONS.`,
  })),
  { keywords: ['sponsor', 'sponsors', 'partner', 'partners', 'sponsorship'], answer: `Last edition's partners included ${list(PARTNERS.map((p) => p.name))}. Sponsorship runs in tiers from ${SPONSOR_TIERS.map((t) => `${t.name} (${t.price})`).join(', ')}. To partner with Tekron 3.0, write to ${FEST.email} or use the CONTACT page.` },
  { keywords: ['hospitality', 'stay', 'accommodation', 'hotel', 'hostel', 'pg', 'room'], answer: `Stays near campus: ${list(HOSPITALITY.stays.map((x) => `${x.name} (${x.distance})`))}. Book with the property directly. For help, contact ${HOSPITALITY.head.name} at ${HOSPITALITY.head.phone}.` },
  { keywords: ['travel', 'airport', 'station', 'bus', 'train', 'reach campus', 'how to reach'], answer: HOSPITALITY.travel.map((t) => `From ${t.from}: ${t.distance}, ${t.time}, by ${t.by}.`).join('\n') },
  { keywords: ['food', 'eat', 'cafeteria', 'meal', 'meals', 'lunch', 'dinner'], answer: HOSPITALITY.food.map((f) => `${f.name}: ${f.detail}`).join('\n') },
  { keywords: ['contact', 'email', 'phone', 'reach', 'call', 'organisers', 'organizers'], answer: `Write to ${FEST.email}. Last edition's team: ${CONTACTS.map((c) => `${c.department}, ${c.name} (${c.phone})`).join('; ')}. The CONTACT page has the full list.` },
  { keywords: ['speaker', 'speakers', 'panel', 'panelist', 'talk'], answer: `Tekron 2.0's tech panel had ${names('tech-panel')}. The 3.0 speakers are announced closer to the fest.` },
  { keywords: ['artist', 'artists', 'concert', 'dj', 'music', 'night', 'performer'], answer: `Tekron 2.0's stage hosted ${names('artist')}. The 3.0 line-up is still under wraps.` },
  { keywords: ['influencer', 'influencers', 'creator', 'creators'], answer: `Creators at Tekron 2.0 included ${names('influencer')}.` },
  { keywords: ['gallery', 'photo', 'photos', 'video', 'pictures'], answer: 'GALLERY holds photos from Tekron 2.0: drone racing, robot football, the hackathon and concert night. More are added as the archive grows.' },
  { keywords: ['about', 'vision', 'mission', 'what is tekron'], answer: FEST.mission },
  { keywords: ['who are you', 'your name', 'chitrangda', 'you'], answer: "I'm Chitrangda, the lab's chrono-AI. I keep the drive calibrated and answer questions about Tekron 3.0." },
  { keywords: ['hello', 'hi', 'hey', 'namaste'], answer: 'Hello, traveller. Ask me about the eras, events, registration or the schedule.' },
]

export const FALLBACK =
  "That's outside my chrono-records for now. I can help with the three eras, events, competitions, registration, sponsors, hospitality or the schedule."

export const GREETING = "Welcome to the Tekron 3.0 Time Lab. I'm Chitrangda. Ask me anything about the fest, or pick a question below."
