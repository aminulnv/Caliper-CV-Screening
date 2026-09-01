import { toTitleCase } from '@/lib/title-case'

export type UsageFeatureTone = 'brand' | 'info' | 'ok' | 'violet' | 'neutral'

export type UsageFeatureMeta = {
  label: string
  tone: UsageFeatureTone
  icon: string
}

export const USAGE_FEATURE_META: Record<string, UsageFeatureMeta> = {
  screening: { label: 'Screening', tone: 'brand', icon: 'play' },
  criteria_gen: { label: 'Criteria Generation', tone: 'violet', icon: 'sparkle' },
  embedding: { label: 'CV Embedding', tone: 'info', icon: 'file' },
  cv_search: { label: 'Talent Search', tone: 'brand', icon: 'search' },
  discovery: { label: 'Profile Discovery', tone: 'violet', icon: 'users' },
  jd_alignment: { label: 'Profile Alignment', tone: 'neutral', icon: 'sliders' },
}

export function featureMeta(key: string): UsageFeatureMeta {
  return USAGE_FEATURE_META[key] ?? {
    label: toTitleCase(key.replace(/_/g, ' ')),
    tone: 'neutral',
    icon: 'sparkle',
  }
}

export function statusMeterClass(status: string): string {
  if (status === 'blocked') return 'bad'
  if (status === 'warn') return 'warn'
  return 'ok'
}
