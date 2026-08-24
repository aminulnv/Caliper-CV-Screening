// @ts-nocheck
import React from 'react'
import { matchesTextQuery } from '@/lib/text-search'
import { JobsPanel } from '@/caliper/components/jobs/JobsPanel'
import { Icon, PageEmpty, RunStatusBadge } from '@/caliper/ui'

function RunsPane({ runs, go, onOpenRunSheet, canEdit = true }) {
  const [runQuery, setRunQuery] = React.useState('');

  const filteredRuns = React.useMemo(() => {
    const q = runQuery.trim();
    if (!q) return runs;
    return runs.filter((r) =>
      matchesTextQuery(q, [
        r.id,
        r.date,
        r.owner,
        r.status,
        r.cvs != null ? String(r.cvs) : null,
        r.scoreRange ? `${r.scoreRange[0]}-${r.scoreRange[1]}` : null,
      ]),
    );
  }, [runs, runQuery]);

  if (runs.length === 0) {
    return (
      <JobsPanel icon="history" title="Screening runs" sub="Each run scores CVs against this job's criteria.">
        <PageEmpty
          icon="list"
          title="No screening runs yet"
          description={canEdit
            ? 'Start one to score CVs for this job.'
            : 'You can view completed runs here once an editor or admin starts screening for this job.'}
          actionLabel="Run screening"
          onAction={canEdit ? () => onOpenRunSheet && onOpenRunSheet() : undefined}
          actionDisabled={!canEdit}
        />
      </JobsPanel>
    );
  }
  return (
    <JobsPanel
      icon="history"
      title="Screening runs"
      sub={`${runs.length} run${runs.length === 1 ? '' : 's'} for this job`}
      flush
      className="jobs-panel--runs"
    >
      <div className="runs-pane">
        <div className="runs-pane__toolbar">
          <div className="jobs-toolbar__search runs-pane__search">
            <Icon name="search" size={16} className="jobs-toolbar__search-icon" aria-hidden />
            <input
              className="inp"
              type="search"
              placeholder="Search runs by ID, owner, status…"
              value={runQuery}
              onChange={(e) => setRunQuery(e.target.value)}
              aria-label="Search runs"
            />
          </div>
          {runQuery.trim() && filteredRuns.length === 0 && (
            <p className="muted runs-pane__empty">No runs match “{runQuery.trim()}”.</p>
          )}
        </div>

        <div className="tbl-wrap runs-pane__table-wrap">
          <table className="tbl tbl--fixed runs-pane-table">
            <colgroup>
              <col style={{ width: '22%' }} />
              <col style={{ width: '14%' }} />
              <col style={{ width: '8%' }} />
              <col style={{ width: '18%' }} />
              <col style={{ width: '12%' }} />
              <col style={{ width: '12%' }} />
              <col style={{ width: '14%' }} />
              <col style={{ width: '40px' }} />
            </colgroup>
            <thead>
              <tr>
                <th>Run ID</th>
                <th>Date</th>
                <th className="col-right">CVs</th>
                <th>Score range</th>
                <th>Duration</th>
                <th>Owner</th>
                <th>Status</th>
                <th><span className="sr-only">Open</span></th>
              </tr>
            </thead>
            <tbody>
              {filteredRuns.map(r => (
                <tr key={r.id} className="is-clickable" onClick={() => go('results', r.id)}>
                  <td className="col-num muted runs-pane-table__id">
                    <span className="cell-truncate">{r.id}</span>
                  </td>
                  <td className="mono muted runs-pane-table__date">{r.date}</td>
                  <td className="col-num col-right mono">{r.cvs}</td>
                  <td className="runs-pane-table__score-cell">
                    {r.scoreRange ? (
                      <div className="runs-pane-table__score">
                        <span className="mono tnum">{r.scoreRange[0]}</span>
                        <span
                          className="runs-pane-table__score-bar"
                          style={{
                            background: `linear-gradient(90deg, var(--bad) 0%, var(--warn) ${r.scoreRange[0]}%, var(--ok) ${r.scoreRange[1]}%, var(--line-soft) ${r.scoreRange[1]}%)`,
                          }}
                        />
                        <span className="mono tnum">{r.scoreRange[1]}</span>
                      </div>
                    ) : (
                      <span className="muted">—</span>
                    )}
                  </td>
                  <td className="mono runs-pane-table__duration">{r.duration}</td>
                  <td className="muted runs-pane-table__owner">
                    <span className="cell-truncate">{r.owner}</span>
                  </td>
                  <td><RunStatusBadge s={r.status}/></td>
                  <td className="runs-pane-table__open">
                    <Icon name="chevron-right" size={14} className="muted" aria-hidden />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </JobsPanel>
  );
}

export { RunsPane }
