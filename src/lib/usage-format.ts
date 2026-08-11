/**
 * Formatting helpers for AI spend figures and month keys.
 *
 * Spend values span several orders of magnitude — a single call can cost
 * $0.0088 while a workspace total runs to dollars — so precision scales with
 * the amount rather than being fixed.
 */

export function formatUsd(amount: number | null | undefined): string {
  const n = Number(amount)
  if (!Number.isFinite(n)) return '—'
  if (n === 0) return '$0.00'
  const sign = n < 0 ? '-' : ''
  const abs = Math.abs(n)
  if (abs < 0.01) return `${sign}$${abs.toFixed(4)}`
  if (abs < 1) return `${sign}$${abs.toFixed(3)}`
  return `${sign}$${abs.toFixed(2)}`
}

export function formatPct(pct: number | null | undefined): string {
  if (pct == null || !Number.isFinite(Number(pct))) return '—'
  return `${pct}%`
}

export function formatMonthLabel(monthKey: string | null | undefined): string {
  if (!monthKey || monthKey === 'all') return 'All time'
  const [year, month] = monthKey.split('-').map(Number)
  if (!year || !month) return monthKey
  return new Date(Date.UTC(year, month - 1, 1)).toLocaleDateString(undefined, {
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  })
}

export function formatMonthLong(monthKey: string | null | undefined): string {
  if (!monthKey || monthKey === 'all') return 'All time'
  const [year, month] = monthKey.split('-').map(Number)
  if (!year || !month) return monthKey
  return new Date(Date.UTC(year, month - 1, 1)).toLocaleDateString(undefined, {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  })
}

export function formatMonthShort(monthKey: string): string {
  const [year, month] = monthKey.split('-').map(Number)
  if (!year || !month) return monthKey
  return new Date(Date.UTC(year, month - 1, 1)).toLocaleDateString(undefined, {
    month: 'short',
    timeZone: 'UTC',
  })
}

export function formatEventTimestamp(iso: string): string {
  const at = new Date(iso)
  if (Number.isNaN(at.getTime())) return '—'
  return at.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

export function formatEventDate(iso: string): string {
  const at = new Date(iso)
  if (Number.isNaN(at.getTime())) return '—'
  return at.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
}

export function formatDayCount(days: number | null | undefined): string {
  if (days == null || !Number.isFinite(days)) return '—'
  if (days > 365) return 'over a year'
  if (days === 0) return 'today'
  if (days === 1) return '1 day'
  return `${days} days`
}

export function formatCount(value: number, singular: string, plural?: string): string {
  const label = value === 1 ? singular : (plural ?? `${singular}s`)
  return `${value} ${label}`
}
