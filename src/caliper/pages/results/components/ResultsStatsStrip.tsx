// @ts-nocheck
import React from 'react'
import { KpiStrip } from '@/caliper/ui-layout'

export function ResultsStatsStrip({
  nStrong,
  nPromising,
  nReviewOrFlag,
  meanConfPct,
  filterStatus,
  onToggleStatFilter,
}) {
  return (
    <KpiStrip
      columns={4}
      className="results-page__stats"
      items={[
        {
          key: 'strong',
          label: 'Strong Matches',
          value: String(nStrong),
          sub: '· ≥ 85',
          tone: 'ok',
          clickable: nStrong > 0,
          active: filterStatus === 'strong',
          onClick: () => onToggleStatFilter('strong'),
        },
        {
          key: 'promising',
          label: 'Promising',
          value: String(nPromising),
          sub: '· 65 – 84',
          tone: 'info',
          clickable: nPromising > 0,
          active: filterStatus === 'promising',
          onClick: () => onToggleStatFilter('promising'),
        },
        {
          key: 'review_flagged',
          label: 'Review / Flagged',
          value: String(nReviewOrFlag),
          sub: '· Parse Warnings / Flags',
          tone: 'warn',
          clickable: nReviewOrFlag > 0,
          active: filterStatus === 'review_flagged',
          onClick: () => onToggleStatFilter('review_flagged'),
        },
        {
          key: 'mean_conf',
          label: 'Mean Confidence',
          value: `${meanConfPct}%`,
          sub: '· Across All Criteria',
          tone: 'default',
        },
      ]}
    />
  );
}
