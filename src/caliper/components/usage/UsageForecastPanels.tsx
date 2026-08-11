/**
 * Forecast-oriented panels: credit burn-down with a projected depletion point,
 * budget pacing, plain-language insights, per-member budget rings, and a daily
 * activity heatmap derived from event timestamps.
 */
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

const PACING_COPY: Record<PacingLevel, { caption: string; sub: string; tone: UsageTone }> = {
  unlimited: { caption: 'Uncapped', sub: 'No credit pool set', tone: 'neutral' },
  idle: { caption: 'Idle', sub: 'No recent spend to project', tone: 'neutral' },
  'on-track': { caption: 'On track', sub: 'Comfortably within budget', tone: 'ok' },
  watch: { caption: 'Watch', sub: 'Runway shortening', tone: 'warn' },
  critical: { caption: 'Running low', sub: 'Top up credits soon', tone: 'bad' },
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
            <h2 id="usage-burn-heading" className="usage-panel__title">Credit burn-down</h2>
            <p className="usage-panel__sub muted">
              Projected from the most recent month&apos;s spend rate
            </p>
          </div>
          <div className="usage-burn__legend" aria-hidden>
            <span className="usage-burn__key usage-burn__key--actual">actual</span>
            <span className="usage-burn__key usage-burn__key--projected">projected</span>
          </div>
        </div>
        <div className="usage-panel__body">
          {!hasCap ? (
            <p className="usage-panel__footnote">
              This workspace has no credit pool, so there is nothing to burn down. Spend is billed as you go.
            </p>
          ) : (
            <>
              <AreaTrend
                values={series.actual}
                projection={series.projection}
                tone="ok"
                height={168}
                showLimitRule={forecast.daysRemaining != null}
                label={`Credit balance falling from ${formatUsd(budgetUsd)} to ${formatUsd(remaining)}`}
              />
              <div className="usage-axis" aria-hidden>
                <span className="usage-axis__tick is-active">Today</span>
                <span className="usage-axis__tick">
                  {forecast.dailyRate > 0 ? `${formatUsd(forecast.dailyRate)}/day` : 'no burn'}
                </span>
                <span className="usage-axis__tick usage-axis__tick--alert">
                  {forecast.daysRemaining != null
                    ? `depletes in ${formatDayCount(forecast.daysRemaining)}`
                    : 'no projection'}
                </span>
              </div>
            </>
          )}
        </div>
      </section>

      <div className="usage-forecast-side">
        <section className="usage-panel usage-panel--center" aria-labelledby="usage-pacing-heading">
          <div className="usage-panel__head usage-panel__head--tight">
            <h2 id="usage-pacing-heading" className="usage-panel__title">Budget pacing</h2>
          </div>
          <div className="usage-panel__body usage-panel__body--center">
            <SemiGauge
              fraction={forecast.usedFraction ?? 0}
              caption={pacing.caption}
              sub={pacing.sub}
              tone={pacing.tone}
              label={`Budget pacing: ${pacing.caption}`}
            />
          </div>
        </section>

        <div className={`usage-insight usage-insight--${pacing.tone}`} role="note">
          <Icon name="sparkle" size={14} aria-hidden />
          <p>
            {!hasCap
              ? <>Spend is uncapped — <strong>{formatUsd(spentUsd)}</strong> billed so far.</>
              : forecast.daysRemaining == null
                ? <>No spend recorded recently, so there is no burn rate to project from.</>
                : <>
                    At the current pace your <strong>{formatUsd(remaining)}</strong> lasts about{' '}
                    <strong>{formatDayCount(forecast.daysRemaining)}</strong>
                    {depletionCopy ? <> — around <strong>{depletionCopy}</strong></> : null}.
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
  fraction: number | null
  centerText: string
  tone: UsageTone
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
  return (
    <div className="usage-split-row">
      {showRings && (
        <section className="usage-panel" aria-labelledby="usage-rings-heading">
          <div className="usage-panel__head usage-panel__head--tight">
            <div>
              <h2 id="usage-rings-heading" className="usage-panel__title">Member budget health</h2>
              <p className="usage-panel__sub muted">Share of each member&apos;s allocation consumed</p>
            </div>
          </div>
          <div className="usage-panel__body">
            {rings.length === 0 ? (
              <p className="usage-panel__footnote">No team members with recorded spend.</p>
            ) : (
              <div className="usage-rings">
                {rings.map((ring) => (
                  <HealthRing
                    key={ring.id}
                    fraction={ring.fraction ?? 0}
                    caption={ring.name}
                    centerText={ring.centerText}
                    tone={ring.tone}
                  />
                ))}
              </div>
            )}
          </div>
        </section>
      )}

      <section className="usage-panel" aria-labelledby="usage-calendar-heading">
        <div className="usage-panel__head usage-panel__head--tight">
          <div>
            <h2 id="usage-calendar-heading" className="usage-panel__title">Daily activity</h2>
            <p className="usage-panel__sub muted">
              {calendar ? formatMonthLong(calendar.monthKey) : 'Pick a month to see day-by-day spend'}
            </p>
          </div>
        </div>
        <div className="usage-panel__body">
          {!calendar ? (
            <p className="usage-panel__footnote">
              Choose a month above to break activity down by day.
            </p>
          ) : (
            <>
              <CalendarHeatmap month={calendar} formatAmount={formatUsd} />
              <p className="usage-panel__footnote">
                {calendar.activeDayCount === 0
                  ? 'No activity logged this month.'
                  : `${calendar.activeDayCount} active day${calendar.activeDayCount === 1 ? '' : 's'} · ${formatUsd(calendar.totalSpentUsd)} total`}
              </p>
            </>
          )}
        </div>
      </section>
    </div>
  )
}
