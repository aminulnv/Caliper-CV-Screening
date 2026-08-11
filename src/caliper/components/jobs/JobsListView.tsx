// @ts-nocheck
import React from 'react'
import {
  Badge,
  Btn,
  Icon,
  PageEmpty,
  PageToolbar,
  PageToolbarSearch,
  DataTable,
  RunScreeningBtn,
  Segmented,
} from '@/caliper/ui'
import { prefetchRecruiteeApplicants } from '@/lib/applicants-cache'
import { JobsKpiStrip } from './JobsKpiStrip'
import { JobsSortableTh } from './JobsSortableTh'
import { CriteriaKindCountBadge } from './CriteriaKindCountBadge'
import {
  JOB_TABLE_SORT_KEYS,
  computeJobListKpis,
  jobCriteriaCount,
  openJobProfile,
} from './jobs-utils'

function departmentLabel(dept) {
  return dept?.trim() ? dept : 'Unassigned'
}

function JobRowCells({ p }) {
  const mc = (p.mustHave || []).length
  const nc = (p.niceToHave || []).length
  const fc = (p.redFlags || []).length
  const total = mc + nc + fc
  const runs = p.runsCount || 0
  const applicants =
    p.source === 'recruitee' && p.applicantsCount != null ? p.applicantsCount : null
  const neverScreened = runs === 0
  const dept = departmentLabel(p.dept)

  return (
    <>
      <td>
        <div className="jobs-table__title" title={p.id}>{p.name}</div>
      </td>
      <td className="jobs-table__posted mono muted">{p.postedOn ?? '—'}</td>
      <td>
        {p.source === 'recruitee' ? (
          <span className="jobs-source-icon" title="Recruitee" aria-label="Recruitee">
            <Icon name="database" size={14} />
          </span>
        ) : (
          <span className="jobs-source-icon jobs-source-icon--manual" title="Manual" aria-label="Manual">
            <Icon name="edit" size={14} />
          </span>
        )}
      </td>
      <td className={p.dept?.trim() ? 'muted' : 'muted jobs-table__dept--empty'}>
        <span className="cell-truncate" title={dept}>{dept}</span>
      </td>
      <td className="col-num col-right mono" style={{ fontSize: 14 }}>
        {applicants != null ? applicants : '—'}
      </td>
      <td>
        {total > 0 ? (
          <div
            className="jobs-table__criteria"
            title={`${mc} must · ${nc} nice · ${fc} flags · ${total} total`}
          >
            <CriteriaKindCountBadge count={mc} kind="must" />
            <CriteriaKindCountBadge count={nc} kind="nice" />
            <CriteriaKindCountBadge count={fc} kind="flag" />
          </div>
        ) : (
          <span className="jobs-table__add-criteria">
            <Icon name="plus" size={11} aria-hidden /> Add criteria
          </span>
        )}
      </td>
      <td className="col-num col-right">
        {neverScreened ? (
          <span
            className="jobs-table__runs-empty"
            title={applicants > 0 ? `${applicants} applicants · not screened yet` : 'Not screened yet'}
          >
            <span className="jobs-table__dot" aria-hidden />
            Not screened
          </span>
        ) : (
          <span className="mono">{runs}</span>
        )}
      </td>
      <td className="mono muted" style={{ fontSize: 13 }}>{p.lastRun || '—'}</td>
      <td>
        <Badge
          tone={p.status === 'open' ? 'ok' : p.status === 'closed' ? 'warn' : 'default'}
          dot={p.status === 'open'}
        >
          {p.status === 'open' ? 'Open' : p.status === 'closed' ? 'Closed' : 'Archived'}
        </Badge>
      </td>
      <td><Icon name="chevron-right" size={14} className="muted" /></td>
    </>
  )
}

function JobListCard({ p, onOpen }) {
  const mc = (p.mustHave || []).length
  const nc = (p.niceToHave || []).length
  const fc = (p.redFlags || []).length
  const total = mc + nc + fc
  const runs = p.runsCount || 0
  const dept = departmentLabel(p.dept)

  return (
    <button type="button" className="jobs-list-card" onClick={onOpen}>
      <div className="jobs-list-card__head">
        <div className="jobs-list-card__title">{p.name}</div>
        <Badge tone={p.status === 'open' ? 'ok' : 'warn'} dot={p.status === 'open'}>
          {p.status === 'open' ? 'Open' : p.status === 'closed' ? 'Closed' : 'Archived'}
        </Badge>
      </div>
      <div className="jobs-list-card__meta muted">
        {[dept, p.postedOn].filter(Boolean).join(' · ')}
      </div>
      <div className="jobs-list-card__stats">
        <span>{runs === 0 ? 'Not screened' : `${runs} runs`}</span>
        {p.source === 'recruitee' && p.applicantsCount != null && (
          <span>{p.applicantsCount} applicants</span>
        )}
        {total > 0 && <span>{total} criteria</span>}
      </div>
    </button>
  )
}

export function JobsListView({
  jobs,
  filtered,
  visibleJobs,
  jobTableSort,
  onSort,
  searchQuery,
  onSearchChange,
  filter,
  onFilterChange,
  departmentFilter,
  departmentOptions,
  onDepartmentFilterChange,
  hasUnassignedDepts = false,
  canEdit,
  backgroundRefreshing,
  onRefresh,
  onNewJob,
  onRunPicker,
  navigate,
}) {
  const kpis = computeJobListKpis(jobs)
  const openCount = jobs.filter((j) => j.status === 'open').length
  const closedCount = jobs.filter((j) => j.status === 'closed').length
  const filteringMissingCriteria = filter === 'needs-criteria'

  const openProfile = (p) => {
    if (p.source === 'recruitee' && p.sourceRef) {
      prefetchRecruiteeApplicants(p.sourceRef)
    }
    openJobProfile(navigate, p)
  }

  return (
    <div className="page jobs-page">
      {backgroundRefreshing && (
        <div className="jobs-refresh-banner" role="status">
          <Icon name="history" size={14} aria-hidden />
          Updating job list…
        </div>
      )}

      <JobsKpiStrip
        kpis={kpis}
        totalJobs={jobs.length}
        lastRun={kpis.lastRunLabel}
        filter={filter}
        onFilterChange={onFilterChange}
      />

      {filteringMissingCriteria && (
        <div className="jobs-filter-banner" role="status">
          <Icon name="alert" size={14} aria-hidden />
          <span>
            Showing <strong>{filtered.length} job{filtered.length === 1 ? '' : 's'}</strong> with no
            screening criteria — add criteria to enable screening.
          </span>
          <button
            type="button"
            className="jobs-filter-banner__clear"
            onClick={() => onFilterChange('all')}
          >
            Clear filter
          </button>
        </div>
      )}

      <PageToolbar className="jobs-toolbar">
        <PageToolbarSearch
          value={searchQuery}
          onChange={onSearchChange}
          placeholder="Search by title, department, or ID…"
          ariaLabel="Search jobs"
        />
        <Segmented
          value={filter}
          onChange={onFilterChange}
          options={[
            { value: 'all', label: 'All', count: jobs.length },
            { value: 'open', label: 'Open', count: openCount },
            { value: 'closed', label: 'Closed', count: closedCount },
            { value: 'recruitee', label: 'Recruitee' },
            { value: 'manual', label: 'Manual' },
          ]}
        />
        {(departmentOptions.length > 0 || hasUnassignedDepts) && (
          <select
            className="sel jobs-toolbar__dept-filter"
            value={departmentFilter}
            onChange={(e) => onDepartmentFilterChange(e.target.value)}
            aria-label="Filter by department"
          >
            <option value="all">All departments</option>
            {hasUnassignedDepts && <option value="__unassigned__">Unassigned</option>}
            {departmentOptions.map((dept) => (
              <option key={dept} value={dept}>{dept}</option>
            ))}
          </select>
        )}
        <div className="spacer" />
        <div className="jobs-toolbar__actions">
          {canEdit && (
            <Btn
              variant="ghost"
              icon="history"
              disabled={backgroundRefreshing}
              onClick={() => onRefresh({ forceSync: true })}
            >
              {backgroundRefreshing ? 'Syncing…' : 'Sync Recruitee'}
            </Btn>
          )}
          <RunScreeningBtn canEdit={canEdit} variant="default" compact onClick={onRunPicker} />
          {canEdit && (
            <Btn variant="primary" icon="plus" onClick={onNewJob}>New job</Btn>
          )}
        </div>
      </PageToolbar>

      <div className="jobs-panel jobs-panel--flush jobs-panel--rows" aria-busy={backgroundRefreshing}>
        <div className="jobs-table-wrap jobs-table-wrap--desktop">
          <DataTable variant="hub">
            <thead>
              <tr>
                <JobsSortableTh label="Job" sortKey={JOB_TABLE_SORT_KEYS.name} sortState={jobTableSort} onSort={onSort} />
                <JobsSortableTh label="Posted" sortKey={JOB_TABLE_SORT_KEYS.posted} sortState={jobTableSort} onSort={onSort} style={{ width: 128 }} />
                <JobsSortableTh label="Source" sortKey={JOB_TABLE_SORT_KEYS.source} sortState={jobTableSort} onSort={onSort} style={{ width: 120 }} />
                <JobsSortableTh label="Department" sortKey={JOB_TABLE_SORT_KEYS.dept} sortState={jobTableSort} onSort={onSort} style={{ width: 140 }} />
                <JobsSortableTh label="Applicants" sortKey={JOB_TABLE_SORT_KEYS.applicants} sortState={jobTableSort} onSort={onSort} style={{ width: 88 }} className="col-right" />
                <JobsSortableTh label="Criteria" sortKey={JOB_TABLE_SORT_KEYS.criteria} sortState={jobTableSort} onSort={onSort} style={{ width: 120 }} />
                <JobsSortableTh label="Runs" sortKey={JOB_TABLE_SORT_KEYS.runs} sortState={jobTableSort} onSort={onSort} style={{ width: 108 }} className="col-right" />
                <JobsSortableTh label="Last run" sortKey={JOB_TABLE_SORT_KEYS.lastRun} sortState={jobTableSort} onSort={onSort} style={{ width: 120 }} />
                <JobsSortableTh label="Status" sortKey={JOB_TABLE_SORT_KEYS.status} sortState={jobTableSort} onSort={onSort} style={{ width: 100 }} />
                <th style={{ width: 36 }}><span className="sr-only">Open</span></th>
              </tr>
            </thead>
            <tbody>
              {visibleJobs.length === 0 && (
                <tr>
                  <td colSpan={10}>
                    <div className="jobs-table__empty">
                      <PageEmpty
                        icon="briefcase"
                        title={jobs.length === 0
                          ? 'No jobs yet'
                          : filter === 'open' && openCount === 0
                            ? 'No open roles'
                            : 'No jobs match your filters'}
                        description={jobs.length === 0
                          ? (canEdit
                            ? 'Create a job manually or sync open roles from Recruitee to start screening CVs.'
                            : 'Jobs appear here once an editor or admin adds roles from Recruitee or creates them manually.')
                          : filter === 'open' && openCount === 0 && closedCount > 0
                            ? `All ${closedCount} synced roles are closed. Switch to Closed or All to browse them.`
                            : 'Try a different search or filter to find jobs.'}
                        actionLabel={jobs.length === 0 && canEdit ? 'New job' : undefined}
                        onAction={jobs.length === 0 && canEdit ? onNewJob : undefined}
                      />
                    </div>
                  </td>
                </tr>
              )}
              {visibleJobs.map((p) => (
                <tr
                  key={p.id}
                  className={jobCriteriaCount(p) === 0 ? 'jobs-table__row--needs-criteria' : undefined}
                  onMouseDown={() => {
                    if (p.source === 'recruitee' && p.sourceRef) {
                      prefetchRecruiteeApplicants(p.sourceRef)
                    }
                  }}
                  onClick={() => openProfile(p)}
                >
                  <JobRowCells p={p} />
                </tr>
              ))}
            </tbody>
          </DataTable>
        </div>

        <div className="jobs-list-cards jobs-list-cards--mobile">
          {visibleJobs.length === 0 ? (
            <PageEmpty
              icon="briefcase"
              title={jobs.length === 0
                ? 'No jobs yet'
                : filter === 'open' && openCount === 0
                  ? 'No open roles'
                  : 'No jobs match your filters'}
              description={jobs.length === 0
                ? 'Try syncing Recruitee or creating a job.'
                : filter === 'open' && openCount === 0 && closedCount > 0
                  ? `All ${closedCount} synced roles are closed. Switch to Closed or All to browse them.`
                  : 'Try a different search or filter.'}
              actionLabel={jobs.length === 0 && canEdit ? 'New job' : undefined}
              onAction={jobs.length === 0 && canEdit ? onNewJob : undefined}
            />
          ) : (
            visibleJobs.map((p) => (
              <JobListCard key={p.id} p={p} onOpen={() => openProfile(p)} />
            ))
          )}
        </div>
      </div>

      <p className="jobs-footer-meta">
        {filtered.length} of {jobs.length} jobs
      </p>
    </div>
  )
}
