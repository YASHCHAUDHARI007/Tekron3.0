import { ERAS, ERA_ORDER } from '../lib/eras'
import { actions } from '../scenes/arabian/stage'
import { useApp } from '../store/useApp'
import type { ChatNavIntent, EraId } from '../utils/chatNavigationIntent'
import { dom, leave, play, route, zoom } from './cinematic'

// Carries out a navigation request from the chat with the cutscenes the buttons play. Any caller that can produce a
// ChatNavIntent can use it.
type Trip = NonNullable<ChatNavIntent>

const eraKey = (era: EraId) => ERA_ORDER.find((k) => ERAS[k].path === `/era/${era}`)!
const eraHere = () => {
  const [, root, era] = location.pathname.split('/')
  return root === 'era' ? (era as EraId) : null
}

export const placeName = (t: Trip) => (t.type === 'LAUNCH_ERA' ? ERAS[eraKey(t.era)].name : 'Time Lab')
export const isHere = (t: Trip) => (t.type === 'LAUNCH_ERA' ? eraHere() === t.era : t.type === 'RETURN_TIME_LAB' && location.pathname === '/')

export function travel(t: Trip) {
  const from = eraHere()
  if (t.type === 'RETURN_TIME_LAB') {
    if (from === 'arabian-nights') actions.depart() // the desert take-off; it does nothing while the ship is still landing
    if (from) { if (useApp.getState().phase !== 'return') leave(from) } else home()
    return
  }
  if (t.type === 'LAUNCH_ERA' && t.era === 'arabian-nights') void import('../scenes/arabian/preload').then((m) => m.default())
  const go = () => {
    if (t.type === 'LAUNCH_ERA') return play(eraKey(t.era))
    zoom(1)
    useApp.getState().set({ phase: 'era', chat: false })
  }
  if (location.pathname === '/') return go()
  // the ship leaves from the lab: from an era, a short white there instead of the whole landing
  if (from) leave(from, 0.3, true); else home()
  onceHome(go)
}

function home() {
  useApp.getState().set({ chat: false })
  route.go('/')
}

// Runs go once the lab is drawing with nothing over it; dropped if the visitor moves on first.
function onceHome(go: () => void) {
  const since = performance.now()
  let arrived = false
  const check = () => {
    const { ready, phase } = useApp.getState()
    const inLab = location.pathname === '/'
    if ((arrived && !inLab) || phase === 'era' || phase === 'warp' || performance.now() - since > 30000) return
    arrived = inLab
    const covered = document.querySelector('.preloader') || (dom.white && getComputedStyle(dom.white).visibility !== 'hidden')
    if (inLab && ready && phase === 'hub' && !covered) go(); else requestAnimationFrame(check)
  }
  requestAnimationFrame(check)
}
