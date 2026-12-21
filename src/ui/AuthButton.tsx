import { useAuth } from '../services/AuthContext'
import { AVATARS } from '../services/authService'
import { useApp } from '../store/useApp'

// Top right, beside sound: LOGIN | REGISTER when signed out, the crew avatar when signed in. Hub only.
export default function AuthButton() {
  const { user } = useAuth()
  const hub = useApp((s) => s.phase === 'hub')
  const open = (chatMode: 'login' | 'register') => useApp.getState().set({ chat: true, chatMode, drawer: null })
  return (
    <div className="auth-slot" inert={!hub} data-hidden={!hub || undefined}>
      {user ? (
        <button type="button" className="avatar-btn" aria-label={`Open profile, ${user.fullName}`} onClick={() => useApp.getState().set({ profile: true, chat: false })}>
          <img className="pixel" src={AVATARS[user.avatar].src} alt="" width={44} height={44} />
          <span className="avatar-online" aria-hidden />
          <span className="avatar-tip" aria-hidden><strong>{user.fullName}</strong>Open Profile</span>
        </button>
      ) : (
        <div className="auth-cap">
          <button type="button" onClick={() => open('login')}>Login</button>
          <span aria-hidden />
          <button type="button" onClick={() => open('register')}>Register</button>
        </div>
      )}
    </div>
  )
}
