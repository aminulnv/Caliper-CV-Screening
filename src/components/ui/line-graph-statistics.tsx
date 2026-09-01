import { useEffect, useId, useMemo, useState } from 'react'
import { cn } from '@/lib/utils'

export type LineGraphMetric = {
  label: string
  value: string | number
  accentClass?: string
}

export type LineGraphSeries = {
  key: string
  label: string
  values: number[]
  stroke: string
  fill: string
}

export type LineGraphPeriod = {
  key: string
  label: string
  dates: string[]
  series: LineGraphSeries[]
  metrics: LineGraphMetric[]
  summaryLabel?: string
  summaryValue?: string
}

export type LineGraphStatisticsProps = {
  title: string
  subtitle?: string
  periods: LineGraphPeriod[]
  defaultPeriodKey?: string
  className?: string
  /** Flatten chrome when nested inside a shared dashboard band. */
  embedded?: boolean
}

type ChartPoint = { x: number; y: number }

function formatLegendValue(value: number) {
  if (!Number.isFinite(value)) return '0'
  if (Number.isInteger(value)) return String(value)
  return value.toFixed(2)
}

/** Full-width dashboard chart — short height, edge-to-edge plot. */
const CHART_WIDTH = 800
const CHART_HEIGHT = 148
const PAD_X = 12
const PAD_TOP = 10
const PAD_BOTTOM = 26

function pointX(index: number, count: number) {
  const chartWidth = CHART_WIDTH - PAD_X * 2
  if (count <= 1) return PAD_X + chartWidth / 2
  return PAD_X + (index / (count - 1)) * chartWidth
}

function pointY(value: number, maxValue: number) {
  const chartHeight = CHART_HEIGHT - PAD_TOP - PAD_BOTTOM
  return PAD_TOP + (1 - value / maxValue) * chartHeight
}

function generateSmoothPath(
  values: number[],
  maxValue: number,
  isArea = false,
): string {
  const chartHeightBottom = CHART_HEIGHT - PAD_BOTTOM

  if (values.length === 0 || maxValue <= 0) return ''

  const points: ChartPoint[] = values.map((value, index) => ({
    x: pointX(index, values.length),
    y: pointY(value, maxValue),
  }))

  if (points.length < 2) {
    const point = points[0]
    if (!point) return ''
    if (isArea) {
      return `M ${point.x},${point.y} L ${point.x},${chartHeightBottom} L ${PAD_X},${chartHeightBottom} Z`
    }
    return `M ${point.x},${point.y}`
  }

  let path = `M ${points[0].x},${points[0].y}`

  for (let i = 1; i < points.length; i++) {
    const prev = points[i - 1]
    const curr = points[i]
    const next = points[i + 1]
    const cp1x = prev.x + (curr.x - prev.x) * 0.5
    const cp1y = prev.y
    const cp2x = curr.x - (next ? (next.x - curr.x) * 0.3 : 0)
    const cp2y = curr.y
    path += ` C ${cp1x},${cp1y} ${cp2x},${cp2y} ${curr.x},${curr.y}`
  }

  if (isArea) {
    path += ` L ${points[points.length - 1].x},${chartHeightBottom} L ${PAD_X},${chartHeightBottom} Z`
  }

  return path
}

export function LineGraphStatistics({
  title,
  subtitle,
  periods,
  defaultPeriodKey,
  className,
  embedded = false,
}: LineGraphStatisticsProps) {
  const gridPatternId = useId().replace(/:/g, '')
  const [selectedKey, setSelectedKey] = useState(
    defaultPeriodKey ?? periods[0]?.key ?? '',
  )
  const [hoveredPoint, setHoveredPoint] = useState<number | null>(null)
  const [animationPhase, setAnimationPhase] = useState(0)
  const [chartVisible, setChartVisible] = useState(false)

  const currentPeriod = periods.find((period) => period.key === selectedKey) ?? periods[0]

  const maxValue = useMemo(() => {
    if (!currentPeriod) return 1
    const values = currentPeriod.series.flatMap((series) => series.values)
    return Math.max(...values, 1) * 1.1
  }, [currentPeriod])

  useEffect(() => {
    if (!periods.some((period) => period.key === selectedKey) && periods[0]) {
      setSelectedKey(periods[0].key)
    }
  }, [periods, selectedKey])

  useEffect(() => {
    setChartVisible(false)
    setAnimationPhase(0)
    setHoveredPoint(null)

    const timers = [
      window.setTimeout(() => setAnimationPhase(1), 100),
      window.setTimeout(() => setAnimationPhase(2), 400),
      window.setTimeout(() => setAnimationPhase(3), 800),
      window.setTimeout(() => setChartVisible(true), 1200),
    ]

    return () => timers.forEach(window.clearTimeout)
  }, [selectedKey])

  if (!currentPeriod || currentPeriod.series.length === 0) {
    return (
      <div className={cn('line-graph-statistics line-graph-statistics--empty', className)}>
        <p className="muted">Not Enough Data to Chart Yet.</p>
      </div>
    )
  }

  const primarySeries = currentPeriod.series[0]
  const secondarySeries = currentPeriod.series[1]

  return (
    <div className={cn('line-graph-statistics', embedded && 'line-graph-statistics--embedded', className)}>
      <div className="line-graph-statistics__header">
        <div className="line-graph-statistics__titles">
          <h2
            className={cn(
              'line-graph-statistics__title transition-all duration-1000',
              animationPhase >= 1 ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-1',
            )}
          >
            {title}
          </h2>
          {subtitle ? (
            <p
              className={cn(
                'line-graph-statistics__subtitle transition-all duration-1000 delay-100',
                animationPhase >= 1 ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-1',
              )}
            >
              {subtitle}
            </p>
          ) : null}
        </div>

        {periods.length > 1 ? (
          <div className="line-graph-statistics__periods" role="group" aria-label="Chart Period">
            {periods.map((period, index) => (
              <button
                key={period.key}
                type="button"
                className={cn(
                  'line-graph-statistics__period',
                  selectedKey === period.key && 'line-graph-statistics__period--active',
                  animationPhase >= 2 ? 'opacity-100 translate-x-0' : 'opacity-0 translate-x-2',
                )}
                style={{ transitionDelay: `${500 + index * 120}ms` }}
                aria-pressed={selectedKey === period.key}
                onClick={() => setSelectedKey(period.key)}
              >
                <span className="line-graph-statistics__period-label">{period.label}</span>
              </button>
            ))}
          </div>
        ) : null}
      </div>

      <div className={cn('line-graph-statistics__chart', !embedded && 'card')}>
        <div className="line-graph-statistics__legend">
          {currentPeriod.series.map((series, index) => (
            <div
              key={series.key}
              className={cn(
                'line-graph-statistics__legend-item transition-all duration-700',
                animationPhase >= 2 ? 'opacity-100 translate-x-0' : 'opacity-0 -translate-x-1',
              )}
              style={{ transitionDelay: `${300 + index * 100}ms` }}
            >
              <span
                className="line-graph-statistics__legend-dot"
                style={{ borderColor: series.stroke, backgroundColor: series.fill }}
              />
              <span className="line-graph-statistics__legend-label">{series.label}</span>
              <span className="line-graph-statistics__legend-value mono">
                {formatLegendValue(series.values[series.values.length - 1] ?? 0)}
              </span>
            </div>
          ))}
        </div>

        <div className="line-graph-statistics__plot">
          <svg
            className="line-graph-statistics__svg"
            viewBox={`0 0 ${CHART_WIDTH} ${CHART_HEIGHT}`}
            role="img"
            aria-label={title}
          >
            <defs>
              <pattern id={gridPatternId} width="40" height="20" patternUnits="userSpaceOnUse">
                <path d="M 40 0 L 0 0 0 20" fill="none" stroke="var(--line)" strokeWidth="1" opacity="0.35" />
              </pattern>
            </defs>
            <rect width={CHART_WIDTH} height={CHART_HEIGHT - PAD_BOTTOM + 8} fill={`url(#${gridPatternId})`} />

            {[secondarySeries, primarySeries].filter(Boolean).map((series) => (
              <path
                key={`${series.key}-area`}
                d={generateSmoothPath(series.values, maxValue, true)}
                fill={series.fill}
                className={cn('transition-opacity duration-[2000ms]', chartVisible ? 'opacity-100' : 'opacity-0')}
              />
            ))}

            {[secondarySeries, primarySeries].filter(Boolean).map((series, index) => (
              <path
                key={`${series.key}-line`}
                d={generateSmoothPath(series.values, maxValue)}
                fill="none"
                stroke={series.stroke}
                strokeWidth="2"
                strokeLinecap="round"
                className={cn('transition-opacity duration-[2000ms]', chartVisible ? 'opacity-100' : 'opacity-0')}
                style={{ transitionDelay: `${400 + index * 200}ms` }}
              />
            ))}

            {currentPeriod.dates.map((date, index) => {
              const x = pointX(index, currentPeriod.dates.length)

              return (
                <g key={`${date}-${index}`}>
                  {currentPeriod.series.map((series) => {
                    const value = series.values[index] ?? 0
                    const y = pointY(value, maxValue)
                    return (
                      <circle
                        key={series.key}
                        cx={x}
                        cy={y}
                        r={hoveredPoint === index ? 4.5 : 2.5}
                        fill={series.stroke}
                        className={cn(
                          'transition-opacity duration-500 cursor-pointer',
                          chartVisible ? 'opacity-100' : 'opacity-0',
                        )}
                        style={{ transitionDelay: `${800 + index * 60}ms` }}
                        onMouseEnter={() => setHoveredPoint(index)}
                        onMouseLeave={() => setHoveredPoint(null)}
                      />
                    )
                  })}
                  <text
                    x={x}
                    y={CHART_HEIGHT - 8}
                    textAnchor="middle"
                    fill="var(--muted)"
                    className="line-graph-statistics__tick"
                  >
                    {date}
                  </text>
                </g>
              )
            })}

            {hoveredPoint !== null && primarySeries ? (
              <g>
                <rect
                  x={pointX(hoveredPoint, currentPeriod.dates.length) - 56}
                  y={4}
                  width="112"
                  height={22 + currentPeriod.series.length * 15}
                  fill="var(--surface)"
                  stroke="var(--line)"
                  strokeWidth="1"
                  rx="6"
                />
                <text
                  x={pointX(hoveredPoint, currentPeriod.dates.length)}
                  y={20}
                  textAnchor="middle"
                  fill="var(--ink)"
                  fontSize="11"
                  fontWeight="600"
                >
                  {currentPeriod.dates[hoveredPoint]}
                </text>
                {currentPeriod.series.map((series, seriesIndex) => (
                  <text
                    key={series.key}
                    x={pointX(hoveredPoint, currentPeriod.dates.length)}
                    y={36 + seriesIndex * 14}
                    textAnchor="middle"
                    fill={series.stroke}
                    fontSize="10"
                    fontWeight="500"
                  >
                    {series.label}: {formatLegendValue(series.values[hoveredPoint] ?? 0)}
                  </text>
                ))}
              </g>
            ) : null}
          </svg>
        </div>

        <div className="line-graph-statistics__footer">
          <div className="line-graph-statistics__metrics">
            {currentPeriod.metrics.map((metric, index) => (
              <div
                key={metric.label}
                className={cn(
                  'line-graph-statistics__metric',
                  metric.accentClass,
                  animationPhase >= 3 ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-2',
                )}
                style={{ transitionDelay: `${1800 + index * 180}ms` }}
              >
                <div className="line-graph-statistics__metric-value">{metric.value}</div>
                <div className="line-graph-statistics__metric-label">{metric.label}</div>
              </div>
            ))}
          </div>

          {currentPeriod.summaryLabel && currentPeriod.summaryValue ? (
            <div
              className={cn(
                'line-graph-statistics__summary transition-all duration-800',
                animationPhase >= 3 ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-2',
              )}
              style={{ transitionDelay: '2400ms' }}
            >
              <div className="line-graph-statistics__summary-row">
                <span className="line-graph-statistics__summary-label">{currentPeriod.summaryLabel}</span>
                <span className="line-graph-statistics__summary-value">{currentPeriod.summaryValue}</span>
              </div>
              <div className="line-graph-statistics__summary-bar">
                <div
                  className={cn(
                    'line-graph-statistics__summary-fill transition-all duration-[2000ms]',
                    chartVisible ? 'w-full' : 'w-0',
                  )}
                  style={{ transitionDelay: '2800ms' }}
                />
              </div>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  )
}

export default LineGraphStatistics
