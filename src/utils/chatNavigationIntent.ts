import type { EraIntro } from '../services/authService'

export type EraId = EraIntro // 'arabian-nights' | 'retro' | 'dystopian', the last part of each era's route

export type ChatNavIntent =
  | { type: 'LAUNCH_ERA'; era: EraId }
  | { type: 'CHOOSE_ERA' }
  | { type: 'RETURN_TIME_LAB' }
  | null

// A message only counts when the place is all it asks for: "retro", "take me to the retro era". Questions, refusals
// and anything after the place ("retro competitions") go on to the normal answers.
const POLITE = /\b(please|pls|kindly|right now|now|again|ok|okay|hey|hi|genie|chitrangda|thanks|thank you)\b/g
const NOT_A_COMMAND = /\b(dont|do not|not|never|cant|cannot|wont|cancel|stop|if|what|whats|when|where|wheres|who|why|how|hows|which|about|explain|describe)\b|^(is|are|was|does|do|did|has|have|should|tell)\b/

const VERB = 'go|goto|going|take|bring|send|get|fly|travel|warp|jump|teleport|beam|launch|visit|enter|head|return|back|explore|open|start|begin|board|set|choose|pick|select|switch|change'
const LINK = 'me|us|to|into|back|off|over|for|towards?|straight|directly|a|an|the|era|ship|starship|trip|journey|voyage|flight|jump|warp|travel|expedition|course'
const WISH = '(?:(?:i want to|i need to|i wanna|id like to|can i|can we|could we|let me|lets|time to) )?'

const ERAS: [EraId, string][] = [
  ['arabian-nights', 'arabian?|0?850'],
  ['retro', 'retro|19[02]0s?'],
  ['dystopian', 'dystopian?|future|2199'],
]
const ERA_TAIL = 'era|age|world|nights?|sector|timeline'
const LAB = '(?:time )?lab|timelab|home(?: ?page)?|hangar|base'
const PICKER = '(?:(?:another|new|different|other|next) )?(?:eras?|destinations?|timelines?)(?: (?:select|selection|selector|picker|menu))?'

const asked = (place: string, verbs = VERB) => `(?:.* )?(?:${verbs})(?: (?:${LINK}))* (?:${place})`
const bare = (place: string) => `(?:to )?(?:the )?(?:year )?(?:${place})`
const whole = (...forms: string[]) => new RegExp(`^(?:${forms.join('|')})$`)

const LAUNCH = ERAS.map(([era, name]) => {
  const place = `(?:year )?(?:${name})(?: (?:${name}|${ERA_TAIL}))*`
  return { era, re: whole(asked(place), bare(place)) }
})
const RETURN = whole(
  asked(LAB), bare(LAB),
  `${WISH}(?:(?:go|turn|(?:take|bring|send|get|fly) (?:me|us)) )?back`,
  `${WISH}(?:return|leave|exit)`,
  `${WISH}(?:leave|exit)(?: (?:the|this|here|place|desert|${ERA_TAIL}|${ERAS.map(([, name]) => name).join('|')}))+`,
)
const CHOOSE = whole(
  asked(PICKER, `${VERB}|show`), 'era (?:select|selection|selector|picker|menu)',
  `${WISH}launch`, `${WISH}(?:launch|start|begin)(?: (?:the|an?))? (?:expedition|ship|starship|journey|voyage|warp)`,
)

export function parseChatNavigationIntent(input: string): ChatNavIntent {
  const text = input.toLowerCase().replace(/['’]/g, '').replace(/[^a-z0-9]+/g, ' ').replace(POLITE, ' ').replace(/ +/g, ' ').trim()
  if (!text || NOT_A_COMMAND.test(text)) return null
  if (RETURN.test(text)) return { type: 'RETURN_TIME_LAB' }
  const hit = LAUNCH.find(({ re }) => re.test(text))
  if (hit) return { type: 'LAUNCH_ERA', era: hit.era }
  return CHOOSE.test(text) ? { type: 'CHOOSE_ERA' } : null
}
