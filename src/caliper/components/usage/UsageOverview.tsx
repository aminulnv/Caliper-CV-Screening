/**
 * Usage overview deck: masthead, stat rail, month-over-month momentum, the
 * gauge/velocity/breakdown row, and the team heat matrix with a live ticker.
 */
import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Badge, Btn, Icon } from '@/caliper/ui'
import { featureMeta } from '@/lib/usage-display'
import {
  formatCount,
  formatEventTimestamp,
  formatMonthLabel,
  formatMonthShort,
  formatUsd,
} from '@/lib/usage-format'
import {
  groupUsageEventsByFeature,
  type MetricDelta,
  type Rollup,
  type UsageEventRecord,
  type UsageMonthlyBucket,
} from '@/lib/usage-analytics'
import {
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
import { UsageSpendLineGraph } from '@/caliper/components/usage/UsageSpendLineGraph'

const LIVE_EVENTS_CAP = 24

function LiveEventsTicker({
  events,
  toneByFeature,
}: {
  events: UsageEventRecord[]
  toneByFeature: Map<string, UsageTone>
}) {
  const groups = useMemo(
    () => groupUsageEventsByFeature(events, { limit: LIVE_EVENTS_CAP }),
    [events],
  )
  const [openFeatures, setOpenFeatures] = useState<Record<string, boolean>>({})

  useEffect(() => {
    if (groups.length === 0) {
      setOpenFeatures({})
      return
    }
    setOpenFeatures({ [groups[0].feature]: true })
  }, [groups])

  if (groups.length === 0) {
    return <p className="usage-panel__footnote">Nothing Logged in This Period.</p>
  }

  return (
    <ul className="usage-ticker">
      {groups.map((group) => {
        const open = Boolean(openFeatures[group.feature])
        const tone = toneByFeature.get(group.feature) ?? 'neutral'
        return (
          <li key={group.feature} className={`usage-ticker__group${open ? ' is-open' : ''}`}>
            <button
              type="button"
              className="usage-ticker__toggle"
              aria-expanded={open}
              onClick={() => {
                setOpenFeatures((current) => ({
                  ...current,
                  [group.feature]: !current[group.feature],
                }))
              }}
            >
              <span className={`usage-ticker__dot u-tone--${tone}`} aria-hidden />
              <span className="usage-ticker__group-main">
                <span className="usage-ticker__group-title">{featureMeta(group.feature).label}</span>
                <span className="usage-ticker__group-meta mono muted">
                  {formatCount(group.events.length, 'call')}
                  {' · '}
                  {formatUsd(group.totalUsd)}
                  {' · '}
                  {formatEventTimestamp(group.latestAt)}
                </span>
              </span>
              <Icon
                name="chevron-down"
                size={14}
                className={`usage-ticker__chevron${open ? ' is-open' : ''}`}
                aria-hidden
              />
            </button>
            {open && (
              <ul className="usage-ticker__children">
                {group.events.map((event) => (
                  <li key={event.id} className="usage-ticker__child">
                    <span className="usage-ticker__child-model mono">{event.model}</span>
                    <span className="usage-ticker__child-time mono muted">
                      {formatEventTimestamp(event.created_at)}
                    </span>
                    <span className="usage-ticker__cost mono">{formatUsd(event.cost_usd)}</span>
                  </li>
                ))}
              </ul>
            )}
          </li>
        )
      })}
    </ul>
  )
}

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
          AI Spend, Credit Runway and Per-Member Activity · {periodLabel}
        </p>
      </div>
      <div className="usage-masthead__actions">
        <div className="usage-period" role="group" aria-label="Reporting Period">
          <button
            type="button"
            className={`usage-period__btn${selectedMonth === 'all' ? ' is-active' : ''}`}
            aria-pressed={selectedMonth === 'all'}
            onClick={() => onSelectMonth('all')}
          >
            All Time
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
          <Btn variant="primary" icon="sliders">Manage Credits</Btn>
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
  if (delta.direction === 'flat') return 'No Change'
  const arrow = delta.direction === 'up' ? '↑' : '↓'
  if (delta.pct == null) return `${arrow} New`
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
  const baseline = previousMonth ? `Vs ${formatMonthLabel(previousMonth)}` : 'No Prior Month'
  const cards = [
    { key: 'spend', label: 'Spend', value: formatUsd(spend.current), delta: spend, risingIsGood: false },
    { key: 'cvs', label: 'CVs Screened', value: String(cvs.current), delta: cvs, risingIsGood: true },
    { key: 'events', label: 'AI Calls', value: String(events.current), delta: events, risingIsGood: true },
  ]

  return (
    <div className="usage-momentum">
      {cards.map((card) => {
        const tone = deltaTone(card.delta, card.risingIsGood)
        return (
          <div key={card.key} className="usage-momentum__card">
            <div className="usage-momentum__lead">
              <div className="usage-stat__label">{card.label}</div>
              <div className="usage-momentum__row">
                <span className="usage-momentum__value">{card.value}</span>
              </div>
              <div className="usage-stat__sub">{baseline}</div>
            </div>
            <span className={`usage-momentum__delta usage-momentum__delta-block usage-momentum__delta--${tone}`}>
              {deltaText(card.delta)}
            </span>
          </div>
        )
      })}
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

/** Spend velocity + credits + feature mix in one animated horizontal band. */
const INSIGHT_RING_SIZE = 156

export function UsageInsightBand({
  monthly,
  growthLabel,
  totalSpendLabel,
  spentUsd,
  budgetUsd,
  usedFraction,
  featureRollup,
  toneByFeature,
}: {
  monthly: UsageMonthlyBucket[]
  growthLabel: string | null
  totalSpendLabel: string
  spentUsd: number
  budgetUsd: number | null
  usedFraction: number | null
  featureRollup: Rollup
  toneByFeature: Map<string, UsageTone>
}) {
  const [phase, setPhase] = useState(0)
  const segments = featureSegments(featureRollup, toneByFeature)
  const hasCap = budgetUsd != null && budgetUsd > 0

  useEffect(() => {
    const timers = [
      window.setTimeout(() => setPhase(1), 80),
      window.setTimeout(() => setPhase(2), 380),
      window.setTimeout(() => setPhase(3), 720),
    ]
    return () => timers.forEach(window.clearTimeout)
  }, [])

  return (
    <div className="usage-insight-band" data-phase={phase}>
      <div
        className={`usage-insight-band__cell usage-insight-band__velocity${phase >= 1 ? ' is-visible' : ''}`}
      >
        <UsageSpendLineGraph
          embedded
          monthly={monthly}
          growthLabel={growthLabel}
          totalSpendLabel={totalSpendLabel}
        />
      </div>

      <section
        className={`usage-insight-band__cell usage-insight-band__side usage-insight-band__credits${phase >= 2 ? ' is-visible' : ''}`}
        style={{ transitionDelay: '120ms' }}
        aria-labelledby="usage-gauge-heading"
      >
        <h2 id="usage-gauge-heading" className="usage-insight-band__title">Credits Used</h2>
        <div className="usage-insight-band__side-main">
          <RadialGauge
            size={INSIGHT_RING_SIZE}
            fraction={usedFraction ?? 0}
            primary={usedFraction != null ? `${Math.round(usedFraction * 1000) / 10}%` : formatUsd(spentUsd)}
            secondary={hasCap ? `${formatUsd(spentUsd)} / ${formatUsd(budgetUsd)}` : 'Uncapped'}
            tone={usedFraction != null && usedFraction > 0.85 ? 'bad' : usedFraction != null && usedFraction > 0.6 ? 'warn' : 'brand'}
            label={hasCap ? `${formatUsd(spentUsd)} of ${formatUsd(budgetUsd)} Credits Used` : `${formatUsd(spentUsd)} Spent, No Credit Cap`}
          />
        </div>
        <p className="usage-insight-band__note">
          {hasCap ? 'Share of Allocated Credits' : 'Pay as You Go'}
        </p>
      </section>

      <section
        className={`usage-insight-band__cell usage-insight-band__side usage-insight-band__features${phase >= 2 ? ' is-visible' : ''}`}
        style={{ transitionDelay: '240ms' }}
        aria-labelledby="usage-feature-heading"
      >
        <h2 id="usage-feature-heading" className="usage-insight-band__title">By Feature</h2>
        <div className="usage-insight-band__side-main">
          {segments.length === 0 ? (
            <p className="usage-insight-band__note">No Spend Recorded Yet.</p>
          ) : (
            <div className="usage-insight-band__donut">
              <SegmentDonut
                segments={segments}
                centerPrimary={formatUsd(featureRollup.total)}
                centerSecondary="Total"
                size={INSIGHT_RING_SIZE}
                label="Spend by Feature"
              />
              <DonutLegend segments={segments} />
            </div>
          )}
        </div>
        <p className="usage-insight-band__note usage-insight-band__note--spacer" aria-hidden>
          &nbsp;
        </p>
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
  return (
    <div className="usage-split-row">
      {rows.length > 0 && months.length > 0 && (
        <section className="usage-panel" aria-labelledby="usage-heat-heading">
          <div className="usage-panel__head usage-panel__head--tight">
            <div>
              <h2 id="usage-heat-heading" className="usage-panel__title">Team Spend Heat</h2>
              <p className="usage-panel__sub muted">Darker Cells Mean Heavier Spend That Month</p>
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
          <h2 id="usage-ticker-heading" className="usage-panel__title">Live Events</h2>
          <span className="usage-panel__meta mono muted">{formatCount(events.length, 'event')}</span>
        </div>
        <div className="usage-panel__body">
          <LiveEventsTicker events={events} toneByFeature={toneByFeature} />
        </div>
      </section>
    </div>
  )
}

/* ─── Cost guide ──────────────────────────────────────────────────────── */

export function UsageGuide() {
  return (
    <aside className="usage-guide" aria-label="Cost Guide">
      <div className="usage-guide__icon" aria-hidden>
        <Icon name="info" size={18} />
      </div>
      <div>
        <div className="usage-guide__label">Cost Guide</div>
        <p className="usage-guide__text muted">
          Screening Typically Costs About <strong>$0.02–0.03 Per CV</strong> on Claude Sonnet, Depending on
          CV Length and Criteria Count. Criteria Generation Is Usually Under <strong>$0.20 Per Job</strong>.
        </p>
      </div>
    </aside>
  )
}
