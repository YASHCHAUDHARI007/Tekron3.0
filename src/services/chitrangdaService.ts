import { ENTRIES, FALLBACK, QUICK_ANSWERS } from '../data/chitrangdaKnowledge'

export type ChatMessage = { role: 'user' | 'assistant'; content: string }

const norm = (s: string) => ` ${s.toLowerCase().replace(/[^a-z0-9& ]+/g, ' ').replace(/\s+/g, ' ').trim()} `

// TODO: Swap with LLM API / RAG endpoint. Keep this signature; callers only depend on it.
// history is accepted now so the live endpoint can use the conversation without touching the UI.
export async function askChitrangda(query: string, history: ChatMessage[] = []): Promise<string> {
  void history
  const q = query.trim()
  if (q in QUICK_ANSWERS) return QUICK_ANSWERS[q as keyof typeof QUICK_ANSWERS]
  const text = norm(q)
  let best = { score: 0, answer: FALLBACK }
  for (const e of ENTRIES) {
    const score = e.keywords.filter((k) => text.includes(` ${k} `)).length
    if (score > best.score) best = { score, answer: e.answer }
  }
  return best.answer
}
