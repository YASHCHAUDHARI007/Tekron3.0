// node --test scripts/chat-navigation-intent.test.mjs
import assert from 'node:assert/strict'
import test from 'node:test'
import { parseChatNavigationIntent } from '../src/utils/chatNavigationIntent.ts'

const label = (s) => { const i = parseChatNavigationIntent(s); return i && (i.era ?? i.type) }
const cases = {
  'arabian-nights': ['Arabian Nights', '0850', 'take me to arabian nights', 'Launch the Arabian Nights era!', 'please fly me to Arabia'],
  retro: ['retro', '  RETRO!! ', "Let's go to the 1900's", 'take me to the retro 1900s era, please', 'hey Chitrangda, can you warp to 1920?', 'start the journey to retro', 'set a course for retro'],
  dystopian: ['dystopian', 'the future', 'go back to the future', 'jump into 2199', 'Travel to the dystopian future now'],
  CHOOSE_ERA: ['choose an era', 'show me the eras', 'era select', 'take me to another era', 'launch', 'Launch expedition', 'change era'],
  RETURN_TIME_LAB: ['home', 'lab', 'time-lab', 'Take me home, Genie', 'go back', 'back to the lab', 'return to the Time Lab', 'i want to leave', 'exit', 'leave this era', 'leave arabian nights', 'bring me back'],
}
for (const [want, inputs] of Object.entries(cases)) test(want, () => { for (const s of inputs) assert.equal(label(s), want, s) })

test('everything else is left to the normal answers', () => {
  for (const s of [
    '', '?!', 'What is Tekron 3.0?', 'Tell me about the 3 eras', 'How do I register?', 'Schedule & venue',
    'Tell me about the 3 Palaces', 'How do I fly the carpet?', 'Teleport near a Palace', 'Replay Lamp Ritual',
    'login', 'register', 'what is the retro era', 'how do I get home', 'where is the lab', "don't take me to retro", 'do not go back',
    'take me to the retro competitions', 'take part in future events', 'will you launch more events in the future',
    'retro or dystopian', 'take me to arabian not retro', 'I will be back', 'home away from home stays', 'open competitions', 'events', 'prize money',
  ]) assert.equal(label(s), null, s)
})
