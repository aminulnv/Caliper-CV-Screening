import { describe, expect, it } from 'vitest'
import {
  diversifyByHostname,
  mergeSourceHits,
} from '../backend/src/services/exa-linkedin-search.ts'
import {
  appendOpenSourceSection,
  extractOpenSourceSection,
  OPEN_SOURCE_SECTION_MARKER,
} from '../backend/src/services/github-profile-enrich.ts'
import {
  isTechRole,
  linkedinSearchIntent,
  sourceQuotas,
} from '../backend/src/services/linkedin-search-intent.ts'
import type { LinkedInSearchHit } from '../backend/src/services/serper-linkedin-search.ts'
import {
  extractOpenSourceSection as extractOpenSourceSectionUi,
  parseOpenSourceBullets,
} from '../src/lib/open-source-section.ts'

function hit(url: string): LinkedInSearchHit {
  return { url }
}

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

describe('isTechRole', () => {
  it('detects engineering and developer titles', () => {
    expect(isTechRole('Senior Software Engineer')).toBe(true)
    expect(isTechRole('Frontend Developer', 'React TypeScript')).toBe(true)
    expect(isTechRole('Staff SRE')).toBe(true)
  })

  it('keeps non-tech roles off GitHub boost', () => {
    expect(isTechRole('People Partner')).toBe(false)
    expect(isTechRole('Account Executive', 'SaaS sales quota')).toBe(false)
  })
})

describe('sourceQuotas', () => {
  it('allocates ~4 LinkedIn / ~4 boards / ~2 GitHub for non-tech limit 10', () => {
    const q = sourceQuotas(10, 'mix', false)
    expect(q.linkedin + q.boards + q.github).toBe(10)
    expect(q.linkedin).toBe(4)
    expect(q.boards).toBe(4)
    expect(q.github).toBe(2)
  })

  it('boosts GitHub for tech roles', () => {
    const q = sourceQuotas(10, 'mix', true)
    expect(q.linkedin + q.boards + q.github).toBe(10)
    expect(q.github).toBe(4)
    expect(q.linkedin).toBe(3)
    expect(q.boards).toBe(3)
  })

  it('honors linkedin-only and exclude intents', () => {
    expect(sourceQuotas(10, 'linkedin-only', true)).toEqual({
      linkedin: 10,
      boards: 0,
      github: 0,
    })
    const exclude = sourceQuotas(10, 'exclude', true)
    expect(exclude.linkedin).toBe(0)
    expect(exclude.github + exclude.boards).toBe(10)
  })
})

describe('diversifyByHostname + mergeSourceHits', () => {
  it('round-robins job-board hosts so one site cannot fill the bucket', () => {
    const boards = [
      hit('https://www.xing.com/profile/a'),
      hit('https://www.xing.com/profile/b'),
      hit('https://www.xing.com/profile/c'),
      hit('https://www.indeed.com/r/d'),
      hit('https://wellfound.com/u/e'),
      hit('https://www.naukri.com/mnjuser/f'),
    ]
    const diversified = diversifyByHostname(boards, 4)
    const hosts = diversified.map((h) => new URL(h.url).hostname.replace(/^www\./, ''))
    expect(hosts.filter((h) => h.includes('xing')).length).toBeLessThanOrEqual(2)
    expect(new Set(hosts).size).toBeGreaterThan(1)
  })

  it('merges sources by quota with GitHub preferred first', () => {
    const linkedin = [hit('https://www.linkedin.com/in/a'), hit('https://www.linkedin.com/in/b')]
    const boards = [hit('https://www.indeed.com/r/c'), hit('https://wellfound.com/u/d')]
    const github = [hit('https://github.com/alice'), hit('https://github.com/bob')]
    const merged = mergeSourceHits(linkedin, boards, github, {
      linkedin: 1,
      boards: 1,
      github: 2,
    })
    expect(merged).toHaveLength(4)
    expect(merged[0].url).toContain('github.com')
    expect(merged.filter((h) => h.url.includes('github.com'))).toHaveLength(2)
  })
})

describe('open source section', () => {
  it('appends and extracts the Open source block from profile summaries', () => {
    const section = `${OPEN_SOURCE_SECTION_MARKER}\n@alice · 12 public repos\n• caliper (TypeScript, 40★): screening UI`
    const summary = appendOpenSourceSection('Background text about Alice.', section)
    expect(summary).toContain('Background text about Alice.')
    expect(summary).toContain(OPEN_SOURCE_SECTION_MARKER)

    const parsed = extractOpenSourceSection(summary)
    expect(parsed.background).toBe('Background text about Alice.')
    expect(parsed.openSource).toContain('@alice')
  })

  it('parses open-source bullets for the detail sheet', () => {
    const { background, openSource } = extractOpenSourceSectionUi(
      `Senior engineer in Berlin.\n\n${OPEN_SOURCE_SECTION_MARKER}\n@dev · 3 public repos\n• api (Go, 10★): HTTP toolkit\n• ui (TypeScript): design system`,
    )
    expect(background).toContain('Senior engineer')
    expect(openSource).toBeTruthy()
    const parts = parseOpenSourceBullets(openSource!)
    expect(parts.header).toContain('@dev')
    expect(parts.bullets).toHaveLength(2)
    expect(parts.bullets[0]).toContain('api')
  })
})
