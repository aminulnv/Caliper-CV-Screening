// @ts-nocheck
import React from 'react'
import { AILoadingState } from '@/components/ui/ai-loading'
import { ProgressBar } from '@/components/ui/progress-bar'
import {
  formatScreeningEta,
  screeningProgressPercent,
  screeningStatusLabel,
} from '@/lib/screening-progress'

export function ScreeningLoadingScreen({
  jobName,
  queued = false,
  completedCount = 0,
  totalCount = 0,
  etaSeconds = null,
  activityLines = [],
  compact = false,
}) {
  const hasTotal = totalCount > 0
  const progress = queued ? 0 : screeningProgressPercent(completedCount, totalCount)
  const title = screeningStatusLabel(queued, completedCount, totalCount)
  const etaLabel = formatScreeningEta(etaSeconds)
  const sub = queued
    ? 'Your Run Is Queued and Will Begin Scoring Shortly. Results Appear Here as Each CV Finishes.'
    : completedCount > 0
      ? `${completedCount} of ${totalCount || '?'} CV${totalCount === 1 ? '' : 's'} Scored So Far. New Results Appear Automatically Below.`
      : `Scoring CVs Against ${jobName ? `"${jobName}"` : 'This Job'}'s Criteria. Results Appear as Each CV Finishes.`

  const progressValue = queued || !hasTotal ? null : progress
  const progressLabel = queued
    ? 'Waiting in Queue'
    : hasTotal
      ? `Scored ${completedCount} of ${totalCount}`
      : 'Scoring Candidates'

  return (
    <div
      className={`screening-loading card${compact ? ' screening-loading--compact' : ''}`}
      role="status"
      aria-live="polite"
    >
      <div className="screening-loading__ai">
        <AILoadingState
          compact={compact}
          progress={queued ? 8 : Math.max(progress, completedCount > 0 ? 12 : 18)}
          status={queued ? 'Waiting to Start' : completedCount > 0 ? `Scoring CV ${Math.min(completedCount + 1, totalCount || completedCount + 1)}` : 'Analyzing CVs'}
          activityLines={activityLines}
        />
      </div>

      <div className="screening-loading__meta">
        <div className="screening-loading__title">{title}</div>
        <p className="screening-loading__sub">{sub}</p>

        <div className="screening-loading__progress">
          <ProgressBar
            value={progressValue}
            label={progressLabel}
            pendingLabel={queued ? 'Queued' : 'Working'}
            completeLabel="Complete"
          />
        </div>

        <div className="screening-loading__stats">
          {hasTotal && !queued ? (
            <span className="screening-loading__stat mono">{progress}% complete</span>
          ) : null}
          {etaLabel && !queued && completedCount > 0 && completedCount < totalCount ? (
            <span className="screening-loading__stat">Est. {etaLabel} remaining</span>
          ) : null}
          {!queued && completedCount === 0 ? (
            <span className="screening-loading__stat muted">Larger Runs Can Take a Few Minutes</span>
          ) : null}
        </div>
      </div>
    </div>
  )
}
