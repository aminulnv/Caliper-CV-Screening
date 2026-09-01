import { useCallback, useState } from 'react'
import { GoogleLogin, type CredentialResponse } from '@react-oauth/google'
import { useAuth } from '@/contexts/AuthContext'
import { CTA } from '@/config/copy'

function GoogleMark() {
  return (
    <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden>
      <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.98 13.72 18.05 9.5 24 9.5z" />
      <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.56 2.95-2.24 5.45-4.78 7.14l7.73 6c4.51-4.16 7.12-10.27 7.12-17.61z" />
      <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C2.38 16.49 0 20.02 0 24c0 3.98.92 7.74 2.56 11.22l7.97-6.63z" />
      <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.9-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.17 2.3-5.95 0-10.99-4.02-12.8-9.42l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
    </svg>
  )
}

type GoogleSignInButtonProps = {
  label?: string
  className?: string
  width?: string
  theme?: 'outline' | 'filled_black' | 'filled_blue'
  oneTap?: boolean
}

export function GoogleSignInButton({
  label = CTA.signInWithGoogle,
  className = '',
  width = '320',
  theme = 'outline',
  oneTap = false,
}: GoogleSignInButtonProps) {
  const { signIn } = useAuth()
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  const handleSuccess = useCallback(
    (response: CredentialResponse) => {
      setError(null)
      if (!response.credential) {
        setSubmitting(false)
        setError('Google Did Not Return a Sign-In Token. Please Try Again.')
        return
      }
      signIn(response.credential)
    },
    [signIn],
  )

  const handleError = useCallback(() => {
    setSubmitting(false)
    setError('Could Not Sign In with Google. Please Try Again.')
  }, [])

  return (
    <div className={`g-signin ${className}`.trim()}>
      {error && (
        <div className="g-signin__error" role="alert">
          {error}
        </div>
      )}
      <div className="g-signin__wrap">
        <button
          type="button"
          tabIndex={-1}
          aria-hidden
          className="g-signin__face"
          style={{ opacity: submitting ? 0.7 : 1, pointerEvents: 'none' }}
        >
          <GoogleMark />
          {submitting ? CTA.signingIn : label}
        </button>
        <div className="g-signin__overlay" onPointerDown={() => setSubmitting(true)}>
          <GoogleLogin
            onSuccess={handleSuccess}
            onError={handleError}
            ux_mode="popup"
            useOneTap={oneTap}
            theme={theme}
            size="large"
            text="continue_with"
            shape="pill"
            width={width}
          />
        </div>
      </div>
    </div>
  )
}
