// @ts-nocheck
import React from 'react'
import {
  Badge,
  Btn,
  Icon,
  PageEmpty,
  PageToolbar,
  PageToolbarSearch,
  RunScreeningBtn,
  Segmented,
} from '@/caliper/ui'
import { prefetchRecruiteeApplicants } from '@/lib/applicants-cache'
import { assets } from '@/config/assets'
import { CTA } from '@/config/copy'
import { JobsKpiStrip } from './JobsKpiStrip'
import { JobsSortableTh } from './JobsSortableTh'
import {
  JOB_TABLE_SORT_KEYS,
  computeJobListKpis,
  jobCriteriaCount,
  openJobProfile,
} from './jobs-utils'

function departmentLabel(dept) {
  return dept?.trim() ? dept : 'Unassigned'
}

function jobAvatarTone(name) {
  let hash = 0
  for (let i = 0; i < name.length; i += 1) hash = (hash + name.charCodeAt(i) * (i + 1)) % 6
  return `jobs-hub__avatar--tone-${hash}`
}

function jobInitials(name) {
  const parts = (name || '').trim().split(/\s+/).filter(Boolean)
  if (!parts.length) return '?'
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase()
}

function screeningProgressLabel(p) {
  const runs = p.runsCount || 0
  if (runs === 0) return { label: 'Not Screened', tone: 'muted' }
  if (p.status !== 'open') return { label: 'Closed', tone: 'muted' }
  return { label: `${runs} run${runs === 1 ? '' : 's'}`, tone: 'track' }
}

function RecruiteeSourceLogo() {
  const [failed, setFailed] = React.useState(false)
  if (failed) {
    return <span className="jobs-hub__source-manual">Recruitee</span>
  }
  return (
    <img
      className="jobs-hub__source-logo"
      src={assets.recruiteeLogoUrl}
      alt="Recruitee"
      width={16}
      height={16}
      loading="lazy"
      decoding="async"
      onError={() => setFailed(true)}
    />
  )
}

function JobRowCells({ p }) {
  const mc = (p.mustHave || []).length
  const nc = (p.niceToHave || []).length
  const fc = (p.redFlags || []).length
  const total = mc + nc + fc
  const runs = p.runsCount || 0
  const applicants =
    p.source === 'recruitee' && p.applicantsCount != null ? p.applicantsCount : null
  const dept = departmentLabel(p.dept)
  const criteriaReady = total > 0
  const screening = screeningProgressLabel(p)
  const isRecruitee = p.source === 'recruitee'

  return (
    <>
      <td className="jobs-hub__cell-job">
        <div className="jobs-hub__person">
          <span className={`jobs-hub__avatar ${jobAvatarTone(p.name)}`} aria-hidden>
            {jobInitials(p.name)}
          </span>
          <div className="jobs-hub__stack jobs-hub__stack--tight">
            <span className="jobs-hub__primary" title={p.id}>{p.name}</span>
            <span className="jobs-hub__secondary">{dept}</span>
          </div>
        </div>
      </td>
      <td>
        <div className="jobs-hub__applicants">
          {isRecruitee ? (
            <RecruiteeSourceLogo />
          ) : (
            <span className="jobs-hub__source-manual">Manual</span>
          )}
          <span className="jobs-hub__primary mono jobs-hub__applicants-count">
            {applicants != null ? applicants.toLocaleString() : '-'}
          </span>
        </div>
      </td>
      <td className="jobs-hub__cell-criteria">
        {criteriaReady ? (
          <div className="jobs-hub__stack">
            <span className="jobs-hub__primary">{total} criteria</span>
            <span className="jobs-hub__secondary">
              {mc} must · {nc} nice{fc > 0 ? ` · ${fc} flags` : ''}
            </span>
          </div>
        ) : (
          <div className="jobs-hub__stack jobs-hub__stack--needs-setup">
            <span className="jobs-hub__primary">No Criteria</span>
            <span className="jobs-hub__secondary">Add to Enable Screening</span>
          </div>
        )}
      </td>
      <td className="jobs-hub__cell-status jobs-hub__cell-criteria-status">
        <span
          className={`jobs-hub__status jobs-hub__status--glow jobs-hub__status--${criteriaReady ? 'ok' : 'warn'}`}
        >
          <span className="jobs-hub__status-dot" aria-hidden />
          <span className="jobs-hub__status-label">
            {criteriaReady ? 'Ready' : 'Needs Criteria'}
          </span>
        </span>
      </td>
      <td>
        <span className="jobs-hub__location">{dept}</span>
      </td>
      <td className="jobs-hub__cell-status">
        <span
          className={`jobs-hub__status jobs-hub__status--glow jobs-hub__status--${
            p.status === 'open' ? 'ok' : p.status === 'closed' ? 'closed' : 'muted'
          }`}
        >
          <span className="jobs-hub__status-dot" aria-hidden />
          <span className="jobs-hub__status-label">
            {p.status === 'open' ? 'Open' : p.status === 'closed' ? 'Closed' : 'Archived'}
          </span>
        </span>
      </td>
      <td>
        <span className={`jobs-hub__status jobs-hub__status--${screening.tone}`}>
          {screening.tone !== 'muted' && <span className="jobs-hub__status-dot" aria-hidden />}
          {screening.label}
        </span>
        {runs > 0 && p.lastRun && (
          <span className="jobs-hub__secondary jobs-hub__screening-meta">{p.lastRun}</span>
        )}
      </td>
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
        <span>{runs === 0 ? 'Not Screened' : `${runs} runs`}</span>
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
          Updating Job List…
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
            Showing <strong>{filtered.length} Job{filtered.length === 1 ? '' : 's'}</strong> with No
            Screening Criteria. Add Criteria to Enable Screening.
          </span>
          <button
            type="button"
            className="jobs-filter-banner__clear"
            onClick={() => onFilterChange('all')}
          >
            Clear Filter
          </button>
        </div>
      )}

      <PageToolbar className="jobs-toolbar">
        <PageToolbarSearch
          value={searchQuery}
          onChange={onSearchChange}
          placeholder="Search by Title, Department, or ID…"
          ariaLabel="Search Jobs"
        />
        <Segmented
          value={filter}
          onChange={onFilterChange}
          options={[
            { value: 'all', label: 'All', count: jobs.length, icon: 'layers' },
            { value: 'open', label: 'Open', count: openCount, icon: 'briefcase' },
            { value: 'closed', label: 'Closed', count: closedCount, icon: 'archive' },
            { value: 'recruitee', label: 'Recruitee', icon: 'database' },
            { value: 'manual', label: 'Manual', icon: 'edit' },
          ]}
        />
        {(departmentOptions.length > 0 || hasUnassignedDepts) && (
          <select
            className="sel jobs-toolbar__dept-filter"
            value={departmentFilter}
            onChange={(e) => onDepartmentFilterChange(e.target.value)}
            aria-label="Filter by Department"
          >
            <option value="all">All Departments</option>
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
            <Btn variant="primary" icon="plus" onClick={onNewJob}>{CTA.newJob}</Btn>
          )}
        </div>
      </PageToolbar>

      <div className="jobs-panel jobs-panel--flush jobs-panel--rows jobs-panel--hub" aria-busy={backgroundRefreshing}>
        <div className="jobs-hub__head">
          <h2 className="jobs-hub__title">
            Jobs ({visibleJobs.length})
          </h2>
          {filtered.length !== jobs.length && (
            <span className="jobs-hub__title-meta muted">
              {filtered.length} of {jobs.length} matching filters
            </span>
          )}
        </div>
        <div className="jobs-hub-table-wrap jobs-table-wrap--desktop">
          <table className="jobs-hub-table">
            <colgroup>
              <col className="jobs-hub__col-job" />
              <col className="jobs-hub__col-applicants" />
              <col className="jobs-hub__col-criteria" />
              <col className="jobs-hub__col-criteria-status" />
              <col className="jobs-hub__col-dept" />
              <col className="jobs-hub__col-status" />
              <col className="jobs-hub__col-screening" />
            </colgroup>
            <thead>
              <tr>
                <JobsSortableTh label="Job" sortKey={JOB_TABLE_SORT_KEYS.name} sortState={jobTableSort} onSort={onSort} />
                <JobsSortableTh label="Applicants" sortKey={JOB_TABLE_SORT_KEYS.applicants} sortState={jobTableSort} onSort={onSort} />
                <JobsSortableTh label="Criteria" sortKey={JOB_TABLE_SORT_KEYS.criteria} sortState={jobTableSort} onSort={onSort} />
                <th>Criteria Status</th>
                <JobsSortableTh label="Department" sortKey={JOB_TABLE_SORT_KEYS.dept} sortState={jobTableSort} onSort={onSort} />
                <JobsSortableTh label="Status" sortKey={JOB_TABLE_SORT_KEYS.status} sortState={jobTableSort} onSort={onSort} />
                <JobsSortableTh label="Screening" sortKey={JOB_TABLE_SORT_KEYS.runs} sortState={jobTableSort} onSort={onSort} />
              </tr>
            </thead>
            <tbody>
              {visibleJobs.length === 0 && (
                <tr>
                  <td colSpan={7}>
                    <div className="jobs-table__empty">
                      <PageEmpty
                        icon="briefcase"
                        title={jobs.length === 0
                          ? 'No Jobs Yet'
                          : filter === 'open' && openCount === 0
                            ? 'No Open Roles'
                            : 'No Jobs Match Your Filters'}
                        description={jobs.length === 0
                          ? (canEdit
                            ? 'Create a Job Manually or Sync Open Roles from Recruitee to Start Screening CVs.'
                            : 'Jobs Appear Here Once an Editor or Admin Adds Roles from Recruitee or Creates Them Manually.')
                          : filter === 'open' && openCount === 0 && closedCount > 0
                            ? `All ${closedCount} Synced Roles Are Closed. Switch to Closed or All to Browse Them.`
                            : 'Try a Different Search or Filter to Find Jobs.'}
                        actionLabel={jobs.length === 0 && canEdit ? CTA.newJob : undefined}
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
          </table>
        </div>

        <div className="jobs-list-cards jobs-list-cards--mobile">
          {visibleJobs.length === 0 ? (
            <PageEmpty
              icon="briefcase"
              title={jobs.length === 0
                ? 'No Jobs Yet'
                : filter === 'open' && openCount === 0
                  ? 'No Open Roles'
                  : 'No Jobs Match Your Filters'}
              description={jobs.length === 0
                ? 'Try Syncing Recruitee or Creating a Job.'
                : filter === 'open' && openCount === 0 && closedCount > 0
                  ? `All ${closedCount} Synced Roles Are Closed. Switch to Closed or All to Browse Them.`
                  : 'Try a Different Search or Filter.'}
              actionLabel={jobs.length === 0 && canEdit ? CTA.newJob : undefined}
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
