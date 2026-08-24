import { useCallback, useState } from 'react'
import { Link } from 'react-router-dom'
import { GoogleLogin, type CredentialResponse } from '@react-oauth/google'
import { useAuth } from '@/contexts/AuthContext'
import { assets } from '@/config/assets'
import { cn } from '@/lib/utils'

function GoogleIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden>
      <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.98 13.72 18.05 9.5 24 9.5z" />
      <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.56 2.95-2.24 5.45-4.78 7.14l7.73 6c4.51-4.16 7.12-10.27 7.12-17.61z" />
      <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C2.38 16.49 0 20.02 0 24c0 3.98.92 7.74 2.56 11.22l7.97-6.63z" />
      <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.9-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.17 2.3-5.95 0-10.99-4.02-12.8-9.42l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
    </svg>
  )
}

type LoginSignInCardProps = {
  className?: string
  variant?: 'default' | 'split'
}

export function LoginSignInCard({ className, variant = 'default' }: LoginSignInCardProps) {
  const { signIn } = useAuth()
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  const handleGoogleSuccess = useCallback(
    (response: CredentialResponse) => {
      setError(null)
      if (!response.credential) {
        setSubmitting(false)
        setError('Google did not return a sign-in token. Please try again.')
        return
      }
      signIn(response.credential)
    },
    [signIn],
  )

  const handleGoogleError = useCallback(() => {
    setSubmitting(false)
    setError('Could not sign in with Google. Please try again.')
  }, [])

  const isSplit = variant === 'split'

  return (
    <main
      className={cn(
        'login-sign-in-card',
        isSplit && 'login-sign-in-card--split',
        className,
      )}
    >
      <div className="login-sign-in-card__mark" aria-hidden />
      {!isSplit && (
        <div className="login-sign-in-card__logo">
          <img src={assets.logoUrl} alt="" aria-hidden />
        </div>
      )}

      <h1 className="login-sign-in-card__title">
        {isSplit ? 'Sign in' : 'Caliper'}
      </h1>
      <p className="login-sign-in-card__subtitle">
        {isSplit
          ? 'Use your NEXT Ventures Google account to access Caliper.'
          : 'Screen CVs against your criteria and shortlist with a clear score spectrum.'}
      </p>

      {error && (
        <div className="login-sign-in-card__error" role="alert">
          {error}
        </div>
      )}

      <div className="login-sign-in-card__actions">
        <div className="login-sign-in-card__gbtn-wrap">
          <button
            type="button"
            tabIndex={-1}
            aria-hidden
            className="login-sign-in-card__gbtn"
            style={{ opacity: submitting ? 0.7 : 1, pointerEvents: 'none' }}
          >
            <GoogleIcon />
            {submitting ? 'Signing in…' : 'Continue with Google'}
          </button>
          <div className="login-sign-in-card__goverlay" onPointerDown={() => setSubmitting(true)}>
            <GoogleLogin
              onSuccess={handleGoogleSuccess}
              onError={handleGoogleError}
              ux_mode="popup"
              useOneTap
              theme="outline"
              size="large"
              text="continue_with"
              shape="pill"
              width="320"
            />
          </div>
        </div>
      </div>

      <p className="login-sign-in-card__hint">
        Authorized members only.{' '}
        {isSplit ? (
          <span>Company email domains only.</span>
        ) : (
          <Link to="/" className="login-sign-in-card__hint-link">
            Back to Caliper
          </Link>
        )}
      </p>
    </main>
  )
}
