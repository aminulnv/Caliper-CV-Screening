// @ts-nocheck
import React from 'react'

/**
 * Dataset overview for the Jobs page — numbers first, one coverage bar each.
 * Counts describe the whole job list, not the active filter, so they stay
 * stable while the user filters and the "missing criteria" card stays actionable.
 */
export function JobsKpiStrip({ kpis, totalJobs = 0, lastRun, filter, onFilterChange }) {
  const { openCount, totalApplicants, totalRuns, needsCriteria } = kpis
  const jobs = Math.max(totalJobs, openCount)
  const criteriaReady = Math.max(0, jobs - needsCriteria)
  const openPct = jobs > 0 ? Math.round((openCount / jobs) * 100) : 0
  const criteriaPct = jobs > 0 ? Math.round((criteriaReady / jobs) * 100) : 0
  const filteringMissing = filter === 'needs-criteria'

  const toggleMissing = () => {
    if (!onFilterChange) return
    onFilterChange(filteringMissing ? 'all' : 'needs-criteria')
  }

  return (
    <div className="pro-kpi" role="group" aria-label="Jobs overview">
      <div className="pro-kpi__cell">
        <div className="pro-kpi__label">Open roles</div>
        <div className="pro-kpi__value">{openCount.toLocaleString()}</div>
        <div className="pro-kpi__foot">
          {jobs > 0 && <div className="pro-kpi__hint">{openPct}% of {jobs}</div>}
          <div className="pro-kpi__track" aria-hidden>
            <span className="pro-kpi__fill" style={{ width: `${openPct}%` }} />
          </div>
        </div>
      </div>

      <div className="pro-kpi__cell">
        <div className="pro-kpi__label">Applicants</div>
        <div className="pro-kpi__value">{totalApplicants.toLocaleString()}</div>
        <div className="pro-kpi__foot">
          <div className="pro-kpi__hint">Across Recruitee roles</div>
        </div>
      </div>

      <div className="pro-kpi__cell">
        <div className="pro-kpi__label">Screening runs</div>
        <div className="pro-kpi__value">{totalRuns.toLocaleString()}</div>
        <div className="pro-kpi__foot">
          <div className="pro-kpi__hint">{lastRun ? `Last run ${lastRun}` : 'No runs yet'}</div>
        </div>
      </div>

      {needsCriteria > 0 && onFilterChange ? (
        <button
          type="button"
          className={`pro-kpi__cell pro-kpi__cell--alert${filteringMissing ? ' is-active' : ''}`}
          onClick={toggleMissing}
          aria-pressed={filteringMissing}
        >
          <div className="pro-kpi__label">Missing criteria</div>
          <div className="pro-kpi__value">{needsCriteria.toLocaleString()}</div>
          <div className="pro-kpi__foot pro-kpi__foot--split">
            <div>
              {jobs > 0 && <div className="pro-kpi__hint">{criteriaPct}% ready</div>}
              <div className="pro-kpi__track" aria-hidden>
                <span className="pro-kpi__fill" style={{ width: `${criteriaPct}%` }} />
              </div>
            </div>
            <span className="pro-kpi__chip">
              {filteringMissing ? 'Clear' : 'Filter →'}
            </span>
          </div>
        </button>
      ) : (
        <div className="pro-kpi__cell">
          <div className="pro-kpi__label">Missing criteria</div>
          <div className="pro-kpi__value">{needsCriteria.toLocaleString()}</div>
          <div className="pro-kpi__foot">
            <div className="pro-kpi__hint">All jobs ready to screen</div>
          </div>
        </div>
      )}
    </div>
  )
}
