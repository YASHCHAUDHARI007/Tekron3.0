import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import App from './App'
import { AuthProvider } from './services/AuthContext'
import './index.css'
import './styles/hud-buttons.css'
import './styles/motion.css'
import { useApp } from './store/useApp'
import { setFaviconState, startAnimatedFavicon } from './lib/favicon'
import { trackPointer } from './lib/pointer'

startAnimatedFavicon()
trackPointer()
// the tab icon follows the hull colour and the warp cutscene
const syncFavicon = ({ livery, phase }: ReturnType<typeof useApp.getState>) => setFaviconState({ hull: livery, warp: phase === 'warp' })
syncFavicon(useApp.getState())
useApp.subscribe(syncFavicon)

if (import.meta.env.DEV) Object.assign(window, { __app: useApp })

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter>
      <AuthProvider>
        <App />
      </AuthProvider>
    </BrowserRouter>
  </StrictMode>,
)
