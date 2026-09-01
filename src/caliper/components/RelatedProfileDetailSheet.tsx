// @ts-nocheck
import React from 'react'
import { createPortal } from 'react-dom'
import { Link } from 'react-router-dom'
import { Btn, Icon, IconBtn } from '@/caliper/ui'
import { api, type RelatedProfileRow, type PipelineStatus } from '@/services/api'
import { semanticCvSearchEnabled } from '@/config/features'
import {
  displayBackground,
  displayCompany,
  displayLocation,
  displayTitle,
} from '@/lib/linkedin-profile-display'
import { foundOnLabel, openProfileCta } from '@/lib/profile-source'
import { extractOpenSourceSection, parseOpenSourceBullets } from '@/lib/open-source-section'
import { TalentProfileAvatar } from '@/caliper/components/TalentProfileAvatar'

const PIPELINE_OPTIONS: { value: PipelineStatus; label: string }[] = [
  { value: 'new', label: 'New' },
  { value: 'watching', label: 'Watch' },
  { value: 'interested', label: 'Interested' },
  { value: 'reach_out', label: 'Reach Out' },
  { value: 'rejected', label: 'Not a Fit' },
]

function profileField(profile: RelatedProfileRow, snake: string, camel: string) {
  return profile[snake] ?? profile[camel] ?? null
}

function avatarTone(name: string): string {
  let hash = 0
  for (let i = 0; i < name.length; i += 1) hash = (hash + name.charCodeAt(i) * (i + 1)) % 5
  return `related-profiles-avatar--tone-${hash}`
}

function displayProfileName(name: string, linkedinUrl: string | null): string {
  if (!/\s[0-9a-f]{6,}$/i.test(name)) return name
  if (!linkedinUrl) return name.replace(/\s+[0-9a-f]{6,}$/i, '')
  const match = linkedinUrl.match(/\/in\/([^/?#]+)/i)
  if (!match) return name.replace(/\s+[0-9a-f]{6,}$/i, '')
  const slug = match[1].replace(/-[0-9a-f]{6,}$/i, '')
  return slug.replace(/-/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase())
}

function StarRating({ stars, max = 5, size = 14 }) {
  if (stars == null) return null
  return (
    <span className="star-rating" aria-label={`${stars} Out of ${max} Stars JD Alignment`}>
      {Array.from({ length: max }, (_, i) => (
        <svg
          key={i}
          width={size}
          height={size}
          viewBox="0 0 24 24"
          className={i < stars ? 'star-rating__star star-rating__star--on' : 'star-rating__star'}
          aria-hidden
        >
          <path d="M12 2l2.9 6.9 7.4.6-5.6 4.8 1.7 7.2L12 18.8 5.6 21.5l1.7-7.2L1.7 9.5l7.4-.6L12 2z" />
        </svg>
      ))}
      <span className="related-profiles-detail__stars-val mono">{stars}/{max}</span>
    </span>
  )
}

function CriteriaEvidence({ evidence }) {
  if (!evidence) return null
  const sections = [
    { title: 'Must-haves Matched', items: evidence.matched_must, tone: 'ok' },
    { title: 'Must-haves Missing', items: evidence.missing_must, tone: 'bad' },
    { title: 'Nice-to-haves', items: evidence.matched_nice, tone: 'neutral' },
    { title: 'Flags', items: evidence.matched_flags, tone: 'warn' },
  ].filter((s) => s.items?.length)

  if (!sections.length && !evidence.summary_bullets?.length) return null

  return (
    <section className="related-profiles-detail__section">
      <h3 className="related-profiles-detail__section-title">Criteria Evidence</h3>
      {evidence.summary_bullets?.length > 0 && (
        <ul className="related-profiles-detail__evidence-bullets">
          {evidence.summary_bullets.map((b) => (
            <li key={b}>{b}</li>
          ))}
        </ul>
      )}
      {sections.map((section) => (
        <div key={section.title} className={`related-profiles-detail__evidence-group related-profiles-detail__evidence-group--${section.tone}`}>
          <h4 className="related-profiles-detail__evidence-label">{section.title}</h4>
          <ul>
            {section.items.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </div>
      ))}
    </section>
  )
}

export function RelatedProfileDetailSheet({
  profile,
  jobId,
  jobName,
  modelId,
  onClose,
  canEdit,
  onRemove,
  onProfileUpdated,
}) {
  const [noteDraft, setNoteDraft] = React.useState('')
  const [savingNote, setSavingNote] = React.useState(false)
  const [rescoring, setRescoring] = React.useState(false)
  const [draftLoading, setDraftLoading] = React.useState(false)
  const [outreachDraft, setOutreachDraft] = React.useState<string | null>(null)
  const [screenedMatch, setScreenedMatch] = React.useState(null)
  const [copyOk, setCopyOk] = React.useState(false)

  React.useEffect(() => {
    if (!profile) return undefined
    const onKey = (e) => {
      if (e.key === 'Escape') onClose?.()
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [profile, onClose])

  React.useEffect(() => {
    if (!profile) return undefined
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = prev
    }
  }, [profile])

  React.useEffect(() => {
    if (!profile || !jobId) return
    setNoteDraft(profile.recruiter_note ?? profile.recruiterNote ?? '')
    setOutreachDraft(null)
    setCopyOk(false)
    api.jobs.relatedProfileScreenedMatch(jobId, profile.id)
      .then((res) => setScreenedMatch(res.match))
      .catch(() => setScreenedMatch(null))
  }, [profile?.id, jobId])

  if (!profile) return null

  const linkedinUrl = profileField(profile, 'linkedin_url', 'linkedinUrl')
  const source = profileField(profile, 'source', 'source')
  const displayName = displayProfileName(profile.name, linkedinUrl)
  const foundOn = foundOnLabel(source, linkedinUrl)
  const headline = profileField(profile, 'headline', 'headline')
  const title = profileField(profile, 'title', 'title')
  const summary = profileField(profile, 'profile_summary', 'profileSummary')
  const currentTitle = displayTitle(headline, title, summary, jobName)
  const company = displayCompany(profileField(profile, 'company', 'company'), summary, headline)
  const location = displayLocation(profileField(profile, 'location', 'location'), summary)
  const rationale = profileField(profile, 'alignment_rationale', 'alignmentRationale')
  const stars = profileField(profile, 'alignment_stars', 'alignmentStars')
  const evidence = profile.alignment_evidence ?? profile.alignmentEvidence
  const pipelineStatus = profile.pipeline_status ?? profile.pipelineStatus ?? 'new'
  const incomplete = profile.profile_complete === false
  const { background: summaryBackground, openSource } = extractOpenSourceSection(summary)
  const openSourceParts = openSource ? parseOpenSourceBullets(openSource) : null
  const background =
    rationale ||
    displayBackground(summaryBackground) ||
    displayBackground(summary)

  const cvSearchQuery = [displayName, currentTitle, company].filter(Boolean).join(' ').trim()
  const cvSearchHref = cvSearchQuery
    ? `/Talent-search?Q=${encodeURIComponent(cvSearchQuery)}`
    : '/talent-search'

  const updatePipeline = async (pipeline_status: PipelineStatus) => {
    if (!jobId || !canEdit) return
    try {
      const updated = await api.jobs.updateRelatedProfile(jobId, profile.id, { pipeline_status })
      onProfileUpdated?.(updated)
    } catch {
      /* ignore */
    }
  }

  const saveNote = async () => {
    if (!jobId || !canEdit) return
    setSavingNote(true)
    try {
      const updated = await api.jobs.updateRelatedProfile(jobId, profile.id, {
        recruiter_note: noteDraft.trim() || null,
      })
      onProfileUpdated?.(updated)
    } finally {
      setSavingNote(false)
    }
  }

  const runRescore = async () => {
    if (!jobId || !canEdit) return
    setRescoring(true)
    try {
      const updated = await api.jobs.rescoreRelatedProfile(jobId, profile.id, { model_id: modelId })
      onProfileUpdated?.(updated)
    } finally {
      setRescoring(false)
    }
  }

  const generateOutreach = async () => {
    if (!jobId || !canEdit) return
    setDraftLoading(true)
    try {
      const res = await api.jobs.relatedProfileOutreachDraft(jobId, profile.id, { model_id: modelId })
      setOutreachDraft(res.draft)
    } finally {
      setDraftLoading(false)
    }
  }

  const copyOutreach = async () => {
    if (!outreachDraft) return
    try {
      await navigator.clipboard.writeText(outreachDraft)
      setCopyOk(true)
      window.setTimeout(() => setCopyOk(false), 2000)
    } catch {
      /* ignore */
    }
  }

  return createPortal(
    <div className="related-profiles-detail" onClick={onClose} role="presentation">
      <div
        className="related-profiles-detail__panel"
        role="dialog"
        aria-modal="true"
        aria-labelledby="related-profile-detail-title"
        onClick={(e) => e.stopPropagation()}
      >
        <header className="related-profiles-detail__head">
          <TalentProfileAvatar
            name={displayName}
            linkedinUrl={linkedinUrl}
            photoUrl={profileField(profile, 'photo_url', 'photoUrl')}
            toneClass={avatarTone(displayName)}
            size={48}
          />
          <div className="related-profiles-detail__head-main">
            <h2 id="related-profile-detail-title" className="related-profiles-detail__title">
              {displayName}
            </h2>
            {incomplete && (
              <span className="related-profiles-detail__incomplete">
                Limited Structured Data from Search. Title and Company May Be Inferred from Snippets.
              </span>
            )}
            {currentTitle && (
              <p className="related-profiles-detail__subtitle muted">{currentTitle}</p>
            )}
            {foundOn && (
              <p className="related-profiles-detail__found-on muted">{foundOn}</p>
            )}
            <div className="related-profiles-detail__meta">
              {company && <span>{company}</span>}
              {company && location && <span aria-hidden>·</span>}
              {location && <span>{location}</span>}
            </div>
            {stars != null && (
              <div className="related-profiles-detail__fit">
                <span className="related-profiles-detail__fit-label">JD Fit</span>
                <StarRating stars={stars} />
              </div>
            )}
          </div>
          <IconBtn
            name="x"
            size={18}
            onClick={onClose}
            aria-label="Close Profile Details"
            className="related-profiles-detail__close"
          />
        </header>

        <div className="related-profiles-detail__body">
          {canEdit && (
            <section className="related-profiles-detail__section related-profiles-detail__section--pipeline">
              <h3 className="related-profiles-detail__section-title">Shortlist</h3>
              <div className="related-profiles-detail__pipeline">
                {PIPELINE_OPTIONS.map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    className={`related-profiles-detail__pipeline-btn${pipelineStatus === opt.value ? ' related-profiles-detail__pipeline-btn--on' : ''}`}
                    onClick={() => updatePipeline(opt.value)}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
              <label className="related-profiles-detail__note-label" htmlFor="related-profile-note">
                Recruiter Note
              </label>
              <textarea
                id="related-profile-note"
                className="ta related-profiles-detail__note"
                rows={3}
                value={noteDraft}
                onChange={(e) => setNoteDraft(e.target.value)}
                placeholder="Why This Person, Next Step, or Context for the Team…"
              />
              <Btn variant="ghost" size="sm" disabled={savingNote} onClick={() => { void saveNote() }}>
                {savingNote ? 'Saving…' : 'Save Note'}
              </Btn>
            </section>
          )}

          <CriteriaEvidence evidence={evidence} />

          <section className="related-profiles-detail__section">
            <h3 className="related-profiles-detail__section-title">Background</h3>
            <p className="related-profiles-detail__text">
              {background && background !== '-' ? background : 'No Summary Available for This Profile.'}
            </p>
          </section>
          {openSourceParts && (
            <section className="related-profiles-detail__section related-profiles-detail__section--opensource">
              <h3 className="related-profiles-detail__section-title">Open Source</h3>
              {openSourceParts.header && (
                <p className="related-profiles-detail__text related-profiles-detail__opensource-head">
                  {openSourceParts.header}
                </p>
              )}
              {openSourceParts.bullets.length > 0 ? (
                <ul className="related-profiles-detail__opensource-list">
                  {openSourceParts.bullets.map((bullet) => (
                    <li key={bullet}>{bullet}</li>
                  ))}
                </ul>
              ) : (
                <p className="related-profiles-detail__text">{openSource}</p>
              )}
            </section>
          )}
          {rationale && summaryBackground && rationale !== summaryBackground && rationale !== summary && (
            <section className="related-profiles-detail__section">
              <h3 className="related-profiles-detail__section-title">Profile Summary</h3>
              <p className="related-profiles-detail__text">{displayBackground(summaryBackground)}</p>
            </section>
          )}
          {stars != null && rationale && (
            <section className="related-profiles-detail__section">
              <h3 className="related-profiles-detail__section-title">JD Fit Rationale</h3>
              <p className="related-profiles-detail__text">{rationale}</p>
            </section>
          )}

          {canEdit && (
            <section className="related-profiles-detail__section">
              <h3 className="related-profiles-detail__section-title">Outreach Draft</h3>
              <p className="related-profiles-detail__text muted">
                AI-generated Message. Copy Only, No Send Integration.
              </p>
              {!outreachDraft ? (
                <Btn variant="default" size="sm" icon="sparkle" disabled={draftLoading} onClick={() => { void generateOutreach() }}>
                  {draftLoading ? 'Generating…' : 'Generate Outreach Draft'}
                </Btn>
              ) : (
                <>
                  <pre className="related-profiles-detail__draft">{outreachDraft}</pre>
                  <Btn variant="default" size="sm" icon="copy" onClick={() => { void copyOutreach() }}>
                    {copyOk ? 'Copied' : 'Copy to Clipboard'}
                  </Btn>
                </>
              )}
            </section>
          )}
        </div>

        <footer className="related-profiles-detail__foot">
          {linkedinUrl && (
            <Btn
              variant="default"
              icon="external"
              size="sm"
              onClick={() => window.open(linkedinUrl, '_blank', 'noopener,noreferrer')}
            >
              {openProfileCta(source, linkedinUrl)}
            </Btn>
          )}
          {screenedMatch && (
            <Link to={`/runs/${screenedMatch.run_id}?candidate=${screenedMatch.candidate_id}`} className="btn btn--ghost btn--sm">
              Compare to Screened Applicant
            </Link>
          )}
          {semanticCvSearchEnabled && (
            <Link to={cvSearchHref} className="btn btn--ghost btn--sm">
              Find Similar Screened CVs
            </Link>
          )}
          {canEdit && (
            <Btn variant="ghost" size="sm" disabled={rescoring} onClick={() => { void runRescore() }}>
              {rescoring ? 'Re-scoring…' : 'Re-score Fit'}
            </Btn>
          )}
          {canEdit && onRemove && (
            <Btn
              variant="ghost"
              icon="trash"
              size="sm"
              onClick={() => {
                onRemove(profile)
                onClose()
              }}
            >
              Remove from List
            </Btn>
          )}
          <div className="spacer" />
          <Btn variant="ghost" size="sm" onClick={onClose}>Close</Btn>
        </footer>
      </div>
    </div>,
    document.body,
  )
}
