/**
 * Billing-statement view of the same data: running credit balance, an
 * invoice-style summary, spend by category, and every AI call rendered as a
 * transaction line item.
 */
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Btn, Icon } from '@/caliper/ui'
import { featureMeta } from '@/lib/usage-display'
import {
  formatCount,
  formatEventDate,
  formatMonthLong,
  formatUsd,
} from '@/lib/usage-format'
import type { BalancePoint, Rollup, UsageEventRecord } from '@/lib/usage-analytics'
import {
  AreaTrend,
  DonutLegend,
  SegmentDonut,
  type DonutSegment,
  type UsageTone,
} from '@/caliper/components/usage/UsageCharts'

const TRANSACTIONS_PER_PAGE = 10

export function UsageStatement({
  periodLabel,
  selectedMonth,
  balancePoints,
  budgetUsd,
  spentUsd,
  remainingUsd,
  modelRollup,
  segments,
  events,
  loading,
  toneByFeature,
}: {
  periodLabel: string
  selectedMonth: string
  balancePoints: BalancePoint[]
  budgetUsd: number | null
  spentUsd: number
  remainingUsd: number | null
  modelRollup: Rollup
  segments: DonutSegment[]
  events: UsageEventRecord[]
  loading: boolean
  toneByFeature: Map<string, UsageTone>
}) {
  const hasCap = budgetUsd != null && budgetUsd > 0
  const balanceSeries = balancePoints.map((point) => point.value)
  const headline = hasCap ? formatUsd(remainingUsd ?? Math.max(0, budgetUsd - spentUsd)) : formatUsd(spentUsd)

  const [page, setPage] = useState(1)
  useEffect(() => { setPage(1) }, [selectedMonth])

  const pageCount = Math.max(1, Math.ceil(events.length / TRANSACTIONS_PER_PAGE))
  // Clamped rather than reset, so a shrinking list can never render a blank page.
  const currentPage = Math.min(page, pageCount)
  const firstIndex = (currentPage - 1) * TRANSACTIONS_PER_PAGE
  const pageEvents = events.slice(firstIndex, firstIndex + TRANSACTIONS_PER_PAGE)

  return (
    <section className="usage-statement" aria-labelledby="usage-statement-heading">
      <header className="usage-statement__head">
        <div>
          <div className="usage-statement__eyebrow">Usage statement</div>
          <h2 id="usage-statement-heading" className="usage-statement__period">
            {selectedMonth === 'all' ? 'All time' : formatMonthLong(selectedMonth)}
          </h2>
        </div>
        <Link to="/settings">
          <Btn size="sm" variant="ghost" icon="sliders">Manage credits</Btn>
        </Link>
      </header>

      <div className="usage-statement__body">
        <div className="usage-statement__main">
          <div className="usage-statement__balance">
            <div className="usage-stat__label">{hasCap ? 'Running balance' : 'Total billed'}</div>
            <div className="usage-statement__figure">
              {headline}
              <span className="usage-statement__figure-note">{hasCap ? 'remaining' : 'to date'}</span>
            </div>
          </div>

          {balanceSeries.length > 1 ? (
            <AreaTrend
              values={balanceSeries}
              tone={hasCap ? 'brand' : 'violet'}
              height={124}
              label={hasCap ? 'Credit balance over time' : 'Cumulative spend over time'}
            />
          ) : (
            <p className="usage-panel__footnote">
              Not enough events in this period to plot a balance line.
            </p>
          )}

          <div className="usage-statement__ledger-head">
            <span className="usage-stat__label">Transactions</span>
            <span className="usage-panel__meta mono muted">
              {loading
                ? 'Loading…'
                : events.length > TRANSACTIONS_PER_PAGE
                  ? `${firstIndex + 1}–${firstIndex + pageEvents.length} of ${formatCount(events.length, 'call')}`
                  : formatCount(events.length, 'call')}
            </span>
          </div>

          {events.length === 0 ? (
            <div className="usage-empty usage-empty--compact">
              <div className="usage-empty__icon" aria-hidden><Icon name="sparkle" size={22} /></div>
              <p className="usage-empty__title">No AI calls in {periodLabel.toLowerCase()}</p>
              <p className="usage-empty__sub muted">Run a screening from Jobs to start tracking spend per CV.</p>
              <Link to="/jobs">
                <Btn variant="primary" size="sm" icon="briefcase">Open Jobs</Btn>
              </Link>
            </div>
          ) : (
            <>
              <ul className="usage-ledger">
                {pageEvents.map((event) => (
                  <li key={event.id} className="usage-ledger__row">
                    <span className="usage-ledger__date mono">{formatEventDate(event.created_at)}</span>
                    <span className={`usage-ledger__chip u-tone--${toneByFeature.get(event.feature) ?? 'neutral'}`}>
                      {featureMeta(event.feature).label}
                    </span>
                    <span className="usage-ledger__model mono">{event.model}</span>
                    <span className="usage-ledger__amount mono">{formatUsd(event.cost_usd)}</span>
                    <span className="usage-ledger__link">
                      {event.run_id ? (
                        <Link to={`/runs/${event.run_id}`} className="mono">Run</Link>
                      ) : (
                        <span className="muted">—</span>
                      )}
                    </span>
                  </li>
                ))}
              </ul>

              {pageCount > 1 && (
                <nav className="usage-pager" aria-label="Transaction pages">
                  <button
                    type="button"
                    className="usage-pager__btn"
                    onClick={() => setPage(currentPage - 1)}
                    disabled={currentPage === 1}
                  >
                    <Icon name="chevron-left" size={13} aria-hidden />
                    Previous
                  </button>
                  <span className="usage-pager__status" aria-live="polite">
                    Page <span className="mono">{currentPage}</span> of <span className="mono">{pageCount}</span>
                  </span>
                  <button
                    type="button"
                    className="usage-pager__btn"
                    onClick={() => setPage(currentPage + 1)}
                    disabled={currentPage === pageCount}
                  >
                    Next
                    <Icon name="chevron-right" size={13} aria-hidden />
                  </button>
                </nav>
              )}
            </>
          )}
        </div>

        <aside className="usage-statement__side">
          <div>
            <div className="usage-stat__label">By category</div>
            {segments.length === 0 ? (
              <p className="usage-panel__footnote">No categories to break down yet.</p>
            ) : (
              <>
                <div className="usage-statement__donut">
                  <SegmentDonut
                    segments={segments}
                    centerPrimary={formatUsd(segments.reduce((sum, segment) => sum + segment.amount, 0))}
                    centerSecondary="total"
                    size={124}
                    label="Spend by category"
                  />
                </div>
                <DonutLegend segments={segments} />
              </>
            )}
          </div>

          <div className="usage-summary">
            <div className="usage-summary__row">
              <span>Allocated</span>
              <span className="mono">{hasCap ? formatUsd(budgetUsd) : 'Unlimited'}</span>
            </div>
            <div className="usage-summary__row usage-summary__row--rule">
              <span>Spent</span>
              <span className="mono usage-summary__debit">−{formatUsd(spentUsd)}</span>
            </div>
            <div className="usage-summary__row usage-summary__row--total">
              <span>Remaining</span>
              <span className="mono usage-summary__credit">
                {hasCap ? formatUsd(remainingUsd ?? Math.max(0, budgetUsd - spentUsd)) : '—'}
              </span>
            </div>
          </div>

          {modelRollup.entries.length > 0 && (
            <div>
              <div className="usage-stat__label">By model</div>
              <ul className="u-legend u-legend--plain">
                {modelRollup.entries.slice(0, 5).map((entry) => (
                  <li key={entry.key} className="u-legend__row">
                    <span className="u-legend__label mono">{entry.key}</span>
                    <span className="u-legend__value mono">{formatUsd(entry.amount)}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </aside>
      </div>
    </section>
  )
}
