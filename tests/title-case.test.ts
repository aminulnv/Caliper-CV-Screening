import { describe, expect, it } from 'vitest'
import { toTitleCase } from '@/lib/title-case'

describe('toTitleCase', () => {
  it('title-cases simple phrases', () => {
    expect(toTitleCase('Manage credits')).toBe('Manage Credits')
    expect(toTitleCase('Budget pacing')).toBe('Budget Pacing')
    expect(toTitleCase('Credits used')).toBe('Credits Used')
  })

  it('keeps short words lowercase unless first or last', () => {
    expect(toTitleCase('Pay as you go')).toBe('Pay as You Go')
    expect(toTitleCase('Share of allocated credits')).toBe('Share of Allocated Credits')
    expect(toTitleCase('Sign in with Google')).toBe('Sign In with Google')
  })

  it('preserves acronyms and brands', () => {
    expect(toTitleCase('cvs screened')).toBe('CVs Screened')
    expect(toTitleCase('cv embedding')).toBe('CV Embedding')
    expect(toTitleCase('ai calls')).toBe('AI Calls')
    expect(toTitleCase('push to recruitee')).toBe('Push to Recruitee')
  })

  it('title-cases full sentences and clauses', () => {
    expect(toTitleCase('This Google account is not on the Caliper invite list.')).toBe(
      'This Google Account Is Not on the Caliper Invite List.',
    )
    expect(toTitleCase('No credits left')).toBe('No Credits Left')
  })

  it('title-cases unknown feature keys with underscores replaced by spaces', () => {
    expect(toTitleCase('custom_feature_name'.replace(/_/g, ' '))).toBe('Custom Feature Name')
  })
})
