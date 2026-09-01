import { useMemo } from 'react'
import {
  LineGraphStatistics,
  type LineGraphPeriod,
} from '@/components/ui/line-graph-statistics'
import type { UsageMonthlyBucket } from '@/lib/usage-analytics'
import { formatMonthShort, formatUsd } from '@/lib/usage-format'

function sliceBuckets(monthly: UsageMonthlyBucket[], count: number | null) {
  if (count == null) return monthly
  return monthly.slice(-count)
}

function buildPeriod(
  key: string,
  label: string,
  buckets: UsageMonthlyBucket[],
  growthLabel: string | null,
  summaryLabel?: string,
  summaryValue?: string,
): LineGraphPeriod | null {
  if (buckets.length === 0) return null

  const spendValues = buckets.map((bucket) => bucket.spent_usd)
  const cvValues = buckets.map((bucket) => bucket.cv_count)
  const peakSpend = Math.max(...spendValues, 0)
  const avgSpend = spendValues.reduce((sum, value) => sum + value, 0) / spendValues.length

  return {
    key,
    label,
    dates: buckets.map((bucket) => formatMonthShort(bucket.month)),
    series: [
      {
        key: 'spend',
        label: 'Spend',
        values: spendValues,
        stroke: 'var(--brand-primary)',
        fill: 'color-mix(in srgb, var(--brand-primary) 12%, transparent)',
      },
      {
        key: 'cvs',
        label: 'CVs Screened',
        values: cvValues,
        stroke: 'var(--ink-soft)',
        fill: 'color-mix(in srgb, var(--ink-soft) 10%, transparent)',
      },
    ],
    metrics: [
      { label: 'Peak Spend', value: formatUsd(peakSpend), accentClass: 'line-graph-statistics__metric--brand' },
      { label: 'Average', value: formatUsd(avgSpend), accentClass: 'line-graph-statistics__metric--warn' },
      { label: 'Growth', value: growthLabel ?? '-', accentClass: 'line-graph-statistics__metric--ok' },
    ],
    summaryLabel,
    summaryValue,
  }
}

export function UsageSpendLineGraph({
  monthly,
  growthLabel,
  totalSpendLabel,
  className,
  embedded = false,
}: {
  monthly: UsageMonthlyBucket[]
  growthLabel: string | null
  totalSpendLabel: string
  className?: string
  embedded?: boolean
}) {
  const periods = useMemo(() => {
    const all = buildPeriod(
      'all',
      'All Months',
      sliceBuckets(monthly, null),
      growthLabel,
      'Total Spend',
      totalSpendLabel,
    )
    const six = buildPeriod(
      '6m',
      'Last 6 Months',
      sliceBuckets(monthly, 6),
      growthLabel,
      '6-Month Spend',
      formatUsd(sliceBuckets(monthly, 6).reduce((sum, bucket) => sum + bucket.spent_usd, 0)),
    )
    const three = buildPeriod(
      '3m',
      'Last 3 Months',
      sliceBuckets(monthly, 3),
      growthLabel,
      '3-Month Spend',
      formatUsd(sliceBuckets(monthly, 3).reduce((sum, bucket) => sum + bucket.spent_usd, 0)),
    )

    return [all, six, three].filter(Boolean) as LineGraphPeriod[]
  }, [monthly, growthLabel, totalSpendLabel])

  const defaultKey = periods.length > 1 ? periods[periods.length - 2]?.key ?? periods[0]?.key : periods[0]?.key

  return (
    <LineGraphStatistics
      className={className}
      embedded={embedded}
      title="Spend Velocity"
      subtitle="Monthly AI Spend and CV Volume"
      periods={periods}
      defaultPeriodKey={defaultKey}
    />
  )
}
