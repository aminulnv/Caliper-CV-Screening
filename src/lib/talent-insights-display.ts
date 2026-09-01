import type { TalentInsights } from '@/services/api'

export type TalentInsightsState = {
  searchDisabled: boolean
  searchEmpty: boolean
  internetEmpty: boolean
  allEmpty: boolean
  searchMessage: string
  internetMessage: string
}

export function talentInsightsState(
  talent: TalentInsights | undefined,
): TalentInsightsState {
  const searchDisabled = talent?.cv_search_enabled === false
  const searchEmpty = (talent?.searches_30d ?? 0) === 0
  const internetEmpty = (talent?.internet_discoveries_30d ?? 0) === 0
    && (talent?.internet_profiles_30d ?? 0) === 0
    && (talent?.pipeline.watching ?? 0) === 0
    && (talent?.pipeline.interested ?? 0) === 0
    && (talent?.pipeline.reach_out ?? 0) === 0

  return {
    searchDisabled,
    searchEmpty,
    internetEmpty,
    allEmpty: searchEmpty && internetEmpty,
    searchMessage: searchDisabled
      ? 'Workspace CV Search Is Not Enabled Yet. Internet Talent Discovery Still Counts Here.'
      : 'No Talent Searches in the Last 30 Days. Try a Natural-Language Query on Talent Search.',
    internetMessage:
      'No Internet Talent Discoveries in the Last 30 Days. Open a Job and Use the Talent Tab to Find Profiles.',
  }
}

export function formatZeroResultRate(rate: number | null): string {
  if (rate == null) return '-'
  return `${Math.round(rate * 100)}%`
}

export function formatAvgResults(avg: number | null): string {
  if (avg == null) return '-'
  return avg.toLocaleString(undefined, { maximumFractionDigits: 1 })
}

export function talentSearchHref(query: string): string {
  return `/talent-search?q=${encodeURIComponent(query)}`
}
