/**
 * Hand-rolled SVG chart primitives for the Usage page.
 *
 * The app ships no charting library on purpose, so these stay deliberately
 * small: pure presentation, no data fetching, no layout opinions. Colour is
 * never hardcoded — each chart carries a tone class that resolves `--u-tone`
 * from the theme tokens, so every shape works in light and dark.
 */
import { Fragment, useEffect, useId, useRef, useState } from 'react'
import type { CalendarMonth, DayCell } from '@/lib/usage-analytics'
import { UserAvatar } from '@/caliper/components/UserAvatar'

export type UsageTone = 'brand' | 'ok' | 'warn' | 'bad' | 'info' | 'violet' | 'neutral'

// `violet` is deliberately absent: the token resolves to the same hue as
// `brand`, so adjacent slices would be indistinguishable.
const TONE_SEQUENCE: UsageTone[] = ['brand', 'ok', 'warn', 'info', 'bad', 'neutral']

/** Stable tone for the nth slice of a breakdown, so legend and chart agree. */
export function toneForIndex(index: number): UsageTone {
  return TONE_SEQUENCE[index % TONE_SEQUENCE.length]
}

type Point = { x: number; y: number }

function linePath(points: Point[]): string {
  if (points.length === 0) return ''
  return points.map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x.toFixed(2)},${p.y.toFixed(2)}`).join(' ')
}

function areaPath(points: Point[], baselineY: number): string {
  if (points.length === 0) return ''
  const first = points[0]
  const last = points[points.length - 1]
  return `${linePath(points)} L${last.x.toFixed(2)},${baselineY} L${first.x.toFixed(2)},${baselineY} Z`
}

function projectPoints(values: number[], max: number, width: number, height: number, pad: number): Point[] {
  if (values.length === 0) return []
  const span = Math.max(1, values.length - 1)
  const usable = height - pad * 2
  return values.map((value, i) => ({
    x: values.length === 1 ? width / 2 : (i / span) * width,
    y: pad + usable - (max > 0 ? (value / max) * usable : 0),
  }))
}

/* ─── Sparkline ───────────────────────────────────────────────────────── */

export function Sparkline({
  values,
  tone = 'brand',
  width = 56,
  height = 30,
  label,
}: {
  values: number[]
  tone?: UsageTone
  width?: number
  height?: number
  label?: string
}) {
  const max = Math.max(...values, 0)
  const points = projectPoints(values, max, width, height, 3)
  if (points.length < 2) {
    return (
      <svg className={`u-chart u-tone--${tone} u-spark`} width={width} height={height} aria-hidden>
        <line x1={0} y1={height - 3} x2={width} y2={height - 3} className="u-spark__flat" vectorEffect="non-scaling-stroke" />
      </svg>
    )
  }
  return (
    <svg
      className={`u-chart u-tone--${tone} u-spark`}
      width={width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
    >
      <path d={linePath(points)} className="u-spark__line" vectorEffect="non-scaling-stroke" />
    </svg>
  )
}

/* ─── Area trend, with optional dashed projection ─────────────────────── */

export function AreaTrend({
  values,
  projection,
  tone = 'brand',
  height = 140,
  emphasisIndex,
  showLimitRule = false,
  label,
}: {
  values: number[]
  /** Continues the line past the last actual point, drawn dashed. */
  projection?: number[]
  tone?: UsageTone
  height?: number
  emphasisIndex?: number
  /** Vertical rule at the right edge, marking a limit or depletion point. */
  showLimitRule?: boolean
  label?: string
}) {
  const gradientId = useId()
  const width = 600
  const pad = 12
  const combined = [...values, ...(projection ?? [])]
  const max = Math.max(...combined, 0)

  if (values.length === 0 || max <= 0) {
    return (
      <div className="u-chart-empty" style={{ height }}>
        <span>Not Enough Data to Chart Yet</span>
      </div>
    )
  }

  const allPoints = projectPoints(combined, max, width, height, pad)
  const actualPoints = allPoints.slice(0, values.length)
  const projectedPoints = projection?.length
    ? allPoints.slice(values.length - 1)
    : []

  return (
    <svg
      className={`u-chart u-tone--${tone} u-area`}
      viewBox={`0 0 ${width} ${height}`}
      preserveAspectRatio="none"
      height={height}
      width="100%"
      role="img"
      aria-label={label}
    >
      <defs>
        <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" className="u-area__stop-top" />
          <stop offset="1" className="u-area__stop-bottom" />
        </linearGradient>
      </defs>

      {[0.25, 0.5, 0.75].map((ratio) => (
        <line
          key={ratio}
          x1={0}
          x2={width}
          y1={pad + (height - pad * 2) * ratio}
          y2={pad + (height - pad * 2) * ratio}
          className="u-area__grid"
          vectorEffect="non-scaling-stroke"
        />
      ))}

      <path d={areaPath(actualPoints, height)} fill={`url(#${gradientId})`} />
      <path d={linePath(actualPoints)} className="u-area__line" vectorEffect="non-scaling-stroke" />

      {projectedPoints.length > 1 && (
        <path d={linePath(projectedPoints)} className="u-area__projection" vectorEffect="non-scaling-stroke" />
      )}

      {/* A vertical rule rather than a dot: the viewBox is stretched to fill the
          container, which would squash a circle into an ellipse. */}
      {emphasisIndex != null && actualPoints[emphasisIndex] && (
        <line
          x1={actualPoints[emphasisIndex].x}
          x2={actualPoints[emphasisIndex].x}
          y1={actualPoints[emphasisIndex].y}
          y2={height}
          className="u-area__marker"
          vectorEffect="non-scaling-stroke"
        />
      )}

      {showLimitRule && (
        <line x1={width - 1} x2={width - 1} y1={0} y2={height} className="u-area__limit" vectorEffect="non-scaling-stroke" />
      )}
    </svg>
  )
}

/* ─── Radial gauge ────────────────────────────────────────────────────── */

export function RadialGauge({
  fraction,
  primary,
  secondary,
  tone = 'brand',
  size = 150,
  label,
}: {
  /** 0–1. Values outside the range are clamped. */
  fraction: number
  primary: string
  secondary?: string
  tone?: UsageTone
  size?: number
  label?: string
}) {
  const safe = Math.min(1, Math.max(0, Number.isFinite(fraction) ? fraction : 0))
  const stroke = Math.round(size * 0.087)
  const radius = size / 2 - stroke
  const circumference = 2 * Math.PI * radius

  return (
    <div className={`u-gauge u-tone--${tone}`} style={{ width: size, height: size }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} role="img" aria-label={label ?? primary}>
        <circle cx={size / 2} cy={size / 2} r={radius} fill="none" strokeWidth={stroke} className="u-gauge__track" />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={`${(circumference * safe).toFixed(2)} ${circumference.toFixed(2)}`}
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
          className="u-gauge__fill"
        />
      </svg>
      <div className="u-gauge__center">
        <span className="u-gauge__primary">{primary}</span>
        {secondary && <span className="u-gauge__secondary">{secondary}</span>}
      </div>
    </div>
  )
}

/* ─── Semicircle pacing gauge ─────────────────────────────────────────── */

export function SemiGauge({
  fraction,
  caption,
  sub,
  tone = 'ok',
  label,
}: {
  fraction: number
  caption: string
  sub?: string
  tone?: UsageTone
  label?: string
}) {
  const safe = Math.min(1, Math.max(0, Number.isFinite(fraction) ? fraction : 0))
  // Semicircle of radius 50 centred at (60,65): length = π × 50.
  const arcLength = Math.PI * 50

  return (
    <div className={`u-semi u-tone--${tone}`}>
      <svg width={120} height={72} viewBox="0 0 120 72" role="img" aria-label={label ?? caption}>
        <path d="M10,65 A50,50 0 0 1 110,65" fill="none" strokeWidth={11} strokeLinecap="round" className="u-semi__track" />
        <path
          d="M10,65 A50,50 0 0 1 110,65"
          fill="none"
          strokeWidth={11}
          strokeLinecap="round"
          strokeDasharray={`${(arcLength * safe).toFixed(2)} ${arcLength.toFixed(2)}`}
          className="u-semi__fill"
        />
      </svg>
      <div className="u-semi__caption">{caption}</div>
      {sub && <div className="u-semi__sub">{sub}</div>}
    </div>
  )
}

/* ─── Multi-segment donut ─────────────────────────────────────────────── */

export interface DonutSegment {
  key: string
  label: string
  amount: number
  fraction: number
  tone: UsageTone
}

export function SegmentDonut({
  segments,
  centerPrimary,
  centerSecondary,
  size = 120,
  label,
}: {
  segments: DonutSegment[]
  centerPrimary: string
  centerSecondary?: string
  size?: number
  label?: string
}) {
  const stroke = Math.round(size * 0.125)
  const radius = size / 2 - stroke
  const circumference = 2 * Math.PI * radius
  let offset = 0

  return (
    <div className="u-donut" style={{ width: size, height: size }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} role="img" aria-label={label ?? centerPrimary}>
        <circle cx={size / 2} cy={size / 2} r={radius} fill="none" strokeWidth={stroke} className="u-donut__track" />
        {segments.map((segment) => {
          const length = circumference * Math.min(1, Math.max(0, segment.fraction))
          const dashOffset = -offset
          offset += length
          if (length <= 0) return null
          return (
            <circle
              key={segment.key}
              cx={size / 2}
              cy={size / 2}
              r={radius}
              fill="none"
              strokeWidth={stroke}
              strokeDasharray={`${length.toFixed(2)} ${circumference.toFixed(2)}`}
              strokeDashoffset={dashOffset.toFixed(2)}
              transform={`rotate(-90 ${size / 2} ${size / 2})`}
              className={`u-donut__seg u-tone--${segment.tone}`}
            />
          )
        })}
      </svg>
      <div className="u-donut__center">
        <span className="u-donut__primary">{centerPrimary}</span>
        {centerSecondary && <span className="u-donut__secondary">{centerSecondary}</span>}
      </div>
    </div>
  )
}

export function DonutLegend({
  segments,
  formatAmount,
}: {
  segments: DonutSegment[]
  formatAmount?: (amount: number) => string
}) {
  return (
    <ul className="u-legend">
      {segments.map((segment) => (
        <li key={segment.key} className="u-legend__row">
          <span className={`u-legend__swatch u-tone--${segment.tone}`} aria-hidden />
          <span className="u-legend__label">{segment.label}</span>
          <span className="u-legend__value mono">
            {formatAmount ? formatAmount(segment.amount) : `${Math.round(segment.fraction * 100)}%`}
          </span>
        </li>
      ))}
    </ul>
  )
}

/* ─── Small health ring ───────────────────────────────────────────────── */

function ringInitials(name: string, email?: string | null): string {
  return (name || email || '?')
    .split(/[\s@.]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join('') || '?'
}

export function HealthRing({
  fraction,
  caption,
  centerText,
  tone = 'brand',
  size = 56,
  avatarUrl,
  email,
}: {
  fraction: number
  caption: string
  centerText: string
  tone?: UsageTone
  size?: number
  avatarUrl?: string | null
  email?: string | null
}) {
  const [avatarFailed, setAvatarFailed] = useState(false)
  useEffect(() => {
    setAvatarFailed(false)
  }, [avatarUrl])

  const safe = Math.min(1, Math.max(0, Number.isFinite(fraction) ? fraction : 0))
  const stroke = Math.max(4, Math.round(size * 0.1))
  const radius = size / 2 - stroke
  const circumference = 2 * Math.PI * radius
  const avatarSize = Math.max(18, Math.round(size - stroke * 2 - 4))
  const badgeSize = Math.max(14, Math.round(size * 0.28))
  const showPhoto = Boolean(avatarUrl) && !avatarFailed
  const initials = ringInitials(caption, email)

  return (
    <div className="u-ring-item" style={{ width: size }}>
      <div className={`u-ring u-tone--${tone}`} style={{ width: size, height: size }}>
        <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} role="img" aria-label={`${caption}: ${centerText}`}>
          <circle cx={size / 2} cy={size / 2} r={radius} fill="none" strokeWidth={stroke} className="u-ring__track" />
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            strokeWidth={stroke}
            strokeLinecap="round"
            strokeDasharray={`${(circumference * safe).toFixed(2)} ${circumference.toFixed(2)}`}
            transform={`rotate(-90 ${size / 2} ${size / 2})`}
            className="u-ring__fill"
          />
        </svg>
        <span className="u-ring__avatar" style={{ width: avatarSize, height: avatarSize, fontSize: Math.max(10, Math.round(avatarSize * 0.34)) }}>
          {showPhoto ? (
            <img
              src={avatarUrl!}
              alt=""
              referrerPolicy="no-referrer"
              onError={() => setAvatarFailed(true)}
            />
          ) : (
            <span className="u-ring__initials" aria-hidden>{initials}</span>
          )}
        </span>
        <span
          className="u-ring__badge"
          style={{ width: badgeSize, height: badgeSize, fontSize: Math.max(8, Math.round(badgeSize * 0.45)) }}
        >
          {centerText}
        </span>
      </div>
      <span className="u-ring__caption">{caption}</span>
    </div>
  )
}

/* ─── Calendar heatmap ────────────────────────────────────────────────── */

const WEEKDAY_INITIALS = ['S', 'M', 'T', 'W', 'T', 'F', 'S']

function intensityStep(value: number, max: number): number {
  if (value <= 0 || max <= 0) return 0
  const ratio = value / max
  if (ratio > 0.66) return 3
  if (ratio > 0.33) return 2
  return 1
}

function formatDayLabel(isoDate: string): string {
  const [y, m, d] = isoDate.split('-').map(Number)
  if (!y || !m || !d) return isoDate
  const date = new Date(Date.UTC(y, m - 1, d))
  return date.toLocaleDateString(undefined, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  })
}

function dayDetailCopy(cell: DayCell, formatAmount: (amount: number) => string): string {
  if (cell.eventCount <= 0) return 'No Activity'
  return `${cell.eventCount} Call${cell.eventCount === 1 ? '' : 's'} · ${formatAmount(cell.spentUsd)}`
}

function DayDetailBody({
  cell,
  formatAmount,
}: {
  cell: DayCell
  formatAmount: (amount: number) => string
}) {
  return (
    <>
      <span className="u-cal__detail-date">{formatDayLabel(cell.date)}</span>
      <span className="u-cal__detail-meta">{dayDetailCopy(cell, formatAmount)}</span>
    </>
  )
}

export function CalendarHeatmap({
  month,
  formatAmount,
}: {
  month: CalendarMonth
  formatAmount: (amount: number) => string
}) {
  const rootRef = useRef<HTMLDivElement>(null)
  const [hoveredDate, setHoveredDate] = useState<string | null>(null)
  const [selectedDate, setSelectedDate] = useState<string | null>(null)
  const [tipPos, setTipPos] = useState<{ left: number; top: number } | null>(null)

  const cellsByDate = new Map(
    month.cells.filter((cell): cell is DayCell => cell != null).map((cell) => [cell.date, cell]),
  )
  const tipCell = hoveredDate ? cellsByDate.get(hoveredDate) ?? null : null
  const selectedCell = selectedDate ? cellsByDate.get(selectedDate) ?? null : null

  useEffect(() => {
    setSelectedDate(null)
    setHoveredDate(null)
    setTipPos(null)
  }, [month.monthKey])

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      setSelectedDate(null)
      setHoveredDate(null)
      setTipPos(null)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [])

  const placeTip = (button: HTMLButtonElement) => {
    const root = rootRef.current
    if (!root) return
    const rootRect = root.getBoundingClientRect()
    const dayRect = button.getBoundingClientRect()
    setTipPos({
      left: dayRect.left - rootRect.left + dayRect.width / 2,
      top: dayRect.top - rootRect.top - 8,
    })
  }

  const showTipFor = (date: string, button: HTMLButtonElement) => {
    setHoveredDate(date)
    placeTip(button)
  }

  const hideTip = () => {
    setHoveredDate(null)
    setTipPos(null)
  }

  return (
    <div className="u-cal" ref={rootRef} onMouseLeave={hideTip}>
      <div className="u-cal__weekdays" aria-hidden>
        {WEEKDAY_INITIALS.map((initial, i) => (
          <span key={`${initial}-${i}`}>{initial}</span>
        ))}
      </div>
      <div className="u-cal__grid" role="grid" aria-label="Daily Spend for the Month">
        {month.cells.map((cell, index) => {
          if (!cell) return <span key={`pad-${index}`} className="u-cal__pad" aria-hidden />
          const step = intensityStep(cell.spentUsd, month.maxSpentUsd)
          const detail = dayDetailCopy(cell, formatAmount)
          const isSelected = selectedDate === cell.date
          const isHovered = hoveredDate === cell.date
          return (
            <button
              key={cell.date}
              type="button"
              role="gridcell"
              aria-label={`${formatDayLabel(cell.date)} · ${detail}`}
              aria-pressed={isSelected}
              className={[
                'u-cal__day',
                `u-cal__day--${step}`,
                cell.eventCount > 0 ? 'u-cal__day--active' : '',
                isSelected ? 'is-selected' : '',
                isHovered ? 'is-hovered' : '',
              ]
                .filter(Boolean)
                .join(' ')}
              onMouseEnter={(e) => showTipFor(cell.date, e.currentTarget)}
              onFocus={(e) => showTipFor(cell.date, e.currentTarget)}
              onBlur={hideTip}
              onClick={() => {
                setSelectedDate((current) => (current === cell.date ? null : cell.date))
              }}
            >
              <span className="u-cal__day-num">{cell.dayOfMonth}</span>
            </button>
          )
        })}
      </div>

      {tipCell && tipPos ? (
        <div
          className="u-cal__tip"
          style={{ left: tipPos.left, top: tipPos.top }}
          role="tooltip"
        >
          <DayDetailBody cell={tipCell} formatAmount={formatAmount} />
        </div>
      ) : null}

      <div className="u-cal__legend">
        <span className="u-cal__legend-label">Spend</span>
        <span className="u-cal__legend-scale" aria-hidden>
          <span>Less</span>
          {[0, 1, 2, 3].map((step) => (
            <span key={step} className={`u-cal__swatch u-cal__day--${step}`} />
          ))}
          <span>More</span>
        </span>
      </div>

      <div
        className={`u-cal__detail${selectedCell ? ' is-open' : ''}`}
        aria-live="polite"
        aria-hidden={!selectedCell}
      >
        {selectedCell ? (
          <DayDetailBody cell={selectedCell} formatAmount={formatAmount} />
        ) : null}
      </div>
    </div>
  )
}

/* ─── Member × month heat matrix ──────────────────────────────────────── */

export interface HeatMatrixRow {
  id: string
  label: string
  email?: string | null
  avatarUrl?: string | null
  values: Record<string, number>
  total: number
}

type HeatCellFocus = {
  rowId: string
  month: string
  label: string
  value: number
}

function heatCellKey(rowId: string, month: string): string {
  return `${rowId}::${month}`
}

function heatSpendCopy(value: number, formatAmount: (amount: number) => string): string {
  return value > 0 ? formatAmount(value) : 'No Spend'
}

function HeatCellDetailBody({
  cell,
  monthLabel,
  formatAmount,
}: {
  cell: HeatCellFocus
  monthLabel: (month: string) => string
  formatAmount: (amount: number) => string
}) {
  return (
    <>
      <span className="u-heat__detail-title">
        {cell.label}
        <span className="u-heat__detail-sep"> · </span>
        {monthLabel(cell.month)}
      </span>
      <span className="u-heat__detail-meta">{heatSpendCopy(cell.value, formatAmount)}</span>
    </>
  )
}

export function HeatMatrix({
  months,
  rows,
  monthLabel,
  formatAmount,
  activeMonth,
  onSelectMonth,
}: {
  months: string[]
  rows: HeatMatrixRow[]
  monthLabel: (month: string) => string
  formatAmount: (amount: number) => string
  activeMonth?: string | null
  onSelectMonth?: (month: string) => void
}) {
  const wrapRef = useRef<HTMLDivElement>(null)
  const [hoveredKey, setHoveredKey] = useState<string | null>(null)
  const [selectedKey, setSelectedKey] = useState<string | null>(null)
  const [tipPos, setTipPos] = useState<{ left: number; top: number } | null>(null)

  const max = rows.reduce(
    (rowMax, row) => months.reduce((cellMax, month) => Math.max(cellMax, row.values[month] ?? 0), rowMax),
    0,
  )

  const focusFromKey = (key: string | null): HeatCellFocus | null => {
    if (!key) return null
    const sep = key.indexOf('::')
    if (sep < 0) return null
    const rowId = key.slice(0, sep)
    const month = key.slice(sep + 2)
    const row = rows.find((r) => r.id === rowId)
    if (!row || !months.includes(month)) return null
    return {
      rowId,
      month,
      label: row.label,
      value: row.values[month] ?? 0,
    }
  }

  const tipCell = focusFromKey(hoveredKey)
  const selectedCell = focusFromKey(selectedKey)
  const monthsKey = months.join('|')
  const rowsKey = rows.map((r) => r.id).join('|')

  useEffect(() => {
    setSelectedKey(null)
    setHoveredKey(null)
    setTipPos(null)
  }, [monthsKey, rowsKey])

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      setSelectedKey(null)
      setHoveredKey(null)
      setTipPos(null)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [])

  const placeTip = (button: HTMLButtonElement) => {
    const root = wrapRef.current
    if (!root) return
    const rootRect = root.getBoundingClientRect()
    const cellRect = button.getBoundingClientRect()
    setTipPos({
      left: cellRect.left - rootRect.left + cellRect.width / 2,
      top: cellRect.top - rootRect.top - 8,
    })
  }

  const showTipFor = (key: string, button: HTMLButtonElement) => {
    setHoveredKey(key)
    placeTip(button)
  }

  const hideTip = () => {
    setHoveredKey(null)
    setTipPos(null)
  }

  return (
    <div className="u-heat-wrap" ref={wrapRef} onMouseLeave={hideTip}>
      <div
        className="u-heat"
        style={{ gridTemplateColumns: `minmax(148px, 1.5fr) repeat(${months.length}, minmax(28px, 1fr))` }}
        role="grid"
        aria-label="Team Spend by Member and Month"
      >
        <span className="u-heat__corner" aria-hidden />
        {months.map((month) => (
          <button
            key={month}
            type="button"
            className={`u-heat__head${activeMonth === month ? ' is-active' : ''}`}
            onClick={() => onSelectMonth?.(month)}
            disabled={!onSelectMonth}
          >
            {monthLabel(month)}
          </button>
        ))}

        {rows.map((row) => (
          <Fragment key={row.id}>
            <span className="u-heat__label" title={row.label}>
              <UserAvatar
                name={row.label}
                email={row.email}
                avatarUrl={row.avatarUrl}
                size={22}
                className="u-heat__avatar"
              />
              <span className="u-heat__label-text">{row.label}</span>
            </span>
            {months.map((month) => {
              const value = row.values[month] ?? 0
              const step = intensityStep(value, max)
              const key = heatCellKey(row.id, month)
              const spend = heatSpendCopy(value, formatAmount)
              const isSelected = selectedKey === key
              const isHovered = hoveredKey === key
              return (
                <button
                  key={key}
                  type="button"
                  role="gridcell"
                  aria-label={`${row.label} · ${monthLabel(month)} · ${spend}`}
                  aria-pressed={isSelected}
                  className={[
                    'u-heat__cell',
                    `u-heat__cell--${step}`,
                    isSelected ? 'is-selected' : '',
                    isHovered ? 'is-hovered' : '',
                  ]
                    .filter(Boolean)
                    .join(' ')}
                  onMouseEnter={(e) => showTipFor(key, e.currentTarget)}
                  onFocus={(e) => showTipFor(key, e.currentTarget)}
                  onBlur={hideTip}
                  onClick={() => {
                    setSelectedKey((current) => (current === key ? null : key))
                  }}
                />
              )
            })}
          </Fragment>
        ))}
      </div>

      {tipCell && tipPos ? (
        <div
          className="u-heat__tip"
          style={{ left: tipPos.left, top: tipPos.top }}
          role="tooltip"
        >
          <HeatCellDetailBody
            cell={tipCell}
            monthLabel={monthLabel}
            formatAmount={formatAmount}
          />
        </div>
      ) : null}

      <div
        className={`u-heat__detail${selectedCell ? ' is-open' : ''}`}
        aria-live="polite"
        aria-hidden={!selectedCell}
      >
        {selectedCell ? (
          <HeatCellDetailBody
            cell={selectedCell}
            monthLabel={monthLabel}
            formatAmount={formatAmount}
          />
        ) : null}
      </div>
    </div>
  )
}
