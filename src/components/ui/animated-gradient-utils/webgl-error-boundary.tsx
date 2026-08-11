import { Component, type ErrorInfo, type ReactNode } from 'react'
import { cn } from '@/lib/utils'

type WebGLErrorBoundaryProps = {
  children: ReactNode
  fallback: ReactNode
}

type WebGLErrorBoundaryState = {
  hasError: boolean
}

/** Catches WebGL/shader runtime failures so the login hero can fall back gracefully. */
export class WebGLErrorBoundary extends Component<
  WebGLErrorBoundaryProps,
  WebGLErrorBoundaryState
> {
  state: WebGLErrorBoundaryState = { hasError: false }

  static getDerivedStateFromError(): WebGLErrorBoundaryState {
    return { hasError: true }
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.warn('[AnimatedGradient] WebGL failed, using fallback', error, info.componentStack)
  }

  render() {
    if (this.state.hasError) return this.props.fallback
    return this.props.children
  }
}

type WebGLFallbackProps = {
  className?: string
}

/** Static navy → purple gradient when WebGL is unavailable or reduced-motion is preferred. */
export function WebGLFallback({ className }: WebGLFallbackProps) {
  return (
    <div
      className={cn('absolute inset-0 overflow-hidden', className)}
      style={{
        background:
          'radial-gradient(120% 120% at 50% 42%, #2a2468 0%, #161442 42%, #0e0c2a 78%)',
      }}
      aria-hidden
    />
  )
}
