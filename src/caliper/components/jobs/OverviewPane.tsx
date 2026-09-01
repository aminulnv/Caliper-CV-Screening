// @ts-nocheck
import React from 'react'
import { labelForModel } from '@/lib/screening-models'
import { JobsPanel } from '@/caliper/components/jobs/JobsPanel'
import { Btn, Icon, RunStatusBadge } from '@/caliper/ui'
import { ProgressBar } from '@/components/ui/progress-bar'

function looksLikeHtml(text) {
  return typeof text === 'string' && /<[a-z][\s\S]*>/i.test(text)
}

function OverviewPane({
  profile,
  desc,
  setDesc,
  savedMustHave,
  savedNiceToHave,
  savedRedFlags,
  screeningModel,
  runsToShow,
  go,
  onGoToCriteria,
  onGoToCandidates,
  canEdit = true,
}) {
  const recentRuns = (runsToShow ?? []).slice(0, 5)
  const savedMust = savedMustHave ?? []
  const savedNice = savedNiceToHave ?? []
  const savedFlags = savedRedFlags ?? []
  const criteriaCount = savedMust.length + savedNice.length + savedFlags.length
  const applicantsCount =
    profile.source === 'recruitee' && profile.applicantsCount != null
      ? profile.applicantsCount
      : null

  return (
    <div className="overview-pane-grid">
      <div className="overview-pane-grid__main">
        <JobsPanel
          className="jobs-panel--job-desc"
          icon="doc"
          title="Job Description"
          sub={
            profile.source === 'recruitee'
              ? `Synced from Recruitee · ${profile.sourceRef}`
              : 'Edit the Description Used for Criteria Generation.'
          }
        >
          <div className="job-desc-scroll">
            {profile.source === 'recruitee' ? (
              looksLikeHtml(desc) ? (
                <div className="job-desc-html" dangerouslySetInnerHTML={{ __html: desc }} />
              ) : (
                <div className="job-desc-plain">
                  {desc || 'No Description Available from Recruitee.'}
                </div>
              )
            ) : (
              <textarea
                className="ta job-desc-editor"
                rows={14}
                value={desc}
                onChange={(e) => setDesc(e.target.value)}
                readOnly={!canEdit}
                disabled={!canEdit}
              />
            )}
          </div>
        </JobsPanel>
      </div>

      <aside className="overview-pane-grid__aside">
        <JobsPanel
          className="jobs-panel--ready"
          icon="play"
          title="Ready to Screen"
          sub="Score Applicants Against This Job’s Criteria."
        >
          <p className="overview-ready__copy muted">
            {criteriaCount > 0
              ? `${criteriaCount} Screening Criteria Ready. Use Run Screening in the Header When You Want to Score CVs.`
              : 'Add Criteria First, Then Use Run Screening in the Header to Score Applicants.'}
          </p>
          {criteriaCount === 0 && canEdit ? (
            <div className="overview-ready__actions">
              <Btn size="sm" variant="ghost" icon="sliders" onClick={() => onGoToCriteria?.()}>
                Add Criteria
              </Btn>
            </div>
          ) : null}
        </JobsPanel>

        <JobsPanel icon="info" title="Quick Facts">
          <div className="overview-facts">
            <div className="overview-facts__row">
              <span className="overview-facts__label">Job Title</span>
              <span className="overview-facts__value">{profile.name?.trim() || 'Untitled Job'}</span>
            </div>
            <div className="overview-facts__row">
              <span className="overview-facts__label">Posted</span>
              <span className="overview-facts__value">{profile.postedOn ?? '-'}</span>
            </div>
            <div className="overview-facts__row">
              <span className="overview-facts__label">Department</span>
              <span className="overview-facts__value">{profile.dept || '-'}</span>
            </div>
            <div className="overview-facts__row">
              <span className="overview-facts__label">Source</span>
              <span className="overview-facts__value">
                {profile.source === 'recruitee' ? `Recruitee · ${profile.sourceRef}` : 'Manually Added'}
              </span>
            </div>
            {screeningModel ? (
              <div className="overview-facts__row">
                <span className="overview-facts__label">Model</span>
                <span className="overview-facts__value">{labelForModel(screeningModel)}</span>
              </div>
            ) : null}
            <div className="overview-facts__row">
              <span className="overview-facts__label">Last Edit</span>
              <span className="overview-facts__value">{profile.lastUpdated ?? '-'}</span>
            </div>
          </div>
        </JobsPanel>

        <div className="overview-stat-tiles">
          <button
            type="button"
            className="overview-stat-tile"
            onClick={() => onGoToCandidates?.()}
          >
            <span className="overview-stat-tile__value mono tnum">
              {applicantsCount != null ? applicantsCount : '-'}
            </span>
            <span className="overview-stat-tile__label">Applicants</span>
          </button>
          <button
            type="button"
            className="overview-stat-tile"
            onClick={() => onGoToCriteria?.()}
          >
            <span className="overview-stat-tile__value mono tnum">{criteriaCount}</span>
            <span className="overview-stat-tile__label">Screening Criteria</span>
          </button>
        </div>

        <JobsPanel
          icon="history"
          title="Recent Runs"
          sub="Latest Screening Runs for This Job."
          flush
        >
          {recentRuns.length === 0 ? (
            <div className="overview-runs-empty">
              <Icon name="history" size={20} aria-hidden />
              <p className="overview-runs-empty__title">No Screenings Yet</p>
              <p className="muted overview-runs-empty__copy">
                {canEdit
                  ? 'Use Run Screening in the Header to Score CVs Against This Job.'
                  : 'Editors and Admins Can Start Screening Runs for This Job.'}
              </p>
            </div>
          ) : (
            recentRuns.map((r, i) => (
              <div
                key={r.id}
                role="button"
                tabIndex={0}
                className="overview-run-row"
                onClick={() => go?.('results', r.id)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault()
                    go?.('results', r.id)
                  }
                }}
                style={{ borderTop: i ? '1px solid var(--line-soft)' : 'none' }}
              >
                <div className="row" style={{ justifyContent: 'space-between', gap: 8, alignItems: 'flex-start' }}>
                  <span className="mono tnum" style={{ fontSize: 13 }}>{r.date}</span>
                  {r.status && r.status !== 'completed' ? <RunStatusBadge s={r.status} /> : null}
                </div>
                <div className="row" style={{ gap: 8, marginTop: 4 }}>
                  <span className="muted" style={{ fontSize: 13 }}>{r.cvs} CVs</span>
                </div>
                {r.status === 'in_progress' || r.status === 'queued' ? (
                  <div className="overview-run-row__progress" onClick={(e) => e.stopPropagation()}>
                    <ProgressBar
                      value={null}
                      label={r.status === 'queued' ? 'Queued' : 'Scoring'}
                      pendingLabel={r.status === 'queued' ? 'Waiting' : 'Working'}
                    />
                  </div>
                ) : r.scoreRange ? (
                  <div className="row" style={{ marginTop: 6, gap: 6 }}>
                    <span className="mono tnum" style={{ fontSize: 12 }}>{r.scoreRange[0]}</span>
                    <span
                      className="overview-run-row__bar"
                      style={{
                        background: `linear-gradient(90deg, var(--bad) 0%, var(--warn) ${r.scoreRange[0]}%, var(--ok) ${r.scoreRange[1]}%, var(--line-soft) ${r.scoreRange[1]}%)`,
                      }}
                    />
                    <span className="mono tnum" style={{ fontSize: 12 }}>{r.scoreRange[1]}</span>
                  </div>
                ) : null}
              </div>
            ))
          )}
        </JobsPanel>
      </aside>
    </div>
  )
}

export { OverviewPane }
