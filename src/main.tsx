import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { GoogleOAuthProvider } from '@react-oauth/google'
import { AuthProvider } from '@/contexts/AuthContext'
import { ThemeProvider } from '@/contexts/ThemeContext'
import { SettingsProvider } from '@/contexts/SettingsContext'
import { NotificationsProvider } from '@/contexts/NotificationsContext'
import App from './App'
import { applyBrandTheme } from '@/config/brand-theme'
import { assets } from '@/config/assets'
import './index.css'
import '@/styles/fonts.css'
import '@/app-shell.css'
import '@/caliper/caliper.css'
import '@/styles/motion.css'
import '@/styles/animated-icons.css'
import '@/styles/theme-wave.css'
import '@/styles/formal-body.css'
import '@/styles/spectrum-design.css'
import '@/caliper/styles/tones.css'
import '@/caliper/styles/usage.css'
import '@/caliper/styles/activity.css'

const googleClientId = import.meta.env.VITE_GOOGLE_CLIENT_ID
if (!googleClientId) {
  console.error('VITE_GOOGLE_CLIENT_ID is not set')
}

applyBrandTheme(assets.layoutBackgroundValue)

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ThemeProvider>
      <GoogleOAuthProvider clientId={googleClientId ?? ''}>
        <AuthProvider>
          <SettingsProvider>
            <NotificationsProvider>
              <App />
            </NotificationsProvider>
          </SettingsProvider>
        </AuthProvider>
      </GoogleOAuthProvider>
    </ThemeProvider>
  </StrictMode>,
)
