import { describe, expect, it, vi, afterEach } from 'vitest'
import { formatRelativeClock } from '@/lib/activity-analytics'
import { withViewTransition } from '@/lib/view-transition'
import type { JobAuditEntry } from '@/services/api'

function entry(partial: Partial<JobAuditEntry>): JobAuditEntry {
  return {
    id: '1',
    action: 'run.completed',
    actionLabel: 'Completed',
    tone: 'ok',
    ts: 'Aug 17 2026, 12:00',
    tsIso: new Date().toISOString(),
    who: 'You',
    msg: 'Done',
    reason: '—',
    warned: false,
    kind: 'run',
    runId: null,
    actorId: 'u1',
    avatarUrl: null,
    ...partial,
  }
}

describe('formatRelativeClock', () => {
  it('returns just now for recent timestamps', () => {
    const now = new Date('2026-08-17T12:00:00Z')
    const e = entry({ tsIso: '2026-08-17T11:59:30Z' })
    expect(formatRelativeClock(e, now)).toBe('just now')
  })

  it('returns minutes ago within an hour', () => {
    const now = new Date('2026-08-17T12:00:00Z')
    const e = entry({ tsIso: '2026-08-17T11:45:00Z' })
    expect(formatRelativeClock(e, now)).toBe('15m ago')
  })
})

describe('withViewTransition', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('runs the update immediately when View Transitions are unavailable', () => {
    const spy = vi.fn()
    withViewTransition(spy)
    expect(spy).toHaveBeenCalledOnce()
  })
})
