import { describe, it, expect } from 'vitest'
import { summarize } from '@/lib/activity-analytics'
import type { JobAuditEntry } from '@/services/api'

function entry(overrides: Partial<JobAuditEntry> & { id: string }): JobAuditEntry {
  return {
    action: 'run.created',
    actionLabel: 'Started',
    tone: 'brand',
    ts: 'Aug 14, 2026  09:00',
    tsIso: '2026-08-14T09:00:00.000Z',
    who: 'Someone',
    actorId: null,
    avatarUrl: null,
    msg: 'Started screening',
    reason: '—',
    warned: false,
    kind: 'run',
    runId: null,
    ...overrides,
  }
}

describe('summarize people', () => {
  it('keeps two actors apart when they share a display name', () => {
    const people = summarize([
      entry({ id: '1', actorId: 'google|aaa', who: 'Alex Kim' }),
      entry({ id: '2', actorId: 'google|bbb', who: 'Alex Kim' }),
    ]).people

    expect(people).toHaveLength(2)
  })

  it('counts every entry of one actor under a single person', () => {
    const people = summarize([
      entry({ id: '1', actorId: 'google|aaa', who: 'You' }),
      entry({ id: '2', actorId: 'google|aaa', who: 'You' }),
    ]).people

    expect(people).toEqual([
      { id: 'google|aaa', name: 'You', initials: 'You', avatarUrl: null, isSystem: false, count: 2 },
    ])
  })

  it('carries the actor photo through to the person', () => {
    const people = summarize([
      entry({ id: '1', actorId: 'google|aaa', who: 'Alex Kim', avatarUrl: 'https://cdn/a.jpg' }),
    ]).people

    expect(people[0].avatarUrl).toBe('https://cdn/a.jpg')
  })

  it('marks entries with no actor as system', () => {
    const people = summarize([entry({ id: '1', actorId: null, who: 'System' })]).people

    expect(people[0].isSystem).toBe(true)
  })

  it('does not merge system entries with named actors', () => {
    const people = summarize([
      entry({ id: '1', actorId: null, who: 'System' }),
      entry({ id: '2', actorId: 'google|aaa', who: 'Alex Kim' }),
    ]).people

    expect(people.map((p) => p.name)).toEqual(['Alex Kim', 'System'])
  })
})
