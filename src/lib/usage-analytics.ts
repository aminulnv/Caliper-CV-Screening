/**
 * Derivations over the /api/v1/usage payload.
 *
 * The API returns raw monthly buckets and a list of events; everything the
 * Usage page visualises (trends, month-over-month momentum, credit burn-down,
 * daily activity) is computed here so the view layer stays declarative and
 * these rules stay testable without React.
 */

export interface UsageMonthlyBucket {
  month: string
  spent_usd: number
  cv_count: number
  event_count: number
  by_feature?: Record<string, number> | null
  by_model?: Record<string, number> | null
}

export interface UsageEventRecord {
  id: string
  created_at: string
  feature: string
  model: string
  cost_usd: number
  run_id?: string | null
}

export interface UsageEventFeatureGroup {
  feature: string
  events: UsageEventRecord[]
  totalUsd: number
  latestAt: string
}

/** Newest-first feature buckets for expandable live/statement lists. */
export function groupUsageEventsByFeature(
  events: UsageEventRecord[] | null | undefined,
  options?: { limit?: number },
): UsageEventFeatureGroup[] {
  const newest = [...(events ?? [])]
    .filter((event) => !Number.isNaN(new Date(event.created_at).getTime()))
    .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())

  const capped = options?.limit != null ? newest.slice(0, options.limit) : newest
  const byFeature = new Map<string, UsageEventRecord[]>()
  for (const event of capped) {
    const list = byFeature.get(event.feature)
    if (list) list.push(event)
    else byFeature.set(event.feature, [event])
  }

  return [...byFeature.entries()]
    .map(([feature, featureEvents]) => {
      const totalUsd = featureEvents.reduce((sum, event) => sum + Number(event.cost_usd || 0), 0)
      const latestAt = featureEvents.reduce(
        (latest, event) => (event.created_at > latest ? event.created_at : latest),
        featureEvents[0].created_at,
      )
      return { feature, events: featureEvents, totalUsd, latestAt }
    })
    .sort((a, b) => new Date(b.latestAt).getTime() - new Date(a.latestAt).getTime())
}

export type TrendDirection = 'up' | 'down' | 'flat'

export interface MetricDelta {
  current: number
  previous: number
  direction: TrendDirection
  /** Percent change, or null when there is no baseline to compare against. */
  pct: number | null
}

export type PacingLevel = 'unlimited' | 'idle' | 'on-track' | 'watch' | 'critical'

export interface BurnForecast {
  /** Average spend per day over the reference window. */
  dailyRate: number
  /** Whole days of credit left at the current rate, or null when unknowable. */
  daysRemaining: number | null
  depletionDate: Date | null
  pacing: PacingLevel
  /** Fraction of the credit pool consumed, 0–1, or null when uncapped. */
  usedFraction: number | null
}

export interface DayCell {
  date: string
  dayOfMonth: number
  eventCount: number
  spentUsd: number
}

export interface CalendarMonth {
  monthKey: string
  /** Leading nulls pad the first row so day 1 lands on its real weekday. */
  cells: (DayCell | null)[]
  maxSpentUsd: number
  totalSpentUsd: number
  activeDayCount: number
}

export interface BalancePoint {
  date: string
  /** Credits left after this event when capped, else cumulative spend. */
  value: number
}

const MS_PER_DAY = 86_400_000

function toFiniteNumber(value: unknown): number {
  const n = Number(value)
  return Number.isFinite(n) ? n : 0
}

function parseMonthKey(monthKey: string): { year: number; month: number } | null {
  const [year, month] = String(monthKey).split('-').map(Number)
  if (!year || !month || month < 1 || month > 12) return null
  return { year, month }
}

export function sortMonthlyAscending(monthly: UsageMonthlyBucket[] | null | undefined): UsageMonthlyBucket[] {
  return [...(monthly ?? [])].sort((a, b) => a.month.localeCompare(b.month))
}

export function hasAnyUsage(monthly: UsageMonthlyBucket[] | null | undefined): boolean {
  return (monthly ?? []).some((b) => b.spent_usd > 0 || b.event_count > 0)
}

/** Most recent bucket that actually recorded something, else the last bucket. */
export function latestActiveMonth(monthly: UsageMonthlyBucket[] | null | undefined): UsageMonthlyBucket | null {
  const ordered = sortMonthlyAscending(monthly)
  for (let i = ordered.length - 1; i >= 0; i -= 1) {
    const bucket = ordered[i]
    if (bucket.spent_usd > 0 || bucket.event_count > 0) return bucket
  }
  return ordered[ordered.length - 1] ?? null
}

function buildDelta(current: number, previous: number): MetricDelta {
  const cur = toFiniteNumber(current)
  const prev = toFiniteNumber(previous)
  if (cur === prev) return { current: cur, previous: prev, direction: 'flat', pct: null }
  const direction: TrendDirection = cur > prev ? 'up' : 'down'
  if (prev === 0) return { current: cur, previous: prev, direction, pct: null }
  return {
    current: cur,
    previous: prev,
    direction,
    pct: Math.round(Math.abs((cur - prev) / prev) * 100),
  }
}

export interface MonthOverMonth {
  currentMonth: string | null
  previousMonth: string | null
  spend: MetricDelta
  cvs: MetricDelta
  events: MetricDelta
}

/**
 * Compares the newest bucket against the one immediately before it. Both are
 * taken in calendar order, so a quiet month still counts as a real baseline.
 */
export function monthOverMonth(monthly: UsageMonthlyBucket[] | null | undefined): MonthOverMonth {
  const ordered = sortMonthlyAscending(monthly)
  const current = ordered[ordered.length - 1] ?? null
  const previous = ordered[ordered.length - 2] ?? null
  const empty = { spent_usd: 0, cv_count: 0, event_count: 0 }
  const cur = current ?? empty
  const prev = previous ?? empty
  return {
    currentMonth: current?.month ?? null,
    previousMonth: previous?.month ?? null,
    spend: buildDelta(cur.spent_usd, prev.spent_usd),
    cvs: buildDelta(cur.cv_count, prev.cv_count),
    events: buildDelta(cur.event_count, prev.event_count),
  }
}

export interface RollupEntry {
  key: string
  amount: number
  fraction: number
}

export interface Rollup {
  entries: RollupEntry[]
  total: number
}

/**
 * Sums a per-bucket record (by_feature / by_model) across every month, or a
 * single month when monthKey is given. Sorted by spend, descending.
 */
export function rollupSplit(
  monthly: UsageMonthlyBucket[] | null | undefined,
  field: 'by_feature' | 'by_model',
  monthKey?: string | null,
): Rollup {
  const buckets = sortMonthlyAscending(monthly).filter(
    (bucket) => !monthKey || monthKey === 'all' || bucket.month === monthKey,
  )
  const sums = new Map<string, number>()
  for (const bucket of buckets) {
    for (const [key, value] of Object.entries(bucket[field] ?? {})) {
      const amount = toFiniteNumber(value)
      if (amount <= 0) continue
      sums.set(key, (sums.get(key) ?? 0) + amount)
    }
  }
  const total = [...sums.values()].reduce((sum, value) => sum + value, 0)
  const entries = [...sums.entries()]
    .sort((a, b) => b[1] - a[1])
    .map(([key, amount]) => ({
      key,
      amount,
      fraction: total > 0 ? amount / total : 0,
    }))
  return { entries, total }
}

function daysElapsedInMonth(monthKey: string, now: Date): number {
  const parsed = parseMonthKey(monthKey)
  if (!parsed) return 0
  const isCurrentMonth =
    parsed.year === now.getUTCFullYear() && parsed.month === now.getUTCMonth() + 1
  if (isCurrentMonth) return Math.max(1, now.getUTCDate())
  return daysInMonth(monthKey)
}

export function daysInMonth(monthKey: string): number {
  const parsed = parseMonthKey(monthKey)
  if (!parsed) return 30
  return new Date(Date.UTC(parsed.year, parsed.month, 0)).getUTCDate()
}

function pacingFor(daysRemaining: number | null, hasCap: boolean, dailyRate: number): PacingLevel {
  if (!hasCap) return 'unlimited'
  if (dailyRate <= 0) return 'idle'
  if (daysRemaining == null) return 'idle'
  if (daysRemaining < 14) return 'critical'
  if (daysRemaining < 45) return 'watch'
  return 'on-track'
}

/**
 * Projects when the credit pool runs dry, using the newest month's spend rate
 * pro-rated over the days elapsed so far in that month.
 */
export function burnForecast(input: {
  spentUsd: number
  budgetUsd: number | null | undefined
  remainingUsd: number | null | undefined
  monthly: UsageMonthlyBucket[] | null | undefined
  now?: Date
}): BurnForecast {
  const now = input.now ?? new Date()
  const hasCap = input.budgetUsd != null && input.budgetUsd > 0
  const budget = hasCap ? Number(input.budgetUsd) : 0
  const spent = toFiniteNumber(input.spentUsd)
  const remaining = input.remainingUsd != null
    ? Math.max(0, toFiniteNumber(input.remainingUsd))
    : Math.max(0, budget - spent)

  const reference = latestActiveMonth(input.monthly)
  const windowDays = reference ? daysElapsedInMonth(reference.month, now) : 0
  const windowSpend = reference ? toFiniteNumber(reference.spent_usd) : 0
  const dailyRate = windowDays > 0 ? windowSpend / windowDays : 0

  const daysRemaining = hasCap && dailyRate > 0
    ? Math.max(0, Math.floor(remaining / dailyRate))
    : null

  const depletionDate = daysRemaining != null
    ? new Date(now.getTime() + daysRemaining * MS_PER_DAY)
    : null

  return {
    dailyRate,
    daysRemaining,
    depletionDate,
    pacing: pacingFor(daysRemaining, hasCap, dailyRate),
    usedFraction: hasCap ? Math.min(1, Math.max(0, spent / budget)) : null,
  }
}

/**
 * Buckets events into a padded calendar grid for one month. The API has no
 * per-day endpoint, so this is derived from event timestamps.
 */
export function calendarMonth(
  events: UsageEventRecord[] | null | undefined,
  monthKey: string,
): CalendarMonth | null {
  const parsed = parseMonthKey(monthKey)
  if (!parsed) return null

  const total = daysInMonth(monthKey)
  const byDay = new Map<number, DayCell>()
  for (let day = 1; day <= total; day += 1) {
    const iso = `${monthKey}-${String(day).padStart(2, '0')}`
    byDay.set(day, { date: iso, dayOfMonth: day, eventCount: 0, spentUsd: 0 })
  }

  for (const event of events ?? []) {
    const at = new Date(event.created_at)
    if (Number.isNaN(at.getTime())) continue
    if (at.getUTCFullYear() !== parsed.year || at.getUTCMonth() + 1 !== parsed.month) continue
    const cell = byDay.get(at.getUTCDate())
    if (!cell) continue
    cell.eventCount += 1
    cell.spentUsd += toFiniteNumber(event.cost_usd)
  }

  const leadingBlanks = new Date(Date.UTC(parsed.year, parsed.month - 1, 1)).getUTCDay()
  const cells: (DayCell | null)[] = [
    ...Array.from({ length: leadingBlanks }, () => null),
    ...Array.from({ length: total }, (_, i) => byDay.get(i + 1) ?? null),
  ]

  const dayCells = [...byDay.values()]
  return {
    monthKey,
    cells,
    maxSpentUsd: dayCells.reduce((max, cell) => Math.max(max, cell.spentUsd), 0),
    totalSpentUsd: dayCells.reduce((sum, cell) => sum + cell.spentUsd, 0),
    activeDayCount: dayCells.filter((cell) => cell.eventCount > 0).length,
  }
}

/**
 * Running credit balance over the event stream. Falls back to cumulative spend
 * when the workspace has no credit cap.
 */
export function runningBalance(
  events: UsageEventRecord[] | null | undefined,
  budgetUsd: number | null | undefined,
): BalancePoint[] {
  const ordered = [...(events ?? [])]
    .filter((event) => !Number.isNaN(new Date(event.created_at).getTime()))
    .sort((a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime())
  if (ordered.length === 0) return []

  const hasCap = budgetUsd != null && budgetUsd > 0
  const budget = hasCap ? Number(budgetUsd) : 0
  let cumulative = 0
  const points: BalancePoint[] = [
    { date: ordered[0].created_at, value: hasCap ? budget : 0 },
  ]
  for (const event of ordered) {
    cumulative += toFiniteNumber(event.cost_usd)
    points.push({
      date: event.created_at,
      value: hasCap ? Math.max(0, budget - cumulative) : cumulative,
    })
  }
  return points
}

/** Highest-spend month, used to annotate the velocity chart. */
export function peakMonth(monthly: UsageMonthlyBucket[] | null | undefined): UsageMonthlyBucket | null {
  const ordered = sortMonthlyAscending(monthly)
  let peak: UsageMonthlyBucket | null = null
  for (const bucket of ordered) {
    if (bucket.spent_usd > 0 && (!peak || bucket.spent_usd > peak.spent_usd)) peak = bucket
  }
  return peak
}
