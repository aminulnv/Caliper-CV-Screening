/**
 * Derivations over the workspace activity feed.
 *
 * The API returns a flat, newest-first list of audit entries. The Activity page
 * presents them two ways — a per-job digest and a flat chronological feed — and
 * both need the same rollups, so the grouping rules live here as pure functions.
 */
import type { JobAuditEntry } from '@/services/api'

export type ActivityKind = JobAuditEntry['kind']

/** The coarse buckets the type rail filters on. */
export type ActivityGroup = 'screening' | 'criteria' | 'candidates' | 'recruitee' | 'jobs'

export interface ActivityTypeFilter {
  value: ActivityGroup | 'all'
  label: string
  /** Chart tone class suffix, so the rail swatch matches the row dot. */
  tone: string
}

export const ACTIVITY_TYPE_FILTERS: ActivityTypeFilter[] = [
  { value: 'all', label: 'All', tone: 'brand' },
  { value: 'screening', label: 'Screening', tone: 'ok' },
  { value: 'criteria', label: 'Criteria', tone: 'brand' },
  { value: 'recruitee', label: 'Recruitee', tone: 'info' },
  { value: 'candidates', label: 'Candidates', tone: 'warn' },
  { value: 'jobs', label: 'Jobs', tone: 'neutral' },
]

export function groupForKind(kind: ActivityKind): ActivityGroup {
  switch (kind) {
    case 'run':
      return 'screening'
    case 'criteria':
      return 'criteria'
    case 'candidate':
    case 'override':
      return 'candidates'
    case 'sync':
      return 'recruitee'
    default:
      return 'jobs'
  }
}

export function toneForGroup(group: ActivityGroup | 'all'): string {
  return ACTIVITY_TYPE_FILTERS.find((f) => f.value === group)?.tone ?? 'neutral'
}

/** Plural nouns used to describe a run of same-kind events in a digest card. */
const KIND_NOUNS: Record<ActivityKind, [string, string]> = {
  run: ['Screening Run', 'Screening Runs'],
  criteria: ['Criteria Change', 'Criteria Changes'],
  candidate: ['Candidate Decision', 'Candidate Decisions'],
  override: ['Override', 'Overrides'],
  sync: ['Recruitee Sync', 'Recruitee Syncs'],
  job: ['Job Update', 'Job Updates'],
  other: ['Other Event', 'Other Events'],
}

function nounFor(kind: ActivityKind, count: number): string {
  const [singular, plural] = KIND_NOUNS[kind] ?? KIND_NOUNS.other
  return `${count} ${count === 1 ? singular : plural}`
}

/* ─── Counts for the rail ─────────────────────────────────────────────── */

export interface ActivityPerson {
  /** Stable identity, also used as the filter key. */
  id: string
  /** Viewer-relative label, as the server rendered it. */
  name: string
  initials: string
  avatarUrl: string | null
  /** Automated entries have no user row, so they get an icon instead of a face. */
  isSystem: boolean
  count: number
}

export interface ActivitySummary {
  total: number
  jobCount: number
  typeCounts: Record<ActivityGroup | 'all', number>
  people: ActivityPerson[]
}

/** "Api Singha" -> "AS"; "You" and "System" keep a single glyph. */
export function initialsFor(name: string): string {
  const trimmed = (name ?? '').trim()
  if (!trimmed) return '?'
  if (trimmed === 'You') return 'You'
  const words = trimmed.split(/\s+/).filter(Boolean)
  if (words.length === 1) return words[0].slice(0, 1).toUpperCase()
  return (words[0][0] + words[words.length - 1][0]).toUpperCase()
}

const SYSTEM_ACTOR_KEY = '__system__'

/**
 * `who` cannot identify a person: it is viewer-relative ("You" to the viewer,
 * a name to everyone else) and two teammates may share a display name. Key on
 * the actor id instead, falling back to the label only when no id is present.
 */
export function actorKeyOf(entry: JobAuditEntry): string {
  if (entry.actorId) return entry.actorId
  return entry.who === 'System' ? SYSTEM_ACTOR_KEY : `name:${entry.who}`
}

function rollUpActors(entries: JobAuditEntry[]): ActivityPerson[] {
  const actors = new Map<string, ActivityPerson>()

  for (const entry of entries) {
    if (!entry.who) continue
    const id = actorKeyOf(entry)
    const seen = actors.get(id)
    if (seen) {
      seen.count += 1
      continue
    }
    actors.set(id, {
      id,
      name: entry.who,
      initials: initialsFor(entry.who),
      avatarUrl: entry.avatarUrl ?? null,
      isSystem: id === SYSTEM_ACTOR_KEY,
      count: 1,
    })
  }

  return [...actors.values()].sort((a, b) => b.count - a.count || a.name.localeCompare(b.name))
}

export function summarize(entries: JobAuditEntry[]): ActivitySummary {
  const jobs = new Set<string>()
  const typeCounts: Record<ActivityGroup | 'all', number> = {
    all: entries.length,
    screening: 0,
    criteria: 0,
    candidates: 0,
    recruitee: 0,
    jobs: 0,
  }

  for (const entry of entries) {
    if (entry.jobId) jobs.add(entry.jobId)
    typeCounts[groupForKind(entry.kind)] += 1
  }

  return {
    total: entries.length,
    jobCount: jobs.size,
    typeCounts,
    people: rollUpActors(entries),
  }
}

/* ─── Day grouping ────────────────────────────────────────────────────── */

export interface ActivityDay {
  /** YYYY-MM-DD in local time, or the raw display string when no ISO exists. */
  key: string
  /** "Today", "Yesterday" or a formatted date. */
  label: string
  /** Secondary date line, omitted when the label already is the date. */
  sublabel: string
  entries: JobAuditEntry[]
}

function localDayKey(date: Date): string {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

function dayLabels(key: string, now: Date): { label: string; sublabel: string } {
  const today = localDayKey(now)
  const yesterday = localDayKey(new Date(now.getTime() - 86_400_000))
  const [year, month, day] = key.split('-').map(Number)
  const formatted = Number.isFinite(year)
    ? new Date(year, (month ?? 1) - 1, day ?? 1).toLocaleDateString(undefined, {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    })
    : key

  if (key === today) return { label: 'Today', sublabel: formatted }
  if (key === yesterday) return { label: 'Yesterday', sublabel: formatted }
  return { label: formatted, sublabel: '' }
}

/**
 * Splits the feed into day sections, preserving the server's newest-first order
 * within each day. Entries without a parseable instant fall back to grouping on
 * their display string so nothing is silently dropped.
 */
export function groupByDay(entries: JobAuditEntry[], now: Date = new Date()): ActivityDay[] {
  const order: string[] = []
  const buckets = new Map<string, JobAuditEntry[]>()

  for (const entry of entries) {
    const at = entry.tsIso ? new Date(entry.tsIso) : null
    const key = at && !Number.isNaN(at.getTime()) ? localDayKey(at) : (entry.ts || 'unknown')
    if (!buckets.has(key)) {
      buckets.set(key, [])
      order.push(key)
    }
    buckets.get(key)!.push(entry)
  }

  return order.map((key) => {
    const { label, sublabel } = /^\d{4}-\d{2}-\d{2}$/.test(key)
      ? dayLabels(key, now)
      : { label: key, sublabel: '' }
    return { key, label, sublabel, entries: buckets.get(key) ?? [] }
  })
}

/* ─── Per-job digest ──────────────────────────────────────────────────── */

export interface ActivityDigestCard {
  key: string
  jobId: string | null
  /** Job title, or a workspace-level heading for entries with no job. */
  title: string
  /** "2 criteria changes · 2 Recruitee syncs" */
  summary: string
  entries: JobAuditEntry[]
  /** Clock of the most recent entry in the group. */
  latestClock: string
  actors: ActivityPerson[]
  /** Dominant bucket, used to tone the card's leading icon. */
  group: ActivityGroup
  hasWarning: boolean
}

const WORKSPACE_KEY = '__workspace__'

/**
 * Rolls a day's entries up into one card per job, so repeated actions on the
 * same job read as a single line instead of a wall of near-identical rows.
 * Entries with no job collapse into a single workspace card.
 */
export function buildDigest(entries: JobAuditEntry[]): ActivityDigestCard[] {
  const order: string[] = []
  const buckets = new Map<string, JobAuditEntry[]>()

  for (const entry of entries) {
    const key = entry.jobId ?? WORKSPACE_KEY
    if (!buckets.has(key)) {
      buckets.set(key, [])
      order.push(key)
    }
    buckets.get(key)!.push(entry)
  }

  return order.map((key) => {
    const grouped = buckets.get(key) ?? []
    const first = grouped[0]

    const kindCounts = new Map<ActivityKind, number>()
    for (const entry of grouped) {
      kindCounts.set(entry.kind, (kindCounts.get(entry.kind) ?? 0) + 1)
    }

    const ranked = [...kindCounts.entries()].sort((a, b) => b[1] - a[1])
    const summary = ranked.map(([kind, count]) => nounFor(kind, count)).join(' · ')

    return {
      key: `${key}-${first?.id ?? 'empty'}`,
      jobId: key === WORKSPACE_KEY ? null : key,
      title: key === WORKSPACE_KEY ? 'Workspace & Settings' : (first?.jobName || 'Untitled Job'),
      summary,
      entries: grouped,
      latestClock: clockOf(first),
      actors: rollUpActors(grouped),
      group: ranked.length ? groupForKind(ranked[0][0]) : 'jobs',
      hasWarning: grouped.some((entry) => entry.warned),
    }
  })
}

/** Time-of-day for an entry, preferring the real instant over the display string. */
export function clockOf(entry: JobAuditEntry | undefined): string {
  if (!entry) return ''
  if (entry.tsIso) {
    const at = new Date(entry.tsIso)
    if (!Number.isNaN(at.getTime())) {
      return at.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit', hour12: false })
    }
  }
  const comma = (entry.ts ?? '').indexOf(',')
  return comma === -1 ? '' : entry.ts.slice(comma + 1).trim()
}

/** Short relative clock for feed rows (e.g. "just now", "5m ago", "2h ago"). */
export function formatRelativeClock(
  entry: JobAuditEntry | undefined,
  now: Date = new Date(),
): string {
  if (!entry?.tsIso) return clockOf(entry)
  const at = new Date(entry.tsIso)
  if (Number.isNaN(at.getTime())) return clockOf(entry)
  const deltaSec = Math.max(0, Math.floor((now.getTime() - at.getTime()) / 1000))
  if (deltaSec < 45) return 'Just Now'
  if (deltaSec < 3600) return `${Math.floor(deltaSec / 60)}m Ago`
  if (deltaSec < 86400) return `${Math.floor(deltaSec / 3600)}h Ago`
  return clockOf(entry)
}
