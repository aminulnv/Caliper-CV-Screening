// @ts-nocheck
import React from 'react'
import { Icon, PageError, PageLoading } from '@/caliper/ui'
import { api } from '@/services/api'
import { useAuth } from '@/contexts/AuthContext'
import { useCaliperGo } from '@/caliper/CaliperNavContext'
import {
  ACTIVITY_TYPE_FILTERS,
  actorKeyOf,
  groupByDay,
  groupForKind,
  summarize,
} from '@/lib/activity-analytics'
import { ActivityRail } from '@/caliper/components/activity/ActivityRail'
import { ActivityFeed } from '@/caliper/components/activity/ActivityFeed'

function ActivityPage() {
  const { isAdmin } = useAuth()
  const go = useCaliperGo()
  const [entries, setEntries] = React.useState([])
  const [loading, setLoading] = React.useState(true)
  const [error, setError] = React.useState('')
  const [typeFilter, setTypeFilter] = React.useState('all')
  const [personFilter, setPersonFilter] = React.useState(null)
  const [mode, setMode] = React.useState('digest')

  const load = React.useCallback(() => {
    let cancelled = false
    setLoading(true)
    setError('')
    api.activity
      .list(200)
      .then((res) => {
        if (cancelled) return
        setEntries(res.entries ?? [])
      })
      .catch((e) => {
        if (cancelled) return
        setError(e?.message ?? 'Failed to Load Activity')
        setEntries([])
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => { cancelled = true }
  }, [])

  React.useEffect(() => load(), [load])

  // The rail counts describe the whole window, so they stay stable while the
  // feed below is filtered down.
  const summary = React.useMemo(() => summarize(entries), [entries])

  const shown = React.useMemo(() => entries.filter((entry) => {
    if (typeFilter !== 'all' && groupForKind(entry.kind) !== typeFilter) return false
    if (personFilter && actorKeyOf(entry) !== personFilter) return false
    return true
  }), [entries, typeFilter, personFilter])

  const days = React.useMemo(() => groupByDay(shown), [shown])

  const openJob = React.useCallback((jobId) => go('profiles', { job: jobId }), [go])
  const openRun = React.useCallback((runId) => go('results', runId), [go])

  if (loading) {
    return (
      <div className="page activity-page page--loading" aria-busy="true">
        <PageLoading title="Loading Activity" message="Fetching Workspace Activity…" />
      </div>
    )
  }

  if (error) {
    return (
      <div className="page activity-page">
        <PageError message={error} onRetry={load} />
      </div>
    )
  }

  const activeTypeLabel = ACTIVITY_TYPE_FILTERS.find((f) => f.value === typeFilter)?.label
  const activePersonLabel = summary.people.find((p) => p.id === personFilter)?.name
  const isFiltered = typeFilter !== 'all' || personFilter != null

  return (
    <div className="page activity-page activity-layout">
      <ActivityRail
        summary={summary}
        typeFilter={typeFilter}
        onTypeFilter={setTypeFilter}
        personFilter={personFilter}
        onPersonFilter={setPersonFilter}
        showPeople={isAdmin}
        onRefresh={load}
      />

      <main className="activity-main">
        <div className="activity-main__head">
          <div className="activity-main__scope">
            <span className="activity-main__count">
              {shown.length} event{shown.length === 1 ? '' : 's'}
            </span>
            {isFiltered && (
              <button
                type="button"
                className="activity-main__clear"
                onClick={() => { setTypeFilter('all'); setPersonFilter(null) }}
              >
                {[typeFilter !== 'all' ? activeTypeLabel : null, activePersonLabel]
                  .filter(Boolean)
                  .join(' · ')}
                <Icon name="x" size={11} aria-hidden />
              </button>
            )}
          </div>

          <div className="activity-modes" role="group" aria-label="Feed Grouping">
            <button
              type="button"
              className={`activity-modes__btn${mode === 'digest' ? ' is-active' : ''}`}
              aria-pressed={mode === 'digest'}
              onClick={() => setMode('digest')}
            >
              Digest
            </button>
            <button
              type="button"
              className={`activity-modes__btn${mode === 'flat' ? ' is-active' : ''}`}
              aria-pressed={mode === 'flat'}
              onClick={() => setMode('flat')}
            >
              All events
            </button>
          </div>
        </div>

        {shown.length === 0 ? (
          <div className="activity-feed-empty">
            <div className="activity-feed-empty__icon" aria-hidden>
              <Icon name="activity" size={24} />
            </div>
            <div className="activity-feed-empty__title">
              {isFiltered ? 'Nothing Matches This Filter' : 'No Activity Yet'}
            </div>
            <p className="activity-feed-empty__message">
              {isFiltered
                ? 'Try a Different Type or Person, or Clear the Filter to See the Full Log.'
                : isAdmin
                  ? 'Screening Runs, Criteria Changes, Candidate Decisions, and Recruitee Syncs Across Every Job Are Recorded Here Automatically.'
                  : 'Your Screening Runs, Criteria Changes, Candidate Decisions, and Recruitee Syncs Are Recorded Here Automatically.'}
            </p>
          </div>
        ) : (
          <ActivityFeed
            days={days}
            mode={mode}
            onOpenJob={openJob}
            onOpenRun={openRun}
          />
        )}
      </main>
    </div>
  )
}

export default ActivityPage
