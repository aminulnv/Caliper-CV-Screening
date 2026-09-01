// @ts-nocheck
// Page: Processed CVs hub (screening history)
import React from 'react'
import { Link } from 'react-router-dom'
import {
  Btn,
  Icon,
  RunStatusBadge,
  PageError,
  PageLoading,
  Badge,
} from '@/caliper/ui'
import { api } from '@/services/api'
import type { RunListItem, WorkspaceMember } from '@/services/api'
import { RunAccessControl } from '@/caliper/components/RunAccessControl'
import { useAuth } from '@/contexts/AuthContext'
import {
  formatRunDate,
  formatRunDuration,
  formatRunError,
  runCreatedAt,
  runCvCount,
  runDateSortKey,
  runDurationSortKey,
  runScoreRange,
} from '@/lib/run-display'
import { matchesTextQuery } from '@/lib/text-search'
import { memberUserId, parseSharedUserIds, isRunSharedWithViewer } from '@/lib/run-share'

const FILTERS = [
  { value: 'all', label: 'All', icon: 'layers' },
  { value: 'shared', label: 'Shared', icon: 'share' },
  { value: 'completed', label: 'Completed', icon: 'check' },
  { value: 'in_progress', label: 'Active', icon: 'play' },
  { value: 'queued', label: 'Queued', icon: 'clock' },
  { value: 'failed', label: 'Failed', icon: 'alert' },
]

const SORT_OPTIONS = [
  { value: 'recent', label: 'Most Recent' },
  { value: 'cvs', label: 'Most CVs' },
  { value: 'score', label: 'Highest Score' },
  { value: 'duration', label: 'Longest Run' },
]

function runJobTitle(run) {
  return run.job_profiles?.name ?? run.job_id ?? run.jobId ?? 'Untitled Job'
}

function fitScoreFill(min, max) {
  const safeMin = Math.max(0, Math.min(100, min))
  const safeMax = Math.max(safeMin, Math.min(100, max))
  const span = Math.max(safeMax - safeMin, 0.001)
  return {
    left: `${safeMin}%`,
    right: `${100 - safeMax}%`,
    bgSize: `${(100 / span) * 100}%`,
    bgPos: `${span >= 100 ? 0 : (safeMin / (100 - span)) * 100}%`,
  }
}

function sortRunsList(list, sortKey) {
  return [...list].sort((a, b) => {
    if (sortKey === 'cvs') return runCvCount(b) - runCvCount(a)
    if (sortKey === 'score') {
      const aMax = runScoreRange(a)?.[1] ?? -1
      const bMax = runScoreRange(b)?.[1] ?? -1
      return bMax - aMax
    }
    if (sortKey === 'duration') return runDurationSortKey(b) - runDurationSortKey(a)
    return runDateSortKey(b) - runDateSortKey(a)
  })
}

function RunFitScore({ min, max }) {
  const fill = fitScoreFill(min, max)
  return (
    <div className="runs-hub-card__fit">
      <div className="runs-hub-card__fit-head">
        <span className="runs-hub-card__fit-label">Fit Score</span>
        <span className="runs-hub-card__fit-range">
          <b>{min}</b>
          {' to '}
          <b>{max}</b>
        </span>
      </div>
      <div className="runs-hub-card__fit-track" aria-hidden>
        <div
          className="runs-hub-card__fit-fill"
          style={{
            left: fill.left,
            right: fill.right,
            backgroundSize: `${fill.bgSize} 100%`,
            backgroundPosition: `${fill.bgPos} 0`,
          }}
        />
      </div>
    </div>
  )
}

function RunHubCard({
  run,
  view,
  isOpenable,
  displayName,
  avatarUrl,
  user,
  members,
  membersLoading,
  shareOpen,
  onOpenShare,
  onCloseShare,
  onToggleShare,
}) {
  const scoreRange = runScoreRange(run)
  const shared = isRunSharedWithViewer(run)
  const errorLabel = formatRunError(run.error_message)
  const failed = run.status === 'failed'
  const completed = run.status === 'completed'
  const dept = run.job_profiles?.dept
  const duration =
    run.status === 'in_progress' ? 'In Progress' : formatRunDuration(run)

  return (
    <article
      className={[
        'runs-hub-card',
        view === 'list' ? 'runs-hub-card--list' : '',
        failed ? 'runs-hub-card--failed' : '',
        isOpenable ? 'runs-hub-card--openable' : '',
      ].filter(Boolean).join(' ')}
      {...(isOpenable ? { 'data-icon-host': true } : {})}
    >
      <Link
        to={`/runs/${encodeURIComponent(run.id)}`}
        className="runs-hub-card__main"
        aria-label={`Open Run ${runJobTitle(run)}`}
      >
        <div className="runs-hub-card__top">
          <div className="runs-hub-card__badges">
            <RunStatusBadge s={run.status} />
            {shared && <Badge tone="info" dot>Shared</Badge>}
          </div>
          <Icon name="chevron-right" size={16} className="runs-hub-card__chevron" />
        </div>

        <h2 className="runs-hub-card__title">{runJobTitle(run)}</h2>
        {dept ? (
          <div className="runs-hub-card__meta muted">
            <span>{dept}</span>
          </div>
        ) : null}

        <div className="runs-hub-card__stats">
          <div className="runs-hub-card__stat">
            <div className="runs-hub-card__stat-val">{runCvCount(run)}</div>
            <div className="runs-hub-card__stat-lbl">CVs</div>
          </div>
          <div className="runs-hub-card__stat-divider" aria-hidden />
          <div className="runs-hub-card__stat">
            <div className="runs-hub-card__stat-val runs-hub-card__stat-val--sm">{duration}</div>
            <div className="runs-hub-card__stat-lbl">Duration</div>
          </div>
          <div className="runs-hub-card__stat-divider" aria-hidden />
          <div className="runs-hub-card__stat">
            <div className="runs-hub-card__stat-val runs-hub-card__stat-val--sm">{formatRunDate(run)}</div>
            <div className="runs-hub-card__stat-lbl">Date</div>
          </div>
        </div>

        {failed && errorLabel ? (
          <div className="runs-hub-card__error">
            <Icon name="alert" size={15} />
            <span title={run.error_message}>{errorLabel}</span>
          </div>
        ) : null}

        {completed && scoreRange ? (
          <RunFitScore min={scoreRange[0]} max={scoreRange[1]} />
        ) : null}
      </Link>

      <div
        className="runs-hub-card__access"
        onClick={(e) => e.stopPropagation()}
        onKeyDown={(e) => e.stopPropagation()}
      >
        <RunAccessControl
          run={run}
          currentUserName={displayName}
          currentUserEmail={user?.email}
          currentUserAvatar={avatarUrl}
          members={members}
          membersLoading={membersLoading}
          open={shareOpen}
          onOpen={() => onOpenShare(run.id)}
          onClose={onCloseShare}
          onToggleShare={(member) => onToggleShare(run.id, member)}
        />
      </div>
    </article>
  )
}

function RunsPage({ go }) {
  const { displayName, avatarUrl, user } = useAuth()
  const [filter, setFilter] = React.useState('all')
  const [sort, setSort] = React.useState('recent')
  const [view, setView] = React.useState(() => {
    try {
      return sessionStorage.getItem('caliper.runs.view') === 'list' ? 'list' : 'grid'
    } catch {
      return 'grid'
    }
  })
  const [runs, setRuns] = React.useState<RunListItem[]>([])
  const [loading, setLoading] = React.useState(true)
  const [error, setError] = React.useState<string | null>(null)
  const [shareMenuRunId, setShareMenuRunId] = React.useState<string | null>(null)
  const [members, setMembers] = React.useState<WorkspaceMember[] | null>(null)
  const [membersLoading, setMembersLoading] = React.useState(false)
  const [runSearchQuery, setRunSearchQuery] = React.useState('')
  const [sharedBannerDismissed, setSharedBannerDismissed] = React.useState(() => {
    try {
      return sessionStorage.getItem('caliper.runs.sharedBannerDismissed') === '1'
    } catch {
      return false
    }
  })

  React.useEffect(() => {
    api.runs.list()
      .then(setRuns)
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false))
  }, [])

  const hasActiveRuns = runs.some((r) => r.status === 'in_progress' || r.status === 'queued')
  React.useEffect(() => {
    if (!hasActiveRuns) return
    const interval = setInterval(() => {
      api.runs.list()
        .then(setRuns)
        .catch(() => {})
    }, 3000)
    return () => clearInterval(interval)
  }, [hasActiveRuns])

  const setViewMode = (next) => {
    setView(next)
    try {
      sessionStorage.setItem('caliper.runs.view', next)
    } catch {
      /* ignore */
    }
  }

  const isRunOpenable = (run) =>
    run.status === 'completed' || run.status === 'in_progress' || run.status === 'failed' || run.status === 'queued'

  const openShareMenu = (runId: string) => {
    setShareMenuRunId(runId)
    if (!members && !membersLoading) {
      setMembersLoading(true)
      api.workspace.listMembers()
        .then((res) => setMembers(res.members))
        .catch(() => setMembers([]))
        .finally(() => setMembersLoading(false))
    }
  }

  const toggleShare = (runId, member) => {
    const memberId = memberUserId(member)
    if (!memberId) return

    let nextIds
    let rollback

    setRuns((prev) => {
      const run = prev.find((item) => item.id === runId)
      if (!run) return prev

      const current = parseSharedUserIds(run.shared_user_ids, run.shared_users)
      const currentShared = Array.isArray(run.shared_users) ? run.shared_users : []
      rollback = { shared_user_ids: current, shared_users: currentShared }

      const isRemoving = current.some((id) => String(id) === memberId)
      nextIds = isRemoving
        ? current.filter((id) => String(id) !== memberId)
        : [...current, memberId]
      const nextShared = isRemoving
        ? currentShared.filter((u) => String(u.user_id ?? u.userId) !== memberId)
        : [...currentShared, {
            user_id: memberId,
            name: member.name,
            email: member.email,
            avatar_url: member.avatar_url,
          }]

      return prev.map((item) => (
        item.id === runId ? { ...item, shared_user_ids: nextIds, shared_users: nextShared } : item
      ))
    })

    if (!nextIds) return

    api.runs.setShares(runId, nextIds).catch(() => {
      if (!rollback) return
      setRuns((prev) => prev.map((item) => (
        item.id === runId ? { ...item, ...rollback } : item
      )))
    })
  }

  const sharedRuns = runs.filter((r) => isRunSharedWithViewer(r))
  const completedCount = runs.filter((r) => r.status === 'completed').length
  const inProgressCount = runs.filter((r) => r.status === 'in_progress').length
  const queuedCount = runs.filter((r) => r.status === 'queued').length
  const failedCount = runs.filter((r) => r.status === 'failed').length

  const filterCounts = {
    all: runs.length,
    shared: sharedRuns.length,
    completed: completedCount,
    in_progress: inProgressCount,
    queued: queuedCount,
    failed: failedCount,
  }

  const filtered = runs.filter((r) => {
    if (filter === 'shared') return isRunSharedWithViewer(r)
    if (filter === 'all') return true
    return r.status === filter
  })

  const dismissSharedBanner = () => {
    setSharedBannerDismissed(true)
    try {
      sessionStorage.setItem('caliper.runs.sharedBannerDismissed', '1')
    } catch {
      /* ignore */
    }
  }

  const searchFiltered = React.useMemo(() => {
    const q = runSearchQuery.trim()
    if (!q) return filtered
    return filtered.filter((r) =>
      matchesTextQuery(q, [
        r.id,
        r.job_profiles?.name,
        r.job_profiles?.dept,
        r.job_id,
        r.owner_name,
        r.owner_id,
        r.run_note,
        r.status,
        r.model_used,
      ]),
    )
  }, [filtered, runSearchQuery])

  const displayRuns = React.useMemo(() => {
    const sorted = sortRunsList(searchFiltered, sort)
    if (filter !== 'all' || runSearchQuery.trim() || sort !== 'recent') return sorted
    const shared = sorted.filter((r) => isRunSharedWithViewer(r))
    const own = sorted.filter((r) => !isRunSharedWithViewer(r))
    return [...shared, ...own]
  }, [searchFiltered, sort, filter, runSearchQuery])

  const thisMonth = runs.filter((r) => {
    const d = runCreatedAt(r)
    if (!d) return false
    const now = new Date()
    return d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear()
  })
  const avgCvs = runs.length
    ? Math.round(runs.reduce((s, r) => s + runCvCount(r), 0) / runs.length)
    : 0

  const clearFilters = () => {
    setFilter('all')
    setRunSearchQuery('')
  }

  if (loading) {
    return (
      <div className="page runs-hub page--loading" aria-busy="true">
        <PageLoading title="Loading Processed CVs" message="Fetching Screening Runs…" />
      </div>
    )
  }

  if (error) {
    return (
      <div className="page runs-hub">
        <PageError message={error} onRetry={() => window.location.reload()} />
      </div>
    )
  }

  return (
    <div className="page runs-hub">
      <div className="runs-hub-kpi" role="group" aria-label="Run Summary">
        <div className="runs-hub-kpi__cell" data-icon-host>
          <span className="runs-hub-kpi__icon runs-hub-kpi__icon--brand" aria-hidden>
            <Icon name="history" size={18} />
          </span>
          <div>
            <div className="runs-hub-kpi__lbl">This Month</div>
            <div className="runs-hub-kpi__val">
              {thisMonth.length}
              <span className="runs-hub-kpi__unit">
                {' '}
                {thisMonth.length === 1 ? 'run' : 'runs'}
              </span>
            </div>
          </div>
        </div>
        <div className="runs-hub-kpi__divider" aria-hidden />
        <div className="runs-hub-kpi__cell" data-icon-host>
          <span className="runs-hub-kpi__icon runs-hub-kpi__icon--info" aria-hidden>
            <Icon name="doc" size={18} />
          </span>
          <div>
            <div className="runs-hub-kpi__lbl">Avg CVs / Run</div>
            <div className="runs-hub-kpi__val">{avgCvs || '-'}</div>
          </div>
        </div>
        <div className="runs-hub-kpi__divider" aria-hidden />
        <div className="runs-hub-kpi__cell" data-icon-host>
          <span className="runs-hub-kpi__icon runs-hub-kpi__icon--ok" aria-hidden>
            <Icon name="play" size={18} />
          </span>
          <div>
            <div className="runs-hub-kpi__lbl">Total Runs</div>
            <div className="runs-hub-kpi__val">{runs.length}</div>
          </div>
        </div>
      </div>

      {sharedRuns.length > 0 && !sharedBannerDismissed && filter !== 'shared' && !runSearchQuery.trim() && (
        <div className="runs-hub-banner" role="status">
          <span className="runs-hub-banner__icon" aria-hidden>
            <Icon name="share" size={15} />
          </span>
          <div className="runs-hub-banner__text">
            <strong>{sharedRuns.length}</strong>
            {' '}
            run{sharedRuns.length === 1 ? '' : 's'} shared with you
            {' · '}
            <button type="button" className="runs-hub-banner__link" onClick={() => setFilter('shared')}>
              View shared
            </button>
          </div>
          <button
            type="button"
            className="runs-hub-banner__dismiss"
            aria-label="Dismiss Shared Runs Notice"
            onClick={dismissSharedBanner}
          >
            <Icon name="x" size={16} />
          </button>
        </div>
      )}

      <div className="runs-hub-toolbar">
        <label className="runs-hub-search">
          <Icon name="search" size={15} className="muted" aria-hidden />
          <input
            className="runs-hub-search__input"
            type="search"
            value={runSearchQuery}
            onChange={(e) => setRunSearchQuery(e.target.value)}
            placeholder="Search Runs by Job, Owner…"
            aria-label="Search Runs"
          />
        </label>

        <div className="runs-hub-filters" role="group" aria-label="Filter Runs">
          {FILTERS.map((f) => {
            const active = filter === f.value
            return (
              <button
                key={f.value}
                type="button"
                className={`runs-hub-filter${active ? ' runs-hub-filter--on' : ''}`}
                aria-pressed={active}
                onClick={() => setFilter(f.value)}
              >
                <Icon name={f.icon} size={14} className="runs-hub-filter__icon" aria-hidden />
                {f.label}
                <span className="runs-hub-filter__count">{filterCounts[f.value]}</span>
              </button>
            )
          })}
        </div>

        <div className="runs-hub-toolbar__end">
          <label className="runs-hub-sort">
            <span className="runs-hub-sort__lbl">Sort</span>
            <select
              className="runs-hub-sort__select"
              value={sort}
              onChange={(e) => setSort(e.target.value)}
              aria-label="Sort Runs"
            >
              {SORT_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>{opt.label}</option>
              ))}
            </select>
            <Icon name="chevron-down" size={14} className="runs-hub-sort__caret" aria-hidden />
          </label>

          <div className="runs-hub-view" role="group" aria-label="View Mode">
            <button
              type="button"
              className={`runs-hub-view__btn${view === 'grid' ? ' runs-hub-view__btn--on' : ''}`}
              aria-pressed={view === 'grid'}
              title="Grid View"
              onClick={() => setViewMode('grid')}
            >
              <Icon name="grid" size={16} />
            </button>
            <button
              type="button"
              className={`runs-hub-view__btn${view === 'list' ? ' runs-hub-view__btn--on' : ''}`}
              aria-pressed={view === 'list'}
              title="List View"
              onClick={() => setViewMode('list')}
            >
              <Icon name="list" size={16} />
            </button>
          </div>

          <Btn icon="briefcase" variant="primary" size="sm" onClick={() => go('profiles')}>
            Jobs
          </Btn>
        </div>
      </div>

      {displayRuns.length === 0 ? (
        <div className="runs-hub-empty">
          <div className="runs-hub-empty__icon" aria-hidden>
            <Icon name="search" size={24} />
          </div>
          <div className="runs-hub-empty__title">
            {runs.length === 0 ? 'No Screenings Yet' : 'No Runs Match Your Filters'}
          </div>
          <p className="runs-hub-empty__copy muted">
            {runs.length === 0
              ? 'Start a Screening Run from a Job to See Processed CVs Here.'
              : 'Try a Different Search Term or Clear the Active Filter to See All Your Processed CV Runs.'}
          </p>
          {runs.length === 0 ? (
            <Btn variant="default" onClick={() => go('profiles')}>Open Jobs</Btn>
          ) : (
            <Btn variant="default" onClick={clearFilters}>Clear Filters</Btn>
          )}
        </div>
      ) : (
        <div className={`runs-hub-grid${view === 'list' ? ' runs-hub-grid--list' : ''}`}>
          {displayRuns.map((r) => (
            <RunHubCard
              key={r.id}
              run={r}
              view={view}
              isOpenable={isRunOpenable(r)}
              displayName={displayName}
              avatarUrl={avatarUrl}
              user={user}
              members={members}
              membersLoading={membersLoading}
              shareOpen={shareMenuRunId === r.id}
              onOpenShare={openShareMenu}
              onCloseShare={() => setShareMenuRunId(null)}
              onToggleShare={toggleShare}
            />
          ))}
        </div>
      )}

      <p className="jobs-footer-meta">
        Showing {displayRuns.length} of {runs.length} runs
      </p>
    </div>
  )
}

export default RunsPage
