import { GENIE_ENTRIES, GENIE_FALLBACK, GENIE_QUICK_ANSWERS } from '../data/genieKnowledge'
import { COMPETITIONS } from '../data/festData'
import { ENTRIES } from '../chitrangda/knowledge'
import type { ChatMessage } from '../chitrangda/service'

const norm = (s: string) => ` ${s.toLowerCase().replace(/[^a-z0-9& ]+/g, ' ').replace(/\s+/g, ' ').trim()} `
// His own era, then everything Chitrangda knows about the fest, minus what she says about herself. A tie goes to the
// earlier entry, so a competition asked for by name comes before his general lines on dates and prizes.
const fest = ENTRIES.filter((e) => !e.keywords.includes('who are you') && !e.keywords.includes('hello'))
const named = fest.filter((e) => COMPETITIONS.some((c) => e.keywords[0] === c.id))
const KNOWN = [...named, ...GENIE_ENTRIES, ...fest]

// Same signature as askChitrangda, so a live model can replace either one without touching the UI.
export async function askGenie(query: string, history: ChatMessage[] = []): Promise<string> {
  void history
  const q = query.trim()
  if (q in GENIE_QUICK_ANSWERS) return GENIE_QUICK_ANSWERS[q as keyof typeof GENIE_QUICK_ANSWERS]
  const text = norm(q)
  let best = { score: 0, answer: GENIE_FALLBACK }
  for (const e of KNOWN) {
    const score = e.keywords.filter((k) => text.includes(` ${k} `)).length
    if (score > best.score) best = { score, answer: e.answer }
  }
  return best.answer
}
