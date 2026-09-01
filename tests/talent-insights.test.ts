import { describe, expect, it } from 'vitest'
import { formatAuditEntry } from '../backend/src/services/audit-format.ts'
import {
  CV_SEARCH_COLLAPSE_MS,
  findCollapsibleSearch,
  shapeTalentInsights,
} from '../backend/src/services/talent-insights.ts'
import {
  formatAvgResults,
  formatZeroResultRate,
  talentInsightsState,
  talentSearchHref,
} from '@/lib/talent-insights-display'
import type { TalentInsights } from '@/services/api'

function auditRow(action: string, payload: Record<string, unknown>) {
  return {
    id: 'evt-1',
    action,
    payload,
    userId: 'google|abc',
    userName: 'Ada',
    createdAt: new Date('2026-08-24T12:00:00.000Z'),
  }
}

const emptyTalent = (): TalentInsights => ({
  searches_30d: 0,
  avg_results: null,
  zero_result_rate: null,
  recent_queries: [],
  internet_discoveries_30d: 0,
  internet_profiles_30d: 0,
  pipeline: { watching: 0, interested: 0, reach_out: 0 },
  cv_search_enabled: true,
})

describe('findCollapsibleSearch', () => {
  const now = new Date('2026-08-24T12:00:00.000Z')

  it('reuses the same query inside the 60s window', () => {
    const match = findCollapsibleSearch(
      [{ id: 'a', query: 'kubernetes', at: new Date(now.getTime() - 15_000) }],
      'kubernetes',
      now,
    )
    expect(match?.id).toBe('a')
  })

  it('starts a new search after the collapse window', () => {
    const match = findCollapsibleSearch(
      [{ id: 'a', query: 'kubernetes', at: new Date(now.getTime() - CV_SEARCH_COLLAPSE_MS - 1) }],
      'kubernetes',
      now,
    )
    expect(match).toBeUndefined()
  })

  it('does not collapse a different query in the same window', () => {
    const match = findCollapsibleSearch(
      [{ id: 'a', query: 'kubernetes', at: new Date(now.getTime() - 5_000) }],
      'python ml',
      now,
    )
    expect(match).toBeUndefined()
  })
})

describe('shapeTalentInsights', () => {
  it('maps profile API talent payload and nulls averages when there are no searches', () => {
    const shaped = shapeTalentInsights({
      searches30d: 0,
      avgResults: 8,
      zeroResultRate: 0.4,
      recentQueries: [],
      internetDiscoveries30d: 2,
      internetProfiles30d: 11,
      watching: 3,
      interested: 1,
      reachOut: 0,
      cvSearchEnabled: true,
    })

    expect(shaped.searches_30d).toBe(0)
    expect(shaped.avg_results).toBeNull()
    expect(shaped.zero_result_rate).toBeNull()
    expect(shaped.internet_profiles_30d).toBe(11)
    expect(shaped.pipeline).toEqual({ watching: 3, interested: 1, reach_out: 0 })
  })

  it('rounds averages and keeps recent queries', () => {
    const shaped = shapeTalentInsights({
      searches30d: 4,
      avgResults: 6.66,
      zeroResultRate: 0.2514,
      recentQueries: [
        { query: '  fintech + Kubernetes  ', result_count: 12, created_at: '2026-08-20T10:00:00.000Z' },
        { query: '', result_count: 0, created_at: '2026-08-20T09:00:00.000Z' },
      ],
      cvSearchEnabled: true,
    })

    expect(shaped.avg_results).toBe(6.7)
    expect(shaped.zero_result_rate).toBe(0.251)
    expect(shaped.recent_queries).toEqual([
      { query: 'fintech + Kubernetes', result_count: 12, at: '2026-08-20T10:00:00.000Z' },
    ])
  })
})

describe('formatAuditEntry talent search', () => {
  it('describes a CV search with match count', () => {
    const entry = formatAuditEntry(
      auditRow('cv_search.query', { query: 'fintech + Kubernetes', result_count: 12 }),
      'google|abc',
    )
    expect(entry.actionLabel).toBe('Talent Search')
    expect(entry.msg).toBe('Searched CVs · “fintech + Kubernetes” · 12 Matches')
  })

  it('describes opening a candidate from search', () => {
    const entry = formatAuditEntry(
      auditRow('cv_search.open', {
        candidate_name: 'Ada Lovelace',
        query: 'python ml',
        run_id: 'run-1',
      }),
      'google|abc',
    )
    expect(entry.actionLabel).toBe('Opened')
    expect(entry.msg).toBe('Opened Ada Lovelace from Search · “python ml”')
    expect(entry.runId).toBe('run-1')
  })
})

describe('talentInsightsState', () => {
  it('uses the disabled copy when CV search is off', () => {
    const state = talentInsightsState({ ...emptyTalent(), cv_search_enabled: false })
    expect(state.searchDisabled).toBe(true)
    expect(state.searchEmpty).toBe(true)
    expect(state.searchMessage).toMatch(/not enabled/i)
  })

  it('uses the empty search copy when enabled with no queries', () => {
    const state = talentInsightsState(emptyTalent())
    expect(state.searchDisabled).toBe(false)
    expect(state.allEmpty).toBe(true)
    expect(state.searchMessage).toMatch(/No Talent searches/i)
    expect(state.internetMessage).toMatch(/Talent tab/i)
  })

  it('is not empty when searches exist', () => {
    const state = talentInsightsState({ ...emptyTalent(), searches_30d: 3 })
    expect(state.searchEmpty).toBe(false)
    expect(state.allEmpty).toBe(false)
  })
})

describe('talent insight display helpers', () => {
  it('formats rates and deep links', () => {
    expect(formatZeroResultRate(null)).toBe('-')
    expect(formatZeroResultRate(0.25)).toBe('25%')
    expect(formatAvgResults(6.7)).toBe('6.7')
    expect(talentSearchHref('fintech + Kubernetes')).toBe(
      '/talent-search?q=fintech%20%2B%20Kubernetes',
    )
  })
})
