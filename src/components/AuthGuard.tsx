import { Navigate } from 'react-router-dom'
import { useAuth } from '@/contexts/AuthContext'
import AccessDenied from '@/pages/AccessDenied'

export function SessionLoading() {
  return (
    <div
      className="access-denied__loading"
      style={{
        display: 'grid',
        placeItems: 'center',
        height: '100vh',
        fontSize: 14,
        color: 'var(--muted, #736d66)',
      }}
    >
      Checking access…
    </div>
  )
}

export function SessionUnavailable({
  message,
  onRetry,
}: {
  message: string
  onRetry: () => void
}) {
  return (
    <div
      style={{
        display: 'grid',
        placeItems: 'center',
        height: '100vh',
        padding: '1.5rem',
        textAlign: 'center',
      }}
    >
      <div style={{ maxWidth: '24rem' }}>
        <h2 style={{ margin: '0 0 0.5rem', fontSize: '1.25rem', color: 'var(--ink)' }}>
          Cannot reach Caliper backend
        </h2>
        <p style={{ margin: '0 0 0.75rem', fontSize: '0.9375rem', color: 'var(--muted)', lineHeight: 1.5 }}>
          Start the API locally with <code>npm run dev:backend</code>, then retry.
        </p>
        <p className="mono muted" style={{ margin: '0 0 1rem', fontSize: '0.75rem' }}>
          {message}
        </p>
        <button
          type="button"
          onClick={onRetry}
          style={{
            padding: '0.625rem 1.25rem',
            fontSize: '0.875rem',
            fontWeight: 600,
            borderRadius: 'var(--radius, 8px)',
            border: '1px solid var(--line)',
            background: 'var(--surface)',
            cursor: 'pointer',
          }}
        >
          Retry
        </button>
      </div>
    </div>
  )
}

/** Signed-in app only. Unauthenticated visitors are sent to the marketing landing. */
export function AuthGuard({ children }: { children: React.ReactNode }) {
  const { user, loading, accessStatus, sessionError, refreshSession } = useAuth()

  if (loading) {
    return <SessionLoading />
  }

  if (!user) {
    return <Navigate to="/" replace />
  }

  if (accessStatus === 'loading') {
    return <SessionLoading />
  }

  if (accessStatus === 'unavailable') {
    return (
      <SessionUnavailable
        message={sessionError ?? 'Request failed'}
        onRetry={() => void refreshSession()}
      />
    )
  }

  if (accessStatus === 'denied') {
    return <AccessDenied />
  }

  return <>{children}</>
}

/** If the visitor is already an active member, send them into Jobs. */
export function RedirectIfSignedIn({ children }: { children: React.ReactNode }) {
  const { user, loading, accessStatus, sessionError, refreshSession } = useAuth()

  if (loading) {
    return <SessionLoading />
  }

  if (!user) {
    return <>{children}</>
  }

  if (accessStatus === 'loading') {
    return <SessionLoading />
  }

  if (accessStatus === 'unavailable') {
    return (
      <SessionUnavailable
        message={sessionError ?? 'Request failed'}
        onRetry={() => void refreshSession()}
      />
    )
  }

  if (accessStatus === 'denied') {
    return <AccessDenied />
  }

  return <Navigate to="/jobs" replace />
}
