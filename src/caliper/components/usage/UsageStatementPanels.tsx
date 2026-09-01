/**
 * Billing-statement view of the same data: running credit balance, an
 * invoice-style summary, spend by category, and every AI call rendered as a
 * transaction line item.
 */
import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Btn, Icon } from '@/caliper/ui'
import { featureMeta } from '@/lib/usage-display'
import {
  formatCount,
  formatEventTimestamp,
  formatMonthLong,
  formatUsd,
} from '@/lib/usage-format'
import {
  groupUsageEventsByFeature,
  type BalancePoint,
  type Rollup,
  type UsageEventRecord,
} from '@/lib/usage-analytics'
import {
  AreaTrend,
  DonutLegend,
  SegmentDonut,
  type DonutSegment,
  type UsageTone,
} from '@/caliper/components/usage/UsageCharts'

const GROUPS_PER_PAGE = 6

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

  const groups = useMemo(() => groupUsageEventsByFeature(events), [events])
  const [page, setPage] = useState(1)
  const [openFeatures, setOpenFeatures] = useState<Record<string, boolean>>({})

  useEffect(() => {
    setPage(1)
  }, [selectedMonth])

  useEffect(() => {
    if (groups.length === 0) {
      setOpenFeatures({})
      return
    }
    setOpenFeatures({ [groups[0].feature]: true })
  }, [groups])

  const pageCount = Math.max(1, Math.ceil(groups.length / GROUPS_PER_PAGE))
  const currentPage = Math.min(page, pageCount)
  const firstIndex = (currentPage - 1) * GROUPS_PER_PAGE
  const pageGroups = groups.slice(firstIndex, firstIndex + GROUPS_PER_PAGE)

  return (
    <section className="usage-statement" aria-labelledby="usage-statement-heading">
      <header className="usage-statement__head">
        <div>
          <div className="usage-statement__eyebrow">Usage Statement</div>
          <h2 id="usage-statement-heading" className="usage-statement__period">
            {selectedMonth === 'all' ? 'All Time' : formatMonthLong(selectedMonth)}
          </h2>
        </div>
        <Link to="/settings">
          <Btn size="sm" variant="ghost" icon="sliders">Manage Credits</Btn>
        </Link>
      </header>

      <div className="usage-statement__body">
        <div className="usage-statement__main">
          <div className="usage-statement__balance">
            <div className="usage-stat__label">{hasCap ? 'Running Balance' : 'Total Billed'}</div>
            <div className="usage-statement__figure">
              {headline}
              <span className="usage-statement__figure-note">{hasCap ? 'Remaining' : 'To Date'}</span>
            </div>
          </div>

          {balanceSeries.length > 1 ? (
            <AreaTrend
              values={balanceSeries}
              tone={hasCap ? 'brand' : 'violet'}
              height={124}
              label={hasCap ? 'Credit Balance Over Time' : 'Cumulative Spend Over Time'}
            />
          ) : (
            <p className="usage-panel__footnote">
              Not Enough Events in This Period to Plot a Balance Line.
            </p>
          )}

          <div className="usage-statement__ledger-head">
            <span className="usage-stat__label">Transactions</span>
            <span className="usage-panel__meta mono muted">
              {loading
                ? 'Loading…'
                : formatCount(events.length, 'call')}
            </span>
          </div>

          {events.length === 0 ? (
            <div className="usage-empty usage-empty--compact">
              <div className="usage-empty__icon" aria-hidden><Icon name="sparkle" size={22} /></div>
              <p className="usage-empty__title">No AI Calls in {periodLabel.toLowerCase()}</p>
              <p className="usage-empty__sub muted">Run a Screening from Jobs to Start Tracking Spend Per CV.</p>
              <Link to="/jobs">
                <Btn variant="primary" size="sm" icon="briefcase">Open Jobs</Btn>
              </Link>
            </div>
          ) : (
            <>
              <ul className="usage-ticker usage-ticker--ledger">
                {pageGroups.map((group) => {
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
                          <span className="usage-ticker__group-title">
                            {featureMeta(group.feature).label}
                          </span>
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
                            <li key={event.id} className="usage-ticker__child usage-ticker__child--ledger">
                              <span className="usage-ticker__child-model mono">{event.model}</span>
                              <span className="usage-ticker__child-time mono muted">
                                {formatEventTimestamp(event.created_at)}
                              </span>
                              <span className="usage-ticker__cost mono">{formatUsd(event.cost_usd)}</span>
                              <span className="usage-ticker__child-link">
                                {event.run_id ? (
                                  <Link to={`/runs/${event.run_id}`} className="mono">Run</Link>
                                ) : (
                                  <span className="muted">-</span>
                                )}
                              </span>
                            </li>
                          ))}
                        </ul>
                      )}
                    </li>
                  )
                })}
              </ul>

              {pageCount > 1 && (
                <nav className="usage-pager" aria-label="Transaction Pages">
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
            <div className="usage-stat__label">By Category</div>
            {segments.length === 0 ? (
              <p className="usage-panel__footnote">No Categories to Break Down Yet.</p>
            ) : (
              <>
                <div className="usage-statement__donut">
                  <SegmentDonut
                    segments={segments}
                    centerPrimary={formatUsd(segments.reduce((sum, segment) => sum + segment.amount, 0))}
                    centerSecondary="Total"
                    size={124}
                    label="Spend by Category"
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
                {hasCap ? formatUsd(remainingUsd ?? Math.max(0, budgetUsd - spentUsd)) : '-'}
              </span>
            </div>
          </div>

          {modelRollup.entries.length > 0 && (
            <div>
              <div className="usage-stat__label">By Model</div>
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
