/**
 * The Activity feed, in two modes that share the same day-section chrome:
 *
 *  - digest: one expandable card per job per day, so repeated actions on the
 *    same job collapse into a single line instead of many near-identical rows.
 *  - flat: every event as its own row, for when the exact sequence matters.
 */
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { useVirtualizer } from '@tanstack/react-virtual'
import { Icon } from '@/caliper/ui'
import type { JobAuditEntry } from '@/services/api'
import {
  actorKeyOf,
  buildDigest,
  formatRelativeClock,
  groupForKind,
  initialsFor,
  toneForGroup,
  type ActivityDay,
  type ActivityDigestCard,
  type ActivityPerson,
} from '@/lib/activity-analytics'
import { ActorAvatar } from '@/caliper/components/activity/ActorAvatar'

function personFromEntry(entry: JobAuditEntry): ActivityPerson {
  const id = actorKeyOf(entry)
  return {
    id,
    name: entry.who,
    initials: initialsFor(entry.who),
    avatarUrl: entry.avatarUrl ?? null,
    isSystem: entry.who === 'System',
    count: 1,
  }
}

function DaySection({ day, children }: { day: ActivityDay; children: ReactNode }) {
  return (
    <section className="activity-day" aria-label={day.label}>
      <div className="activity-day__head">
        <span className="activity-day__label">{day.label}</span>
        {day.sublabel && <span className="activity-day__date">{day.sublabel}</span>}
        <span className="activity-day__rule" aria-hidden />
        <span className="activity-day__count mono">{day.entries.length}</span>
      </div>
      {children}
    </section>
  )
}

function useRelativeNow(): Date {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 60_000)
    return () => window.clearInterval(id)
  }, [])
  return now
}

/* ─── Flat rows ───────────────────────────────────────────────────────── */

function EventRow({
  entry,
  showJob,
  onOpenJob,
  onOpenRun,
  now,
}: {
  entry: JobAuditEntry
  showJob: boolean
  onOpenJob: (jobId: string) => void
  onOpenRun: (runId: string) => void
  now: Date
}) {
  const tone = toneForGroup(groupForKind(entry.kind))
  const person = personFromEntry(entry)
  return (
    <li className={`activity-row u-tone--${tone}`}>
      <span className="activity-row__time mono" title={entry.ts}>
        {formatRelativeClock(entry, now)}
      </span>
      <span className="activity-row__dot" aria-hidden />
      <div className="activity-row__body">
        <p className="activity-row__msg">
          <span className="activity-row__actor">
            <ActorAvatar person={person} className="activity-avatar--row" />
            <span className="activity-row__who">{entry.who}</span>
          </span>
          {entry.msg}
          {entry.warned && <span className="activity-row__warn">Bias Criteria</span>}
        </p>
        {showJob && entry.jobName && (
          entry.jobId ? (
            <button type="button" className="activity-row__job" onClick={() => onOpenJob(entry.jobId!)}>
              {entry.jobName}
            </button>
          ) : (
            <span className="activity-row__job">{entry.jobName}</span>
          )
        )}
        {entry.reason && entry.reason !== '-' && (
          <p className="activity-row__reason">
            <Icon name="info" size={11} aria-hidden />
            {entry.reason}
          </p>
        )}
        {entry.runId && (
          <button type="button" className="activity-row__link" onClick={() => onOpenRun(entry.runId!)}>
            View screening run
            <Icon name="chevron-right" size={11} aria-hidden />
          </button>
        )}
      </div>
    </li>
  )
}

const FLAT_VIRTUALIZE_THRESHOLD = 50
const FLAT_ROW_PX = 72

function FlatDayRows({
  entries,
  onOpenJob,
  onOpenRun,
  now,
}: {
  entries: JobAuditEntry[]
  onOpenJob: (jobId: string) => void
  onOpenRun: (runId: string) => void
  now: Date
}) {
  const parentRef = useRef<HTMLDivElement>(null)
  const shouldVirtualize = entries.length > FLAT_VIRTUALIZE_THRESHOLD
  const virtualizer = useVirtualizer({
    count: shouldVirtualize ? entries.length : 0,
    getScrollElement: () => parentRef.current,
    estimateSize: () => FLAT_ROW_PX,
    overscan: 10,
    enabled: shouldVirtualize,
  })

  if (!shouldVirtualize) {
    return (
      <ul className="activity-rows">
        {entries.map((entry) => (
          <EventRow
            key={entry.id}
            entry={entry}
            showJob
            onOpenJob={onOpenJob}
            onOpenRun={onOpenRun}
            now={now}
          />
        ))}
      </ul>
    )
  }

  return (
    <div ref={parentRef} className="activity-rows activity-rows--virtual" style={{ maxHeight: 560, overflowY: 'auto' }}>
      <div style={{ height: virtualizer.getTotalSize(), position: 'relative', width: '100%' }}>
        {virtualizer.getVirtualItems().map((row) => {
          const entry = entries[row.index]
          return (
            <div
              key={entry.id}
              data-index={row.index}
              ref={virtualizer.measureElement}
              style={{
                position: 'absolute',
                top: 0,
                left: 0,
                width: '100%',
                transform: `translateY(${row.start}px)`,
              }}
            >
              <ul className="activity-rows" style={{ margin: 0, padding: 0, listStyle: 'none' }}>
                <EventRow
                  entry={entry}
                  showJob
                  onOpenJob={onOpenJob}
                  onOpenRun={onOpenRun}
                  now={now}
                />
              </ul>
            </div>
          )
        })}
      </div>
    </div>
  )
}

/* ─── Digest cards ────────────────────────────────────────────────────── */

function DigestCard({
  card,
  expanded,
  onToggle,
  onOpenJob,
  onOpenRun,
  now,
}: {
  card: ActivityDigestCard
  expanded: boolean
  onToggle: () => void
  onOpenJob: (jobId: string) => void
  onOpenRun: (runId: string) => void
  now: Date
}) {
  const tone = toneForGroup(card.group)
  const single = card.entries.length === 1

  return (
    <li className={`activity-card u-tone--${tone}${expanded ? ' is-expanded' : ''}`}>
      <button
        type="button"
        className="activity-card__head"
        onClick={onToggle}
        aria-expanded={expanded}
      >
        <span className="activity-card__icon" aria-hidden>
          <Icon name={card.jobId ? 'briefcase' : 'sliders'} size={16} />
        </span>

        <span className="activity-card__body">
          <span className="activity-card__title">{card.title}</span>
          <span className="activity-card__summary">
            {single ? card.entries[0].msg : card.summary}
            {card.hasWarning && <span className="activity-row__warn">Bias Criteria</span>}
          </span>
        </span>

        <span className="activity-card__actors" aria-hidden>
          {card.actors.slice(0, 3).map((actor) => (
            <ActorAvatar key={actor.id} person={actor} className="activity-avatar--stacked" />
          ))}
        </span>

        <span className="activity-card__meta">
          <span className="activity-card__count">
            {card.entries.length} event{card.entries.length === 1 ? '' : 's'}
          </span>
          <span className="activity-card__clock mono">{card.latestClock}</span>
        </span>

        <span className="activity-card__chevron" aria-hidden>
          <Icon name="chevron-right" size={14} />
        </span>
      </button>

      {expanded && (
        <ul className="activity-card__events">
          {card.entries.map((entry) => (
            <EventRow
              key={entry.id}
              entry={entry}
              showJob={false}
              onOpenJob={onOpenJob}
              onOpenRun={onOpenRun}
              now={now}
            />
          ))}
        </ul>
      )}
    </li>
  )
}

/* ─── Feed ────────────────────────────────────────────────────────────── */

export function ActivityFeed({
  days,
  mode,
  onOpenJob,
  onOpenRun,
}: {
  days: ActivityDay[]
  mode: 'digest' | 'flat'
  onOpenJob: (jobId: string) => void
  onOpenRun: (runId: string) => void
}) {
  const [expanded, setExpanded] = useState<Record<string, boolean>>({})
  const now = useRelativeNow()

  const toggle = (key: string) =>
    setExpanded((prev) => ({ ...prev, [key]: !prev[key] }))

  return (
    <div className="activity-feed-list">
      {days.map((day) => (
        <DaySection key={day.key} day={day}>
          {mode === 'digest' ? (
            <ul className="activity-cards">
              {buildDigest(day.entries).map((card) => (
                <DigestCard
                  key={card.key}
                  card={card}
                  expanded={expanded[card.key] ?? false}
                  onToggle={() => toggle(card.key)}
                  onOpenJob={onOpenJob}
                  onOpenRun={onOpenRun}
                  now={now}
                />
              ))}
            </ul>
          ) : (
            <FlatDayRows
              entries={day.entries}
              onOpenJob={onOpenJob}
              onOpenRun={onOpenRun}
              now={now}
            />
          )}
        </DaySection>
      ))}
    </div>
  )
}
