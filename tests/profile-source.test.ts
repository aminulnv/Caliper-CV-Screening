import { describe, expect, it } from 'vitest'
import {
  foundOnLabel,
  openProfileCta,
  profileSourceKey,
  profileSourceLabel,
} from '@/lib/profile-source'

describe('profileSourceLabel', () => {
  it('labels LinkedIn from stored source', () => {
    expect(profileSourceLabel('linkedin', 'https://www.linkedin.com/in/jane')).toBe('LinkedIn')
    expect(openProfileCta('linkedin', 'https://www.linkedin.com/in/jane')).toBe('Open LinkedIn')
  })

  it('labels other job boards from URL when source is generic', () => {
    expect(profileSourceLabel('web', 'https://www.indeed.com/r/Jane-Doe/abc')).toBe('Indeed')
    expect(profileSourceLabel(null, 'https://github.com/torvalds')).toBe('GitHub')
    expect(openProfileCta('wellfound', 'https://wellfound.com/u/jane')).toBe('Open Wellfound')
  })

  it('falls back to a title-cased host key', () => {
    expect(profileSourceKey('naukri', null)).toBe('naukri')
    expect(profileSourceLabel('naukri', null)).toBe('Naukri')
  })
})

describe('foundOnLabel', () => {
  it('mentions LinkedIn and other boards', () => {
    expect(foundOnLabel('linkedin', 'https://www.linkedin.com/in/jane')).toBe('Found on LinkedIn')
    expect(foundOnLabel('web', 'https://www.indeed.com/r/Jane-Doe/abc')).toBe('Found on Indeed')
    expect(foundOnLabel(null, 'https://github.com/torvalds')).toBe('Found on GitHub')
  })

  it('returns null when there is no source or URL', () => {
    expect(foundOnLabel(null, null)).toBeNull()
    expect(foundOnLabel('', '')).toBeNull()
  })
})
