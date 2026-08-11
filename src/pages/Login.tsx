import { useState, useCallback, useMemo } from 'react'
import { GoogleLogin, type CredentialResponse } from '@react-oauth/google'
import { useAuth } from '@/contexts/AuthContext'
import { assets, getBackgroundStyle } from '@/config/assets'

/**
 * Login — Inter (FundedNext globals.css) + spectrum star.
 * Star seed: complex candidate signal → calibrated decision.
 */

const BAR_COUNT = 28

const AUTH_CSS = `
/*
 * Auth-local surface tokens. This screen is a fixed overlay with its own glass
 * treatment, so it does not reuse the app tokens directly — but it does follow
 * the same data-theme switch, overridden in the light block below.
 */
.caliper-auth {
  --auth-canvas: #10121b;
  --auth-glow: rgba(99, 91, 255, 0.22);
  --auth-glow-core: rgba(99, 91, 255, 0.35);
  --auth-vignette: rgba(24, 27, 38, 0.9);
  --auth-card-bg: rgba(255, 255, 255, 0.07);
  --auth-card-border: rgba(255, 255, 255, 0.14);
  --auth-card-shadow: 0 28px 70px -18px rgba(0, 0, 0, 0.5);
  --auth-card-sheen: rgba(255, 255, 255, 0.1);
  --auth-title: #ffffff;
  --auth-body: rgba(255, 255, 255, 0.7);
  --auth-hint: rgba(255, 255, 255, 0.42);
  --auth-dim: #10121b;
  --auth-bar-tail: rgba(16, 18, 27, 0.2);
  --auth-logo-bg: rgba(255, 255, 255, 0.95);
  --auth-noise-opacity: 0.04;
  --auth-photo-opacity: 0.14;
  --auth-star-opacity: 0.45;

  position: fixed; inset: 0;
  display: flex; align-items: center; justify-content: center;
  padding: 24px; box-sizing: border-box; overflow: hidden;
  font-family: 'Inter', system-ui, sans-serif;
  background: var(--auth-canvas);
}

:root[data-theme='light'] .caliper-auth {
  --auth-canvas: #eef0f4;
  --auth-glow: rgba(99, 91, 255, 0.16);
  --auth-glow-core: rgba(99, 91, 255, 0.22);
  --auth-vignette: rgba(255, 255, 255, 0.92);
  --auth-card-bg: rgba(255, 255, 255, 0.82);
  --auth-card-border: rgba(16, 18, 27, 0.1);
  --auth-card-shadow: 0 28px 70px -18px rgba(16, 18, 27, 0.22);
  --auth-card-sheen: rgba(255, 255, 255, 0.85);
  --auth-title: #10121b;
  --auth-body: rgba(16, 18, 27, 0.68);
  --auth-hint: rgba(16, 18, 27, 0.5);
  --auth-dim: #f7f8fa;
  --auth-bar-tail: rgba(247, 248, 250, 0.25);
  --auth-logo-bg: #ffffff;
  --auth-noise-opacity: 0.03;
  --auth-photo-opacity: 0.1;
  --auth-star-opacity: 0.35;
}

.caliper-auth *, .caliper-auth *::before, .caliper-auth *::after { box-sizing: border-box; }

.caliper-auth__stage {
  position: absolute; inset: 0; z-index: 0;
  background:
    radial-gradient(900px 520px at 18% 15%, var(--auth-glow), transparent 58%),
    radial-gradient(700px 420px at 85% 80%, var(--auth-vignette), transparent 55%),
    var(--auth-canvas);
}

.caliper-auth__noise {
  position: absolute; inset: 0;
  opacity: var(--auth-noise-opacity);
  background-image: url("data:image/svg+xml,%3Csvg viewBox='0 0 256 256' xmlns='http://www.w3.org/2000/svg'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.9' numOctaves='4' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)'/%3E%3C/svg%3E");
  background-size: 160px 160px;
  pointer-events: none;
}

.caliper-auth__star {
  position: absolute; inset: 0; pointer-events: none;
}
.caliper-auth__star-bars {
  position: absolute;
  left: 8%; right: 8%; bottom: 0; height: 68%;
  display: flex; align-items: flex-end; justify-content: center;
  gap: clamp(3px, 0.55vw, 9px);
  mask-image: linear-gradient(180deg, transparent 0%, #000 28%, #000 72%, transparent 100%);
  opacity: var(--auth-star-opacity);
}
.caliper-auth__star-bar {
  flex: 1 1 0; max-width: 14px; min-width: 3px;
  border-radius: 999px 999px 3px 3px;
  background: linear-gradient(180deg, #635bff 0%, rgba(99,91,255,0.35) 55%, var(--auth-bar-tail) 100%);
  transform-origin: bottom center;
  animation: spectrumRise 1.15s cubic-bezier(0.23, 1, 0.32, 1) both;
}
.caliper-auth__star-glow {
  position: absolute; left: 18%; right: 18%; bottom: 22%; height: 28%;
  background: radial-gradient(ellipse at center, var(--auth-glow-core), transparent 70%);
  filter: blur(48px); opacity: 0.55;
}

.caliper-auth__stage-photo {
  position: absolute; inset: 0;
  background-size: cover; background-position: center; background-repeat: no-repeat;
  opacity: var(--auth-photo-opacity); mix-blend-mode: luminosity;
}
.caliper-auth__stage-dim {
  position: absolute; inset: 0;
  background: linear-gradient(
    165deg,
    color-mix(in srgb, var(--auth-dim) 25%, transparent) 0%,
    color-mix(in srgb, var(--auth-dim) 55%, transparent) 45%,
    color-mix(in srgb, var(--auth-dim) 90%, transparent) 100%
  );
  pointer-events: none;
}

.caliper-auth__card {
  position: relative; z-index: 1;
  width: min(100%, 26.5rem);
  padding: clamp(2.1rem, 5vw, 3.1rem) clamp(1.5rem, 4vw, 2.4rem);
  border-radius: 1.25rem;
  background: var(--auth-card-bg);
  border: 1px solid var(--auth-card-border);
  box-shadow:
    var(--auth-card-shadow),
    inset 0 1px 0 var(--auth-card-sheen);
  backdrop-filter: blur(20px) saturate(1.15);
  -webkit-backdrop-filter: blur(20px) saturate(1.15);
  display: flex; flex-direction: column; align-items: center; text-align: center;
  animation: caliperCardIn 0.55s cubic-bezier(0.23, 1, 0.32, 1) both;
}

.caliper-auth__mark {
  width: 2.5rem; height: 3px; border-radius: 999px;
  background: #635bff;
  margin-bottom: 1.35rem;
}

.caliper-auth__logo {
  width: 3rem; height: 3rem; border-radius: 0.85rem;
  background: var(--auth-logo-bg); display: grid; place-items: center;
  box-shadow: 0 10px 28px rgba(0, 0, 0, 0.28);
  margin-bottom: 1.25rem;
  overflow: hidden;
}
.caliper-auth__logo img {
  width: 72%; height: 72%; object-fit: contain;
}

.caliper-auth__title {
  margin: 0;
  font-family: 'Inter', system-ui, sans-serif;
  font-size: clamp(1.85rem, 4.5vw, 2.25rem);
  font-weight: 700;
  font-style: normal;
  letter-spacing: -0.03em;
  line-height: 1.1;
  color: var(--auth-title);
}
.caliper-auth__subtitle {
  margin: 0.85rem 0 0;
  max-width: 21rem;
  font-family: 'Inter', system-ui, sans-serif;
  font-size: 0.95rem;
  line-height: 1.55;
  color: var(--auth-body);
  font-weight: 400;
}

.caliper-auth__error {
  width: 100%;
  margin: 1.25rem 0 0;
  padding: 0.65rem 0.85rem;
  border-radius: 0.75rem;
  background: rgba(254, 242, 242, 0.95);
  color: #b91c1c;
  border: 1px solid rgba(220, 38, 38, 0.25);
  font-size: 0.8125rem;
  line-height: 1.4;
  text-align: left;
}

.caliper-auth__actions {
  width: 100%;
  margin-top: 1.85rem;
}

.caliper-auth__gbtn-wrap {
  position: relative;
  width: 100%;
  min-height: 48px;
  border-radius: 999px;
}
.caliper-auth__gbtn-wrap:focus-within {
  box-shadow: 0 0 0 3px rgba(99, 91, 255, 0.45);
}
.caliper-auth__gbtn {
  display: flex; align-items: center; justify-content: center; gap: 0.65rem;
  width: 100%; min-height: 48px; padding: 0.75rem 1.25rem;
  background: #fff; color: #14131a;
  border: none; border-radius: 999px;
  font-size: 0.9375rem; font-weight: 600; font-family: inherit;
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.18);
  position: relative; overflow: hidden;
  transition: transform 0.18s cubic-bezier(0.23, 1, 0.32, 1), box-shadow 0.18s ease;
}
.caliper-auth__gbtn::after {
  content: '';
  position: absolute; left: 12px; right: 12px; bottom: 0; height: 2px;
  background: #635bff;
  opacity: 0.9;
}
.caliper-auth__gbtn-wrap:hover .caliper-auth__gbtn {
  transform: translateY(-1px);
  box-shadow: 0 8px 22px rgba(0, 0, 0, 0.28);
}
.caliper-auth__gbtn-wrap:active .caliper-auth__gbtn {
  transform: translateY(0) scale(0.985);
}
.caliper-auth__goverlay {
  position: absolute; inset: 0; opacity: 0.01; overflow: hidden; cursor: pointer;
  border-radius: 999px;
}

.caliper-auth__hint {
  margin: 1.5rem 0 0;
  font-size: 0.75rem;
  line-height: 1.45;
  color: var(--auth-hint);
}

@keyframes caliperCardIn {
  from { opacity: 0; transform: translateY(14px) scale(0.98); }
  to { opacity: 1; transform: translateY(0) scale(1); }
}
@keyframes spectrumRise {
  from { transform: scaleY(0.28); opacity: 0; }
  to { transform: scaleY(1); opacity: 1; }
}

@media (prefers-reduced-motion: reduce) {
  .caliper-auth__card { animation: none; }
  .caliper-auth__star-bar { animation: none; }
  .caliper-auth__gbtn-wrap:hover .caliper-auth__gbtn,
  .caliper-auth__gbtn-wrap:active .caliper-auth__gbtn { transform: none; }
}
`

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

function SpectrumStar() {
  const heights = useMemo(
    () => Array.from({ length: BAR_COUNT }, (_, i) => {
      const t = i / (BAR_COUNT - 1)
      const wave = 0.35 + 0.55 * Math.sin(t * Math.PI * 1.6 + 0.4)
      const jitter = 0.08 * Math.sin(i * 2.3)
      return Math.max(0.22, Math.min(1, wave + jitter))
    }),
    [],
  )

  return (
    <div className="caliper-auth__star" aria-hidden>
      <div className="caliper-auth__star-glow" />
      <div className="caliper-auth__star-bars">
        {heights.map((h, i) => (
          <span
            key={i}
            className="caliper-auth__star-bar"
            style={{
              height: `${Math.round(h * 100)}%`,
              animationDelay: `${i * 28}ms`,
            }}
          />
        ))}
      </div>
    </div>
  )
}

export default function Login() {
  const { signIn } = useAuth()
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const photoStyle = getBackgroundStyle(assets.loginBackgroundValue)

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

  return (
    <div className="caliper-auth">
      <style>{AUTH_CSS}</style>

      <div className="caliper-auth__stage" aria-hidden>
        <div className="caliper-auth__noise" />
        <SpectrumStar />
        {photoStyle.backgroundImage && (
          <div className="caliper-auth__stage-photo" style={photoStyle} />
        )}
        <div className="caliper-auth__stage-dim" />
      </div>

      <main className="caliper-auth__card">
        <div className="caliper-auth__mark" aria-hidden />
        <div className="caliper-auth__logo">
          <img src={assets.logoUrl} alt="" aria-hidden />
        </div>

        <h1 className="caliper-auth__title">Caliper</h1>
        <p className="caliper-auth__subtitle">
          Screen CVs against your criteria and shortlist with a clear score spectrum.
        </p>

        {error && (
          <div className="caliper-auth__error" role="alert">
            {error}
          </div>
        )}

        <div className="caliper-auth__actions">
          <div className="caliper-auth__gbtn-wrap">
            <button
              type="button"
              tabIndex={-1}
              aria-hidden
              className="caliper-auth__gbtn"
              style={{ opacity: submitting ? 0.7 : 1, pointerEvents: 'none' }}
            >
              <GoogleIcon />
              {submitting ? 'Signing in…' : 'Continue with Google'}
            </button>
            <div className="caliper-auth__goverlay" onPointerDown={() => setSubmitting(true)}>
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

        <p className="caliper-auth__hint">Authorized members only.</p>
      </main>
    </div>
  )
}
