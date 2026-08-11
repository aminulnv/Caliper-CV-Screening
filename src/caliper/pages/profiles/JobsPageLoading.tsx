// @ts-nocheck
import React from 'react'
import { Btn, PageError, TableSkeleton, ListCardSkeleton } from '@/caliper/ui'

/** Jobs list loading / error shell — skeleton placeholders match list layout. */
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

  return (
    <div className="page jobs-page" aria-busy="true">
      {phase && <p className="muted" style={{ margin: '0 0 12px', fontSize: 13 }}>{phase}</p>}
      <div className="pro-kpi" aria-hidden>
        {Array.from({ length: 4 }, (_, i) => (
          <div key={i} className="pro-kpi__cell">
            <div className="table-skeleton__cell" style={{ width: '55%', height: 10, marginBottom: 10 }} />
            <div className="table-skeleton__cell" style={{ width: '35%', height: 28 }} />
          </div>
        ))}
      </div>
      <div className="jobs-panel jobs-panel--flush jobs-panel--rows">
        <div className="jobs-table-wrap jobs-table-wrap--desktop">
          <TableSkeleton rows={8} columns={5} />
        </div>
        <div className="jobs-list-cards jobs-list-cards--mobile">
          <ListCardSkeleton count={5} />
        </div>
      </div>
      {onRetry && (
        <div style={{ marginTop: 12, textAlign: 'center' }}>
          <Btn variant="default" onClick={onRetry}>Try again</Btn>
        </div>
      )}
    </div>
  )
}
