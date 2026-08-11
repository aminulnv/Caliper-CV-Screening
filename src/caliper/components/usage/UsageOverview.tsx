/**
 * Usage overview deck: masthead, stat rail, month-over-month momentum, the
 * gauge/velocity/breakdown row, and the team heat matrix with a live ticker.
 */
import { Link } from 'react-router-dom'
import { Badge, Btn, Icon } from '@/caliper/ui'
import { featureMeta } from '@/lib/usage-display'
import {
  formatCount,
  formatMonthLabel,
  formatMonthShort,
  formatUsd,
} from '@/lib/usage-format'
import type {
  MetricDelta,
  Rollup,
  UsageEventRecord,
  UsageMonthlyBucket,
} from '@/lib/usage-analytics'
import {
  AreaTrend,
  DonutLegend,
  HeatMatrix,
  RadialGauge,
  SegmentDonut,
  Sparkline,
  toneForIndex,
  type DonutSegment,
  type HeatMatrixRow,
  type UsageTone,
} from '@/caliper/components/usage/UsageCharts'

/* ─── Masthead ────────────────────────────────────────────────────────── */

export function UsageMasthead({
  periodLabel,
  months,
  selectedMonth,
  onSelectMonth,
  eventCount,
}: {
  periodLabel: string
  months: string[]
  selectedMonth: string
  onSelectMonth: (month: string) => void
  eventCount: number
}) {
  const recentMonths = months.slice(-6)

  return (
    <header className="usage-masthead">
      <div className="usage-masthead__lead">
        <div className="usage-masthead__titles">
          <h1 className="usage-masthead__title">Usage</h1>
          {eventCount > 0 && (
            <Badge tone="ok" dot>Live</Badge>
          )}
        </div>
        <p className="usage-masthead__sub">
          AI spend, credit runway and per-member activity · {periodLabel}
        </p>
      </div>
      <div className="usage-masthead__actions">
        <div className="usage-period" role="group" aria-label="Reporting period">
          <button
            type="button"
            className={`usage-period__btn${selectedMonth === 'all' ? ' is-active' : ''}`}
            aria-pressed={selectedMonth === 'all'}
            onClick={() => onSelectMonth('all')}
          >
            All time
          </button>
          {recentMonths.map((month) => (
            <button
              key={month}
              type="button"
              className={`usage-period__btn${selectedMonth === month ? ' is-active' : ''}`}
              aria-pressed={selectedMonth === month}
              onClick={() => onSelectMonth(month)}
            >
              {formatMonthShort(month)}
            </button>
          ))}
        </div>
        <Link to="/settings">
          <Btn variant="primary" icon="sliders">Manage credits</Btn>
        </Link>
      </div>
    </header>
  )
}

/* ─── Stat rail ───────────────────────────────────────────────────────── */

export interface StatRailItem {
  key: string
  label: string
  value: string
  sub?: string
  tone: UsageTone
  spark?: number[]
}

export function UsageStatRail({ items }: { items: StatRailItem[] }) {
  return (
    <div className="usage-rail">
      {items.map((item) => (
        <div key={item.key} className="usage-stat">
          <div className="usage-stat__body">
            <div className="usage-stat__label">{item.label}</div>
            <div className={`usage-stat__value usage-stat__value--${item.tone}`}>{item.value}</div>
            {item.sub && <div className="usage-stat__sub">{item.sub}</div>}
          </div>
          {item.spark && item.spark.length > 1 && (
            <Sparkline values={item.spark} tone={item.tone} width={56} height={32} />
          )}
        </div>
      ))}
    </div>
  )
}

/* ─── Month-over-month momentum ───────────────────────────────────────── */

function deltaTone(delta: MetricDelta, risingIsGood: boolean): UsageTone {
  if (delta.direction === 'flat') return 'neutral'
  const good = delta.direction === 'up' ? risingIsGood : !risingIsGood
  return good ? 'ok' : 'warn'
}

function deltaText(delta: MetricDelta): string {
  if (delta.direction === 'flat') return 'no change'
  const arrow = delta.direction === 'up' ? '↑' : '↓'
  if (delta.pct == null) return `${arrow} new`
  return `${arrow} ${delta.pct}%`
}

export function UsageMomentum({
  spend,
  cvs,
  events,
  previousMonth,
}: {
  spend: MetricDelta
  cvs: MetricDelta
  events: MetricDelta
  previousMonth: string | null
}) {
  const baseline = previousMonth ? `vs ${formatMonthLabel(previousMonth)}` : 'no prior month'
  const cards = [
    { key: 'spend', label: 'Spend', value: formatUsd(spend.current), delta: spend, risingIsGood: false },
    { key: 'cvs', label: 'CVs screened', value: String(cvs.current), delta: cvs, risingIsGood: true },
    { key: 'events', label: 'AI calls', value: String(events.current), delta: events, risingIsGood: true },
  ]

  return (
    <div className="usage-momentum">
      {cards.map((card) => (
        <div key={card.key} className="usage-momentum__card">
          <div className="usage-stat__label">{card.label}</div>
          <div className="usage-momentum__row">
            <span className="usage-momentum__value">{card.value}</span>
            <span className={`usage-momentum__delta usage-momentum__delta--${deltaTone(card.delta, card.risingIsGood)}`}>
              {deltaText(card.delta)}
            </span>
          </div>
          <div className="usage-stat__sub">{baseline}</div>
        </div>
      ))}
    </div>
  )
}

/* ─── Gauge · velocity · breakdown deck ───────────────────────────────── */

export function featureSegments(rollup: Rollup, toneByFeature: Map<string, UsageTone>): DonutSegment[] {
  return rollup.entries.slice(0, 6).map((entry) => ({
    key: entry.key,
    label: featureMeta(entry.key).label,
    amount: entry.amount,
    fraction: entry.fraction,
    tone: toneByFeature.get(entry.key) ?? 'neutral',
  }))
}

/** Assigns each feature a distinct chart tone, ordered by spend. */
export function buildFeatureToneMap(rollup: Rollup): Map<string, UsageTone> {
  return new Map(rollup.entries.map((entry, index) => [entry.key, toneForIndex(index)]))
}

export function UsageDeck({
  spentUsd,
  budgetUsd,
  usedFraction,
  monthly,
  featureRollup,
  peakBucket,
  toneByFeature,
}: {
  spentUsd: number
  budgetUsd: number | null
  usedFraction: number | null
  monthly: UsageMonthlyBucket[]
  featureRollup: Rollup
  peakBucket: UsageMonthlyBucket | null
  toneByFeature: Map<string, UsageTone>
}) {
  const series = monthly.map((bucket) => bucket.spent_usd)
  const peakIndex = peakBucket ? monthly.findIndex((bucket) => bucket.month === peakBucket.month) : -1
  const segments = featureSegments(featureRollup, toneByFeature)
  const hasCap = budgetUsd != null && budgetUsd > 0

  return (
    <div className="usage-deck">
      <section className="usage-panel usage-panel--center" aria-labelledby="usage-gauge-heading">
        <div className="usage-panel__head usage-panel__head--tight">
          <h2 id="usage-gauge-heading" className="usage-panel__title">Credits used</h2>
        </div>
        <div className="usage-panel__body usage-panel__body--center">
          <RadialGauge
            fraction={usedFraction ?? 0}
            primary={usedFraction != null ? `${Math.round(usedFraction * 1000) / 10}%` : formatUsd(spentUsd)}
            secondary={hasCap ? `${formatUsd(spentUsd)} / ${formatUsd(budgetUsd)}` : 'uncapped'}
            tone={usedFraction != null && usedFraction > 0.85 ? 'bad' : usedFraction != null && usedFraction > 0.6 ? 'warn' : 'brand'}
            label={hasCap ? `${formatUsd(spentUsd)} of ${formatUsd(budgetUsd)} credits used` : `${formatUsd(spentUsd)} spent, no credit cap`}
          />
          <p className="usage-panel__footnote">
            {hasCap ? 'Share of your allocated credit pool' : 'Pay as you go — no credit pool'}
          </p>
        </div>
      </section>

      <section className="usage-panel" aria-labelledby="usage-velocity-heading">
        <div className="usage-panel__head usage-panel__head--tight">
          <h2 id="usage-velocity-heading" className="usage-panel__title">Spend velocity</h2>
          {peakBucket && (
            <span className="usage-panel__flag">
              Peak {formatMonthShort(peakBucket.month)} · {formatUsd(peakBucket.spent_usd)}
            </span>
          )}
        </div>
        <div className="usage-panel__body">
          <AreaTrend
            values={series}
            tone="brand"
            height={148}
            emphasisIndex={peakIndex >= 0 ? peakIndex : undefined}
            label={`Monthly spend across ${formatCount(monthly.length, 'month')}`}
          />
          <div className="usage-axis" aria-hidden>
            {monthly.map((bucket) => (
              <span
                key={bucket.month}
                className={`usage-axis__tick${bucket.spent_usd > 0 ? ' is-active' : ''}`}
              >
                {formatMonthShort(bucket.month)}
              </span>
            ))}
          </div>
        </div>
      </section>

      <section className="usage-panel" aria-labelledby="usage-feature-heading">
        <div className="usage-panel__head usage-panel__head--tight">
          <h2 id="usage-feature-heading" className="usage-panel__title">By feature</h2>
        </div>
        <div className="usage-panel__body">
          {segments.length === 0 ? (
            <p className="usage-panel__footnote">No spend recorded yet.</p>
          ) : (
            <div className="usage-donut-row">
              <SegmentDonut
                segments={segments}
                centerPrimary={formatUsd(featureRollup.total)}
                centerSecondary="total"
                size={104}
                label="Spend by feature"
              />
              <DonutLegend segments={segments} />
            </div>
          )}
        </div>
      </section>
    </div>
  )
}

/* ─── Team heat matrix + live ticker ──────────────────────────────────── */

export function UsageTeamHeat({
  months,
  rows,
  events,
  selectedMonth,
  onSelectMonth,
  toneByFeature,
}: {
  months: string[]
  rows: HeatMatrixRow[]
  events: UsageEventRecord[]
  selectedMonth: string
  onSelectMonth: (month: string) => void
  toneByFeature: Map<string, UsageTone>
}) {
  const ticker = events.slice(0, 7)

  return (
    <div className="usage-split-row">
      {rows.length > 0 && months.length > 0 && (
        <section className="usage-panel" aria-labelledby="usage-heat-heading">
          <div className="usage-panel__head usage-panel__head--tight">
            <div>
              <h2 id="usage-heat-heading" className="usage-panel__title">Team spend heat</h2>
              <p className="usage-panel__sub muted">Darker cells mean heavier spend that month</p>
            </div>
          </div>
          <div className="usage-panel__body">
            <HeatMatrix
              months={months.slice(-6)}
              rows={rows}
              monthLabel={formatMonthShort}
              formatAmount={formatUsd}
              activeMonth={selectedMonth === 'all' ? null : selectedMonth}
              onSelectMonth={onSelectMonth}
            />
          </div>
        </section>
      )}

      <section className="usage-panel" aria-labelledby="usage-ticker-heading">
        <div className="usage-panel__head usage-panel__head--tight">
          <h2 id="usage-ticker-heading" className="usage-panel__title">Live events</h2>
          <span className="usage-panel__meta mono muted">{formatCount(events.length, 'event')}</span>
        </div>
        <div className="usage-panel__body">
          {ticker.length === 0 ? (
            <p className="usage-panel__footnote">Nothing logged in this period.</p>
          ) : (
            <ul className="usage-ticker">
              {ticker.map((event) => (
                <li key={event.id} className="usage-ticker__row">
                  <span
                    className={`usage-ticker__dot u-tone--${toneByFeature.get(event.feature) ?? 'neutral'}`}
                    aria-hidden
                  />
                  <span className="usage-ticker__label">
                    {featureMeta(event.feature).label}
                    <span className="usage-ticker__model mono"> · {event.model}</span>
                  </span>
                  <span className="usage-ticker__cost mono">{formatUsd(event.cost_usd)}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>
    </div>
  )
}

/* ─── Cost guide ──────────────────────────────────────────────────────── */

export function UsageGuide() {
  return (
    <aside className="usage-guide" aria-label="Cost guide">
      <div className="usage-guide__icon" aria-hidden>
        <Icon name="info" size={18} />
      </div>
      <div>
        <div className="usage-guide__label">Cost guide</div>
        <p className="usage-guide__text muted">
          Screening typically costs about <strong>$0.02–0.03 per CV</strong> on Claude Sonnet, depending on
          CV length and criteria count. Criteria generation is usually under <strong>$0.20 per job</strong>.
        </p>
      </div>
    </aside>
  )
}
