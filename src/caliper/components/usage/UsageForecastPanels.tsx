/**
 * Forecast-oriented panels: credit burn-down with a projected depletion point,
 * budget pacing, plain-language insights, per-member budget rings, and a daily
 * activity heatmap derived from event timestamps.
 */
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Icon } from '@/caliper/ui'
import {
  formatDayCount,
  formatMonthLong,
  formatUsd,
} from '@/lib/usage-format'
import type { BurnForecast, CalendarMonth, PacingLevel } from '@/lib/usage-analytics'
import {
  AreaTrend,
  CalendarHeatmap,
  HealthRing,
  SemiGauge,
  type UsageTone,
} from '@/caliper/components/usage/UsageCharts'

const RINGS_PER_PAGE = 15
const RING_SIZE_MIN = 44
const RING_SIZE_MAX = 88
const RING_GAP_X = 10

const PACING_COPY: Record<PacingLevel, { caption: string; sub: string; tone: UsageTone }> = {
  unlimited: { caption: 'Uncapped', sub: 'No Credit Pool Set', tone: 'neutral' },
  idle: { caption: 'Idle', sub: 'No Recent Spend to Project', tone: 'neutral' },
  'on-track': { caption: 'On Track', sub: 'Comfortably Within Budget', tone: 'ok' },
  watch: { caption: 'Watch', sub: 'Runway Shortening', tone: 'warn' },
  critical: { caption: 'Running Low', sub: 'Top Up Credits Soon', tone: 'bad' },
}

/**
 * Builds the descending balance curve plus a dashed straight-line projection
 * to depletion, so both share one y-scale.
 */
function burnSeries(remainingUsd: number, budgetUsd: number, forecast: BurnForecast) {
  const steps = 6
  const spent = Math.max(0, budgetUsd - remainingUsd)
  const actual = Array.from({ length: steps }, (_, i) => budgetUsd - (spent * i) / (steps - 1))

  if (forecast.dailyRate <= 0 || forecast.daysRemaining == null) {
    return { actual, projection: [] as number[] }
  }
  const projection = Array.from({ length: 5 }, (_, i) => {
    const fraction = (i + 1) / 5
    return Math.max(0, remainingUsd * (1 - fraction))
  })
  return { actual, projection }
}

export function UsageForecastRow({
  forecast,
  spentUsd,
  budgetUsd,
  remainingUsd,
}: {
  forecast: BurnForecast
  spentUsd: number
  budgetUsd: number | null
  remainingUsd: number | null
}) {
  const hasCap = budgetUsd != null && budgetUsd > 0
  const pacing = PACING_COPY[forecast.pacing]
  const remaining = remainingUsd ?? (hasCap ? Math.max(0, budgetUsd - spentUsd) : 0)
  const series = hasCap ? burnSeries(remaining, budgetUsd, forecast) : { actual: [], projection: [] }

  const depletionCopy = forecast.depletionDate
    ? forecast.depletionDate.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })
    : null

  return (
    <div className="usage-forecast-row">
      <section className="usage-panel" aria-labelledby="usage-burn-heading">
        <div className="usage-panel__head usage-panel__head--tight">
          <div>
            <h2 id="usage-burn-heading" className="usage-panel__title">Credit Burn-Down</h2>
            <p className="usage-panel__sub muted">
              Projected from the Most Recent Month&apos;s Spend Rate
            </p>
          </div>
          <div className="usage-burn__legend" aria-hidden>
            <span className="usage-burn__key usage-burn__key--actual">Actual</span>
            <span className="usage-burn__key usage-burn__key--projected">Projected</span>
          </div>
        </div>
        <div className="usage-panel__body">
          {!hasCap ? (
            <p className="usage-panel__footnote">
              This Workspace Has No Credit Pool, So There Is Nothing to Burn Down. Spend Is Billed as You Go.
            </p>
          ) : (
            <>
              <AreaTrend
                values={series.actual}
                projection={series.projection}
                tone="ok"
                height={168}
                showLimitRule={forecast.daysRemaining != null}
                label={`Credit Balance Falling from ${formatUsd(budgetUsd)} to ${formatUsd(remaining)}`}
              />
              <div className="usage-axis" aria-hidden>
                <span className="usage-axis__tick is-active">Today</span>
                <span className="usage-axis__tick">
                  {forecast.dailyRate > 0 ? `${formatUsd(forecast.dailyRate)}/Day` : 'No Burn'}
                </span>
                <span className="usage-axis__tick usage-axis__tick--alert">
                  {forecast.daysRemaining != null
                    ? `Depletes in ${formatDayCount(forecast.daysRemaining)}`
                    : 'No Projection'}
                </span>
              </div>
            </>
          )}
        </div>
      </section>

      <div className="usage-forecast-side">
        <section className="usage-panel usage-panel--center" aria-labelledby="usage-pacing-heading">
          <div className="usage-panel__head usage-panel__head--tight">
            <h2 id="usage-pacing-heading" className="usage-panel__title">Budget Pacing</h2>
          </div>
          <div className="usage-panel__body usage-panel__body--center">
            <SemiGauge
              fraction={forecast.usedFraction ?? 0}
              caption={pacing.caption}
              sub={pacing.sub}
              tone={pacing.tone}
              label={`Budget Pacing: ${pacing.caption}`}
            />
          </div>
        </section>

        <div className={`usage-insight usage-insight--${pacing.tone}`} role="note">
          <Icon name="sparkle" size={14} aria-hidden />
          <p>
            {!hasCap
              ? <>Spend Is Uncapped. <strong>{formatUsd(spentUsd)}</strong> Billed So Far.</>
              : forecast.daysRemaining == null
                ? <>No Spend Recorded Recently, So There Is No Burn Rate to Project From.</>
                : <>
                    At the Current Pace Your <strong>{formatUsd(remaining)}</strong> Lasts About{' '}
                    <strong>{formatDayCount(forecast.daysRemaining)}</strong>
                    {depletionCopy ? <>, around <strong>{depletionCopy}</strong></> : null}.
                  </>}
          </p>
        </div>
      </div>
    </div>
  )
}

/* ─── Member rings + daily heatmap ────────────────────────────────────── */

export interface MemberRing {
  id: string
  name: string
  email?: string | null
  avatarUrl?: string | null
  fraction: number | null
  centerText: string
  tone: UsageTone
}

function ringSizeForCount(containerWidth: number, count: number): number {
  if (count <= 0) return RING_SIZE_MAX
  const columns = Math.min(count, RINGS_PER_PAGE)
  const available = Math.max(0, containerWidth - RING_GAP_X * Math.max(0, columns - 1))
  const perCol = available / columns
  return Math.max(RING_SIZE_MIN, Math.min(RING_SIZE_MAX, Math.floor(perCol - 4)))
}

export function UsageActivityRow({
  rings,
  calendar,
  showRings,
}: {
  rings: MemberRing[]
  calendar: CalendarMonth | null
  showRings: boolean
}) {
  const ringsRef = useRef<HTMLDivElement>(null)
  const [page, setPage] = useState(0)
  const [ringSize, setRingSize] = useState(58)

  const pageCount = Math.max(1, Math.ceil(rings.length / RINGS_PER_PAGE))
  const safePage = Math.min(page, pageCount - 1)
  const pageRings = rings.slice(safePage * RINGS_PER_PAGE, safePage * RINGS_PER_PAGE + RINGS_PER_PAGE)

  useEffect(() => {
    setPage(0)
  }, [rings.length])

  useLayoutEffect(() => {
    const node = ringsRef.current
    if (!node || pageRings.length === 0) return

    const measure = () => {
      setRingSize(ringSizeForCount(node.clientWidth, pageRings.length))
    }
    measure()

    const observer = new ResizeObserver(measure)
    observer.observe(node)
    return () => observer.disconnect()
  }, [pageRings.length, safePage, showRings])

  return (
    <div
      className={`usage-activity-band${showRings ? '' : ' usage-activity-band--calendar-only'}`}
    >
      {showRings && (
        <section className="usage-activity-band__rings" aria-labelledby="usage-rings-heading">
          <div className="usage-activity-band__head">
            <h2 id="usage-rings-heading" className="usage-activity-band__title">Member Budget Health</h2>
            <p className="usage-activity-band__sub muted">Share of Each Member&apos;s Allocation Consumed</p>
          </div>
          {rings.length === 0 ? (
            <p className="usage-activity-band__note">No Team Members with Recorded Spend.</p>
          ) : (
            <>
              <div
                className="usage-rings"
                ref={ringsRef}
                style={{
                  gridTemplateColumns: `repeat(${pageRings.length}, minmax(0, 1fr))`,
                  gap: `${Math.max(8, Math.round(ringSize * 0.12))}px ${RING_GAP_X}px`,
                  ['--u-ring-caption-max' as string]: `${Math.max(ringSize, 56)}px`,
                }}
              >
                {pageRings.map((ring) => (
                  <HealthRing
                    key={ring.id}
                    fraction={ring.fraction ?? 0}
                    caption={ring.name}
                    centerText={ring.centerText}
                    tone={ring.tone}
                    size={ringSize}
                    avatarUrl={ring.avatarUrl}
                    email={ring.email}
                  />
                ))}
              </div>
              {pageCount > 1 && (
                <nav className="usage-rings-pager" aria-label="Member Budget Pages">
                  <button
                    type="button"
                    className="usage-rings-pager__btn"
                    onClick={() => setPage((p) => Math.max(0, p - 1))}
                    disabled={safePage === 0}
                  >
                    <Icon name="chevron-left" size={13} aria-hidden />
                    Previous
                  </button>
                  <span className="usage-rings-pager__status" aria-live="polite">
                    {safePage + 1} / {pageCount}
                    <span className="muted"> · {rings.length} Members</span>
                  </span>
                  <button
                    type="button"
                    className="usage-rings-pager__btn"
                    onClick={() => setPage((p) => Math.min(pageCount - 1, p + 1))}
                    disabled={safePage >= pageCount - 1}
                  >
                    Next
                    <Icon name="chevron-right" size={13} aria-hidden />
                  </button>
                </nav>
              )}
            </>
          )}
        </section>
      )}

      <section className="usage-activity-band__calendar" aria-labelledby="usage-calendar-heading">
        <div className="usage-activity-band__head">
          <h2 id="usage-calendar-heading" className="usage-activity-band__title">Daily Activity</h2>
          <p className="usage-activity-band__sub muted">
            {calendar ? formatMonthLong(calendar.monthKey) : 'Pick a Month Above'}
          </p>
        </div>
        {!calendar ? (
          <p className="usage-activity-band__note">
            Choose a Month Above to Break Activity Down by Day.
          </p>
        ) : (
          <>
            <CalendarHeatmap month={calendar} formatAmount={formatUsd} />
            <p className="usage-activity-band__note">
              {calendar.activeDayCount === 0
                ? 'No Activity Logged This Month.'
                : `${calendar.activeDayCount} Active Day${calendar.activeDayCount === 1 ? '' : 's'} · ${formatUsd(calendar.totalSpentUsd)} Total`}
            </p>
          </>
        )}
      </section>
    </div>
  )
}
