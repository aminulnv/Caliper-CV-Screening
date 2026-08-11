// @ts-nocheck
// Page — Runs hub (all screening history)
import React from 'react'
import { Btn, Icon, Segmented, RunStatusBadge, PageError, PageEmpty, Badge, KpiStrip, PageToolbar, PageToolbarSearch, DataTable, TableSkeleton, ListCardSkeleton } from '@/caliper/ui'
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

const RUN_TABLE_SORT_KEYS = {
  id: 'id',
  job: 'job',
  date: 'date',
  cvs: 'cvs',
  scoreRange: 'scoreRange',
  duration: 'duration',
  status: 'status',
};

function runSortValue(run, key) {
  switch (key) {
    case RUN_TABLE_SORT_KEYS.id:
      return run.id?.toLowerCase() ?? '';
    case RUN_TABLE_SORT_KEYS.job:
      return (run.job_profiles?.name ?? run.job_id ?? run.jobId ?? '').toLowerCase();
    case RUN_TABLE_SORT_KEYS.date:
      return runDateSortKey(run);
    case RUN_TABLE_SORT_KEYS.cvs:
      return runCvCount(run);
    case RUN_TABLE_SORT_KEYS.scoreRange: {
      const range = runScoreRange(run);
      return range ? range[1] : -1;
    }
    case RUN_TABLE_SORT_KEYS.duration:
      return runDurationSortKey(run);
    case RUN_TABLE_SORT_KEYS.status:
      return run.status ?? '';
    default:
      return '';
  }
}

function compareRunSortValues(a, b) {
  const aNum = typeof a === 'number';
  const bNum = typeof b === 'number';
  if (aNum && bNum) return a - b;
  return String(a).localeCompare(String(b), undefined, { sensitivity: 'base', numeric: true });
}

function isRunDateSortKey(key) {
  return key === RUN_TABLE_SORT_KEYS.date || key === RUN_TABLE_SORT_KEYS.duration;
}

function compareRunDateSortValues(a, b, dir) {
  const aEmpty = a <= 0;
  const bEmpty = b <= 0;
  if (aEmpty && bEmpty) return 0;
  if (aEmpty) return 1;
  if (bEmpty) return -1;
  return dir === 'asc' ? a - b : b - a;
}

function sortRuns(list, sortState) {
  if (!sortState) return list;
  return [...list].sort((a, b) => {
    const va = runSortValue(a, sortState.key);
    const vb = runSortValue(b, sortState.key);
    if (isRunDateSortKey(sortState.key)) {
      return compareRunDateSortValues(va, vb, sortState.dir);
    }
    const mult = sortState.dir === 'asc' ? 1 : -1;
    return mult * compareRunSortValues(va, vb);
  });
}

function cycleRunTableSort(prev, key) {
  if (prev?.key !== key) return { key, dir: 'desc' };
  if (prev.dir === 'desc') return { key, dir: 'asc' };
  return null;
}

function RunsSortableTh({ label, sortKey, sortState, onSort, style, className }) {
  const active = sortState?.key === sortKey;
  const dir = active ? sortState.dir : null;
  return (
    <th
      className={[
        'tbl-sort-th',
        active ? 'tbl-sort-th--active' : '',
        className ?? '',
      ].filter(Boolean).join(' ')}
      style={style}
      aria-sort={active ? (dir === 'asc' ? 'ascending' : 'descending') : 'none'}
    >
      <button type="button" className="tbl-sort-btn" onClick={() => onSort(sortKey)}>
        <span>{label}</span>
        {active && (
          <span className="tbl-sort-indicator" aria-hidden>
            {dir === 'desc' ? '↓' : '↑'}
          </span>
        )}
      </button>
    </th>
  );
}

function runJobTitle(run) {
  return run.job_profiles?.name ?? run.job_id ?? run.jobId ?? 'Untitled job'
}

function runJobMeta(run, { shared } = {}) {
  const parts = []
  if (run.job_profiles?.dept) parts.push(run.job_profiles.dept)
  if (shared && run.owner_name) parts.push(`From ${run.owner_name}`)
  return parts.join(' · ')
}

function RunListCard({ run, onOpen, isOpenable }) {
  const scoreRange = runScoreRange(run)
  const shared = isRunSharedWithViewer(run)
  const meta = runJobMeta(run, { shared })
  const errorLabel = formatRunError(run.error_message)
  return (
    <button
      type="button"
      className="runs-list-card"
      onClick={() => isOpenable && onOpen(run)}
      disabled={!isOpenable}
    >
      <div className="runs-list-card__head">
        <div className="runs-list-card__title-block">
          <div className="runs-list-card__title">{runJobTitle(run)}</div>
          {shared && <Badge tone="info" dot>Shared</Badge>}
        </div>
        <RunStatusBadge s={run.status} />
      </div>
      <div className="runs-list-card__meta muted">
        <span className="mono">{run.id}</span>
        {meta ? <span> · {meta}</span> : null}
      </div>
      <div className="runs-list-card__stats">
        <span>{formatRunDate(run)}</span>
        <span>{runCvCount(run)} CVs</span>
        {scoreRange && <span>{scoreRange[0]}–{scoreRange[1]}</span>}
        {errorLabel && (
          <span className="runs-list-card__error" title={run.error_message}>{errorLabel}</span>
        )}
      </div>
    </button>
  )
}

function RunsPage({ go }) {
  const { displayName, avatarUrl, user } = useAuth();
  const [filter, setFilter] = React.useState('all');
  const [runs, setRuns] = React.useState<RunListItem[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const [shareMenuRunId, setShareMenuRunId] = React.useState<string | null>(null);
  const [members, setMembers] = React.useState<WorkspaceMember[] | null>(null);
  const [membersLoading, setMembersLoading] = React.useState(false);
  const [sortState, setSortState] = React.useState(null);
  const [runSearchQuery, setRunSearchQuery] = React.useState('');
  const [sharedBannerDismissed, setSharedBannerDismissed] = React.useState(() => {
    try {
      return sessionStorage.getItem('caliper.runs.sharedBannerDismissed') === '1';
    } catch {
      return false;
    }
  });

  React.useEffect(() => {
    api.runs.list()
      .then(setRuns)
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  }, []);

  const hasActiveRuns = runs.some((r) => r.status === 'in_progress' || r.status === 'queued');
  React.useEffect(() => {
    if (!hasActiveRuns) return;
    const interval = setInterval(() => {
      api.runs.list()
        .then(setRuns)
        .catch(() => {});
    }, 3000);
    return () => clearInterval(interval);
  }, [hasActiveRuns]);

  const openRun = (run) => {
    if (run.status === 'completed' || run.status === 'in_progress' || run.status === 'failed' || run.status === 'queued') {
      go('results', run.id);
    }
  };
  const isRunOpenable = (run) =>
    run.status === 'completed' || run.status === 'in_progress' || run.status === 'failed' || run.status === 'queued';

  const openShareMenu = (runId: string) => {
    setShareMenuRunId(runId);
    if (!members && !membersLoading) {
      setMembersLoading(true);
      api.workspace.listMembers()
        .then((res) => setMembers(res.members))
        .catch(() => setMembers([]))
        .finally(() => setMembersLoading(false));
    }
  };

  const toggleShare = (runId, member) => {
    const memberId = memberUserId(member);
    if (!memberId) return;

    let nextIds;
    let rollback;

    setRuns((prev) => {
      const run = prev.find((item) => item.id === runId);
      if (!run) return prev;

      const current = parseSharedUserIds(run.shared_user_ids, run.shared_users);
      const currentShared = Array.isArray(run.shared_users) ? run.shared_users : [];
      rollback = { shared_user_ids: current, shared_users: currentShared };

      const isRemoving = current.some((id) => String(id) === memberId);
      nextIds = isRemoving
        ? current.filter((id) => String(id) !== memberId)
        : [...current, memberId];
      const nextShared = isRemoving
        ? currentShared.filter((u) => String(u.user_id ?? u.userId) !== memberId)
        : [...currentShared, {
            user_id: memberId,
            name: member.name,
            email: member.email,
            avatar_url: member.avatar_url,
          }];

      return prev.map((item) => (
        item.id === runId ? { ...item, shared_user_ids: nextIds, shared_users: nextShared } : item
      ));
    });

    if (!nextIds) return;

    api.runs.setShares(runId, nextIds).catch(() => {
      if (!rollback) return;
      setRuns((prev) => prev.map((item) => (
        item.id === runId ? { ...item, ...rollback } : item
      )));
    });
  };

  const sharedRuns = runs.filter((r) => isRunSharedWithViewer(r));
  const completedCount = runs.filter((r) => r.status === 'completed').length;
  const inProgressCount = runs.filter((r) => r.status === 'in_progress').length;
  const queuedCount = runs.filter((r) => r.status === 'queued').length;
  const failedCount = runs.filter((r) => r.status === 'failed').length;
  const filtered = runs.filter((r) => {
    if (filter === 'shared') return isRunSharedWithViewer(r);
    if (filter === 'all') return true;
    return r.status === filter;
  });
  const dismissSharedBanner = () => {
    setSharedBannerDismissed(true);
    try {
      sessionStorage.setItem('caliper.runs.sharedBannerDismissed', '1');
    } catch {
      /* ignore */
    }
  };
  const searchFiltered = React.useMemo(() => {
    const q = runSearchQuery.trim();
    if (!q) return filtered;
    return filtered.filter((r) =>
      matchesTextQuery(q, [
        r.id,
        r.job_profiles?.name,
        r.job_id,
        r.owner_name,
        r.owner_id,
        r.run_note,
        r.status,
        r.model_used,
      ]),
    );
  }, [filtered, runSearchQuery]);
  const displayRuns = React.useMemo(() => {
    const sorted = sortRuns(searchFiltered, sortState);
    if (sortState || filter !== 'all' || runSearchQuery.trim()) return sorted;
    const shared = sorted.filter((r) => isRunSharedWithViewer(r));
    const own = sorted.filter((r) => !isRunSharedWithViewer(r));
    return [...shared, ...own];
  }, [searchFiltered, sortState, filter, runSearchQuery]);

  const handleSort = (key) => {
    setSortState((prev) => cycleRunTableSort(prev, key));
  };

  const thisMonth = runs.filter((r) => {
    const d = runCreatedAt(r);
    if (!d) return false;
    const now = new Date();
    return d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear();
  });
  const avgCvs = runs.length
    ? Math.round(runs.reduce((s, r) => s + runCvCount(r), 0) / runs.length)
    : 0;

  if (loading) {
    return (
      <div className="page" aria-busy="true">
        <KpiStrip
          columns={3}
          items={[
            { key: 'month', label: 'This month', value: '—' },
            { key: 'avg', label: 'Avg. CVs / run', value: '—' },
            { key: 'total', label: 'Total runs', value: '—' },
          ]}
        />
        <div className="card">
          <div className="runs-table-wrap runs-table-wrap--desktop">
            <TableSkeleton rows={8} columns={6} />
          </div>
          <div className="runs-list-cards runs-list-cards--mobile">
            <ListCardSkeleton count={5} />
          </div>
        </div>
      </div>
    )
  }
  if (error) {
    return (
      <div className="page">
        <div className="card">
          <PageError message={error} onRetry={() => window.location.reload()} />
        </div>
      </div>
    )
  }

  return (
    <div className="page">
      <KpiStrip
        columns={3}
        items={[
          { key: 'month', label: 'This month', value: String(thisMonth.length) },
          { key: 'avg', label: 'Avg. CVs / run', value: avgCvs ? String(avgCvs) : '—' },
          { key: 'total', label: 'Total runs', value: String(runs.length) },
        ]}
      />

      <PageToolbar className="jobs-toolbar">
        {sharedRuns.length > 0 && !sharedBannerDismissed && filter !== 'shared' && !runSearchQuery.trim() && (
          <div className="runs-shared-banner" role="status">
            <span>
              <strong>{sharedRuns.length}</strong> run{sharedRuns.length === 1 ? '' : 's'} shared with you
              {' — '}
              <button type="button" className="runs-shared-banner__link" onClick={() => setFilter('shared')}>
                View shared
              </button>
            </span>
            <button
              type="button"
              className="runs-shared-banner__dismiss"
              aria-label="Dismiss shared runs notice"
              onClick={dismissSharedBanner}
            >
              <Icon name="x" size={14} />
            </button>
          </div>
        )}
        <PageToolbarSearch
          value={runSearchQuery}
          onChange={setRunSearchQuery}
          placeholder="Search runs by ID, job, owner…"
          ariaLabel="Search runs"
        />
        <Segmented value={filter} onChange={setFilter} options={[
          { value: 'all',         label: `All ${runs.length}` },
          { value: 'shared',      label: `Shared ${sharedRuns.length}` },
          { value: 'completed',   label: `Completed ${completedCount}` },
          { value: 'in_progress', label: `Active ${inProgressCount}` },
          { value: 'queued',      label: `Queued ${queuedCount}` },
          { value: 'failed',      label: `Failed ${failedCount}` },
        ]}/>
        <div className="spacer"/>
        <Btn icon="briefcase" variant="primary" size="sm" onClick={() => go('profiles')}>Jobs</Btn>
      </PageToolbar>

      <div className="card runs-panel card--flush card--rows">
        <div className="runs-table-wrap runs-table-wrap--desktop">
        <DataTable variant="runs">
          <thead>
            <tr>
              <RunsSortableTh
                label="Job"
                sortKey={RUN_TABLE_SORT_KEYS.job}
                sortState={sortState}
                onSort={handleSort}
              />
              <RunsSortableTh
                label="Date"
                sortKey={RUN_TABLE_SORT_KEYS.date}
                sortState={sortState}
                onSort={handleSort}
                style={{ width: 108 }}
              />
              <RunsSortableTh
                label="CVs"
                sortKey={RUN_TABLE_SORT_KEYS.cvs}
                sortState={sortState}
                onSort={handleSort}
                style={{ width: 68 }}
                className="col-right"
              />
              <RunsSortableTh
                label="Score range"
                sortKey={RUN_TABLE_SORT_KEYS.scoreRange}
                sortState={sortState}
                onSort={handleSort}
                style={{ width: 140 }}
              />
              <RunsSortableTh
                label="Duration"
                sortKey={RUN_TABLE_SORT_KEYS.duration}
                sortState={sortState}
                onSort={handleSort}
                style={{ width: 92 }}
              />
              <RunsSortableTh
                label="Status"
                sortKey={RUN_TABLE_SORT_KEYS.status}
                sortState={sortState}
                onSort={handleSort}
                style={{ width: 140 }}
              />
              <th style={{ width: 152 }}>Access</th>
              <th style={{ width: 36 }}><span className="sr-only">Open</span></th>
            </tr>
          </thead>
          <tbody>
            {displayRuns.length === 0 && (
              <tr>
                <td colSpan={8}>
                  <PageEmpty
                    icon="play"
                    title={runs.length === 0 ? 'No runs yet' : 'No runs match your search'}
                    description={
                      runs.length === 0
                        ? 'Start a screening run from a job to see processed CVs here.'
                        : 'Try a different search term or status filter.'
                    }
                    actionLabel={runs.length === 0 ? 'Go to jobs' : undefined}
                    onAction={runs.length === 0 ? () => go('profiles') : undefined}
                  />
                </td>
              </tr>
            )}
            {displayRuns.map((r) => {
              const scoreRange = runScoreRange(r);
              const shared = isRunSharedWithViewer(r);
              const meta = runJobMeta(r, { shared });
              const errorLabel = formatRunError(r.error_message);
              return (
              <tr
                key={r.id}
                className={isRunOpenable(r) ? 'is-clickable' : ''}
                onClick={(e) => {
                  if (e.target.closest('.run-access-control')) return;
                  openRun(r);
                }}
                onKeyDown={(e) => {
                  if (!isRunOpenable(r)) return;
                  if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openRun(r); }
                }}
                tabIndex={isRunOpenable(r) ? 0 : undefined}
                role={isRunOpenable(r) ? 'button' : undefined}
              >
                <td>
                  <div className="runs-table__job">
                    <div className="runs-table__job-title-row">
                      <span className="runs-table__job-title">{runJobTitle(r)}</span>
                      {shared && <Badge tone="info" dot>Shared</Badge>}
                    </div>
                    <div className="runs-table__job-meta">
                      <span className="mono">{r.id}</span>
                      {meta ? <span className="runs-table__job-meta-sep">·</span> : null}
                      {meta ? <span>{meta}</span> : null}
                    </div>
                  </div>
                </td>
                <td className="mono muted" style={{ fontSize: 12.5 }}>{formatRunDate(r)}</td>
                <td className="col-num col-right mono">{runCvCount(r)}</td>
                <td>
                  {scoreRange ? (
                    <div className="runs-table__score">
                      <span className="mono tnum">{scoreRange[0]}</span>
                      <span
                        className="runs-table__score-bar"
                        style={{
                          background: `linear-gradient(90deg, var(--bad) 0%, var(--warn) ${scoreRange[0]}%, var(--ok) ${scoreRange[1]}%, var(--line-soft) ${scoreRange[1]}%)`,
                        }}
                      />
                      <span className="mono tnum">{scoreRange[1]}</span>
                    </div>
                  ) : <span className="muted">—</span>}
                </td>
                <td className="mono muted" style={{ fontSize: 12.5 }}>
                  {r.status === 'in_progress'
                    ? 'In progress…'
                    : formatRunDuration(r)}
                </td>
                <td>
                  <div className="runs-table__status">
                    <RunStatusBadge s={r.status}/>
                    {errorLabel && (
                      <div className="runs-table__error" title={r.error_message}>
                        {errorLabel}
                      </div>
                    )}
                  </div>
                </td>
                <td
                  onClick={(e) => e.stopPropagation()}
                  onKeyDown={(e) => e.stopPropagation()}
                >
                  <RunAccessControl
                    run={r}
                    currentUserName={displayName}
                    currentUserEmail={user?.email}
                    currentUserAvatar={avatarUrl}
                    members={members}
                    membersLoading={membersLoading}
                    open={shareMenuRunId === r.id}
                    onOpen={() => openShareMenu(r.id)}
                    onClose={() => setShareMenuRunId(null)}
                    onToggleShare={(member) => toggleShare(r.id, member)}
                  />
                </td>
                <td>
                  <Icon name="chevron-right" size={14} className="muted"/>
                </td>
              </tr>
            );
            })}
          </tbody>
        </DataTable>
        </div>

        <div className="runs-list-cards runs-list-cards--mobile">
          {displayRuns.length === 0 ? (
            <PageEmpty
              icon="play"
              title={runs.length === 0 ? 'No runs yet' : 'No runs match your search'}
              description="Try a different search term or status filter."
              actionLabel={runs.length === 0 ? 'Go to jobs' : undefined}
              onAction={runs.length === 0 ? () => go('profiles') : undefined}
            />
          ) : (
            displayRuns.map((r) => (
              <RunListCard
                key={r.id}
                run={r}
                isOpenable={isRunOpenable(r)}
                onOpen={openRun}
              />
            ))
          )}
        </div>
      </div>

      <p className="jobs-footer-meta">
        Showing {displayRuns.length} of {runs.length} runs
      </p>
    </div>
  );
}

export default RunsPage;
