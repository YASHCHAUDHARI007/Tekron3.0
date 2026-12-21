import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import App from './App'
import { AuthProvider } from './services/AuthContext'
import './index.css'
import './styles/hud-buttons.css'
import { useApp } from './store/useApp'
import { startAnimatedFavicon } from './lib/favicon'

startAnimatedFavicon()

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
