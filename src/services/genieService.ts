import { GENIE_ENTRIES, GENIE_FALLBACK, GENIE_QUICK_ANSWERS } from '../data/genieKnowledge'
import type { ChatMessage } from '../chitrangda/service'

const norm = (s: string) => ` ${s.toLowerCase().replace(/[^a-z0-9& ]+/g, ' ').replace(/\s+/g, ' ').trim()} `

// Same signature as askChitrangda, so a live model can replace either one without touching the UI.
export async function askGenie(query: string, history: ChatMessage[] = []): Promise<string> {
  void history
  const q = query.trim()
  if (q in GENIE_QUICK_ANSWERS) return GENIE_QUICK_ANSWERS[q as keyof typeof GENIE_QUICK_ANSWERS]
  const text = norm(q)
  let best = { score: 0, answer: GENIE_FALLBACK }
  for (const e of GENIE_ENTRIES) {
    const score = e.keywords.filter((k) => text.includes(` ${k} `)).length
    if (score > best.score) best = { score, answer: e.answer }
  }
  return best.answer
}
