// Local knowledge for Chitrangda. Facts not yet announced are stated as such rather than invented.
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
    "The schedule and venue haven't been announced yet. They will appear in the lab once they're confirmed, so check back soon.",
}

export const ENTRIES: Entry[] = [
  { keywords: ['event', 'events', 'launch', 'expedition'], answer: 'Events live behind the EVENTS control at the bottom of the lab. Choose an era and the starship takes you there. Each era will hold its own line-up once the schedule is published.' },
  { keywords: ['era', 'eras', 'arabian', 'retro', '1920', '0850', '850', 'future', '2199', 'time travel'], answer: QUICK_ANSWERS['Tell me about the 3 eras'] },
  { keywords: ['register', 'registration', 'sign up', 'signup', 'ticket', 'pass', 'enroll'], answer: QUICK_ANSWERS['How do I register?'] },
  { keywords: ['schedule', 'date', 'dates', 'when', 'venue', 'where', 'location', 'timing'], answer: QUICK_ANSWERS['Schedule & venue'] },
  { keywords: ['competition', 'competitions', 'contest', 'hackathon', 'prize', 'prizes'], answer: "The competition list isn't published yet. Open COMPETITIONS on the left of the lab; it fills in as soon as the line-up is confirmed." },
  { keywords: ['sponsor', 'sponsors', 'partner', 'partners', 'sponsorship'], answer: 'Our sponsor wall opens as partners are confirmed. If your organisation wants to partner with Tekron 3.0, the CONTACT module will carry the details once published.' },
  { keywords: ['hospitality', 'stay', 'accommodation', 'hotel', 'travel', 'food'], answer: "Travel and stay details for visiting teams will be in HOSPITALITY, on the right of the lab. They aren't available yet." },
  { keywords: ['contact', 'email', 'phone', 'reach', 'team'], answer: "Contact details aren't published yet. The CONTACT module on the right will list them once they are." },
  { keywords: ['gallery', 'photo', 'photos', 'video', 'pictures'], answer: 'GALLERY will hold photos and films from past Tekron fests. Nothing is uploaded yet.' },
  { keywords: ['who are you', 'your name', 'chitrangda', 'you'], answer: "I'm Chitrangda, the lab's chrono-AI. I keep the drive calibrated and answer questions about Tekron 3.0." },
  { keywords: ['hello', 'hi', 'hey', 'namaste'], answer: 'Hello, traveller. Ask me about the eras, events, registration or the schedule.' },
]

export const FALLBACK =
  "That's outside my chrono-records for now. I can help with the three eras, events, competitions, registration, sponsors, hospitality or the schedule."

export const GREETING = "Welcome to the Tekron 3.0 Time Lab. I'm Chitrangda. Ask me anything about the fest, or pick a question below."
