import { describe, expect, it } from 'vitest'
import {
  estimateScreeningEtaSeconds,
  formatScreeningEta,
  screeningProgressPercent,
} from '@/lib/screening-progress'

describe('screeningProgressPercent', () => {
  it('returns 0 when total is zero', () => {
    expect(screeningProgressPercent(2, 0)).toBe(0)
  })

  it('computes rounded percentage', () => {
    expect(screeningProgressPercent(1, 4)).toBe(25)
    expect(screeningProgressPercent(3, 4)).toBe(75)
  })
})

describe('formatScreeningEta', () => {
  it('formats short and long durations', () => {
    expect(formatScreeningEta(30)).toBe('Under a Minute')
    expect(formatScreeningEta(120)).toBe('About 2 Minutes')
  })
})

describe('estimateScreeningEtaSeconds', () => {
  it('returns null until at least one CV completes', () => {
    expect(
      estimateScreeningEtaSeconds(new Date().toISOString(), 0, 10),
    ).toBeNull()
  })

  it('extrapolates remaining time from elapsed work', () => {
    const startedAt = new Date(Date.now() - 60_000).toISOString()
    const eta = estimateScreeningEtaSeconds(startedAt, 2, 10)
    expect(eta).not.toBeNull()
    expect(eta!).toBeGreaterThan(200)
    expect(eta!).toBeLessThan(280)
  })
})
