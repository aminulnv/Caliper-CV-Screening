import React from 'react'

const LOTTIE_SRC = '/animations/loading.lottie'

const DotLottieReact = React.lazy(() =>
  import('@lottiefiles/dotlottie-react').then((mod) => ({ default: mod.DotLottieReact })),
)

function usePrefersReducedMotion() {
  const [reduced, setReduced] = React.useState(false)
  React.useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)')
    const update = () => setReduced(mq.matches)
    update()
    mq.addEventListener('change', update)
    return () => mq.removeEventListener('change', update)
  }, [])
  return reduced
}

function LoadingLottieFallback({ size }: { size?: number }) {
  return (
    <div
      className="loading-lottie-fallback"
      style={
        size != null
          ? { width: size, height: size }
          : { width: '100%', height: '100%' }
      }
      aria-hidden
    />
  )
}

export function LoadingLottie({
  size,
  className = '',
  ariaHidden = true,
}: {
  size?: number
  className?: string
  ariaHidden?: boolean
}) {
  const reducedMotion = usePrefersReducedMotion()
  const dimensionStyle = size != null ? { width: size, height: size } : undefined

  return (
    <div
      className={`loading-lottie ${className}`.trim()}
      style={dimensionStyle}
      aria-hidden={ariaHidden || undefined}
    >
      <React.Suspense fallback={<LoadingLottieFallback size={size} />}>
        <DotLottieReact
          src={LOTTIE_SRC}
          loop={!reducedMotion}
          autoplay={!reducedMotion}
          speed={reducedMotion ? 0 : 1}
          style={{ width: '100%', height: '100%' }}
        />
      </React.Suspense>
    </div>
  )
}

export function LoadingLottieBlock({
  title,
  message,
  size,
  className = '',
  variant = 'default',
}: {
  title?: string
  message?: string
  size?: number
  className?: string
  variant?: 'default' | 'hero'
}) {
  const blockClass = [
    'loading-lottie-block',
    variant === 'hero' ? 'loading-lottie-block--hero' : '',
    className,
  ].filter(Boolean).join(' ')

  const animClass = [
    'loading-lottie-block__anim',
    variant === 'hero' ? 'loading-lottie--hero-size' : '',
  ].filter(Boolean).join(' ')

  return (
    <div className={blockClass} role="status" aria-live="polite">
      <LoadingLottie size={size} className={animClass} ariaHidden={false} />
      {title && <div className="loading-lottie-block__title">{title}</div>}
      {message && <div className="loading-lottie-block__message">{message}</div>}
    </div>
  )
}
