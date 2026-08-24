import { LoginBrandPanel } from '@/components/LoginBrandPanel'
import { LoginSignInCard } from '@/components/LoginSignInCard'
import { LOGIN_CINEMATIC_SLIDES } from '@/data/next-core-values'
import './login-split.css'

export default function Login() {
  return (
    <div className="login-split">
      <aside className="login-split__brand" aria-label="About Caliper">
        <div className="login-split__brand-noise" aria-hidden />
        <div className="login-split__brand-glow" aria-hidden />
        <LoginBrandPanel slides={LOGIN_CINEMATIC_SLIDES} slideDurationMs={2600} />
      </aside>

      <div className="login-split__form">
        <LoginSignInCard variant="split" />
      </div>
    </div>
  )
}
