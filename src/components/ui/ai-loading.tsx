import { useEffect, useMemo, useState } from 'react'
import { Check, LoaderCircle, Sparkles } from 'lucide-react'
import { cn } from '@/lib/utils'

const DEFAULT_ACTIVITY = [
  'Reading candidate documents',
  'Extracting employment and skills evidence',
  'Comparing evidence with screening criteria',
  'Calibrating scores and confidence',
  'Preparing ranked results',
] as const

export type AILoadingProps = {
  /** 0–100 completion for the ring mask */
  progress?: number
  /** Override the status headline (without trailing ellipsis) */
  status?: string
  /** Live activity lines shown in the scrolling panel */
  activityLines?: string[]
  className?: string
  compact?: boolean
}

export function AILoadingState({
  progress = 0,
  status,
  activityLines = [],
  className,
  compact = false,
}: AILoadingProps) {
  const [revealedFallbackSteps, setRevealedFallbackSteps] = useState(2)
  const safeProgress = Math.min(100, Math.max(0, progress))
  const headline = status ?? 'Analyzing CVs'

  useEffect(() => {
    if (activityLines.length > 0) return undefined
    const timer = window.setInterval(() => {
      setRevealedFallbackSteps((current) => Math.min(DEFAULT_ACTIVITY.length, current + 1))
    }, 1800)
    return () => window.clearInterval(timer)
  }, [activityLines.length])

  const visibleActivity = useMemo(
    () => (
      activityLines.length > 0
        ? activityLines.slice(-4)
        : DEFAULT_ACTIVITY.slice(0, revealedFallbackSteps)
    ),
    [activityLines, revealedFallbackSteps],
  )

  return (
    <div className={cn('ai-thinking', compact && 'ai-thinking--compact', className)}>
      <div className="ai-thinking__header">
        <span className="ai-thinking__mark" aria-hidden>
          <Sparkles size={15} strokeWidth={1.8} />
        </span>
        <div className="ai-thinking__heading">
          <span className="ai-thinking__eyebrow">Caliper AI</span>
          <div className="ai-thinking__headline">
            {headline}
            <span className="ai-thinking__dots" aria-hidden>
              <i />
              <i />
              <i />
            </span>
          </div>
        </div>
        <span className="ai-thinking__progress mono">{Math.round(safeProgress)}%</span>
      </div>

      <div className="ai-thinking__progress-track" aria-hidden>
        <span style={{ width: `${safeProgress}%` }} />
      </div>

      <div className="ai-thinking__activity">
        <div className="ai-thinking__activity-label">
          <span>Analysis activity</span>
          <span className="ai-thinking__live">
            <i aria-hidden />
            Live
          </span>
        </div>

        <div className="ai-thinking__steps">
          {visibleActivity.map((text, index) => {
            const isCurrent = index === visibleActivity.length - 1
            return (
              <div
                className={cn('ai-thinking__step', isCurrent && 'is-current')}
                key={`${index}-${text}`}
              >
                <span className="ai-thinking__step-icon" aria-hidden>
                  {isCurrent
                    ? <LoaderCircle size={14} strokeWidth={1.8} />
                    : <Check size={13} strokeWidth={2} />}
                </span>
                <span>{text.replace(/…$/, '')}</span>
              </div>
            )
          })}
        </div>
      </div>

      <div className="ai-thinking__footer">
        Evidence is checked against the job criteria before each score is published.
      </div>
    </div>
  )
}

export default AILoadingState
