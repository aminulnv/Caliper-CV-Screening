// @ts-nocheck
import React from 'react'
import { Btn, PageError } from '@/caliper/ui'
import { LoadingLottieBlock } from '@/components/LoadingLottie'

/** Jobs list / job detail loading shell — Lottie animation, no skeleton placeholders. */
export function JobsPageLoading({ phase, onRetry }) {
  if (onRetry && phase && !phase.includes('…') && !phase.includes('Loading')) {
    return (
      <div className="page jobs-page">
        <div className="card">
          <PageError message={phase} onRetry={onRetry} />
        </div>
      </div>
    )
  }

  const label = phase || 'Loading Jobs…'
  const title = label.replace(/…\s*$/, '').trim() || 'Loading'

  return (
    <div className="page jobs-page page--loading" aria-busy="true">
      <LoadingLottieBlock title={title} message={label.endsWith('…') ? label : undefined} size={168} />
      {onRetry && (
        <div style={{ marginTop: 12, textAlign: 'center' }}>
          <Btn variant="default" onClick={onRetry}>Try Again</Btn>
        </div>
      )}
    </div>
  )
}
