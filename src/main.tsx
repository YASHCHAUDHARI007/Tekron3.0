import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App'
import './index.css'
import { useGame } from './store/useGame'
import { startAnimatedFavicon } from './utils/animatedFavicon'

startAnimatedFavicon()

if (import.meta.env.DEV) Object.assign(window, { __game: useGame })

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
