import { describe, expect, it } from 'vitest'
import { linkedinSearchIntent } from '../backend/src/services/linkedin-search-intent.ts'

describe('linkedinSearchIntent', () => {
  it('treats “outside LinkedIn as well” as mix, not LinkedIn-only', () => {
    expect(linkedinSearchIntent('PM in Dhaka, search outside LinkedIn as well')).toBe('mix')
    expect(linkedinSearchIntent('also search outside of linkedin')).toBe('mix')
  })

  it('excludes LinkedIn when asked to search outside it', () => {
    expect(linkedinSearchIntent('search outside LinkedIn')).toBe('exclude')
    expect(linkedinSearchIntent('not LinkedIn, use other job boards')).toBe('exclude')
  })

  it('honors LinkedIn-only wording', () => {
    expect(linkedinSearchIntent('senior PM on LinkedIn only')).toBe('linkedin-only')
  })
})
