import { describe, it, expect } from 'vitest'
import {
  buildPipelineColumns,
  resolveStageBucketId,
  pipelineStageIdSet,
  UNASSIGNED_STAGE_ID,
} from '@/lib/recruitee-pipeline'
import type { RecruiteePipelineStage } from '@/services/api'

const STAGES: RecruiteePipelineStage[] = [
  { id: 's-referred', name: 'Referred', category: 'applicants', position: 1 },
  { id: 's-sourced', name: 'Sourced', category: 'applicants', position: 2 },
  { id: 's-applied', name: 'Applied', category: 'applicants', position: 3 },
  { id: 's-initial', name: 'Initial Screening', category: 'active', position: 4 },
  { id: 's-ta', name: 'TA Interview', category: 'active', position: 5 },
  { id: 's-bar', name: 'Bar Raiser Interview', category: 'active', position: 6 },
  { id: 's-problem', name: 'Problem Solving Interview', category: 'active', position: 7 },
  { id: 's-hired', name: 'Hired', category: 'hires', position: 8 },
]

type TestApplicant = { id: string; stage_id: string | null; disqualified: boolean }

function fill(
  stageId: string | null,
  disqualified: boolean,
  count: number,
  prefix: string,
): TestApplicant[] {
  return Array.from({ length: count }, (_, i) => ({
    id: `${prefix}-${i}`,
    stage_id: stageId,
    disqualified,
  }))
}

/** Mirrors the Executive – Business Intelligence job: 820 qualified + 130 disqualified. */
const APPLICANTS: TestApplicant[] = [
  ...fill('s-referred', false, 4, 'ref-q'),
  ...fill('s-applied', false, 733, 'app-q'),
  ...fill('s-initial', false, 15, 'init-q'),
  ...fill('s-ta', false, 4, 'ta-q'),
  ...fill('s-hired', false, 1, 'hire-q'),
  ...fill('s-bar', false, 1, 'bar-q'),
  ...fill('s-problem', false, 2, 'prob-q'),
  ...fill('s-archived-pipeline', false, 60, 'orphan-q'),
  ...fill(null, false, 0, 'null-q'),
  ...fill('s-referred', true, 1, 'ref-d'),
  ...fill('s-initial', true, 1, 'init-d'),
  ...fill('s-applied', true, 128, 'app-d'),
]

const qualified = APPLICANTS.filter((a) => !a.disqualified)

function countsByStageId(applicants: TestApplicant[]): Record<string, number> {
  const entries = buildPipelineColumns(STAGES, applicants).map(
    ({ stage, items }) => [stage.id, items.length] as const,
  )
  return Object.fromEntries(entries)
}

describe('buildPipelineColumns', () => {
  it('places every applicant in exactly one column', () => {
    const columns = buildPipelineColumns(STAGES, APPLICANTS)
    const total = columns.reduce((sum, col) => sum + col.items.length, 0)
    expect(total).toBe(APPLICANTS.length)
  })

  it('reconciles the qualified total with the sum of rendered columns', () => {
    const columns = buildPipelineColumns(STAGES, qualified)
    const total = columns.reduce((sum, col) => sum + col.items.length, 0)
    expect(qualified.length).toBe(820)
    expect(total).toBe(820)
  })

  it('surfaces applicants whose stage is absent from the pipeline', () => {
    const columns = buildPipelineColumns(STAGES, qualified)
    const unassigned = columns.find((col) => col.stage.id === UNASSIGNED_STAGE_ID)
    expect(unassigned?.items).toHaveLength(60)
  })

  it('treats a null stage as unassigned', () => {
    const columns = buildPipelineColumns(STAGES, fill(null, false, 3, 'null'))
    const unassigned = columns.find((col) => col.stage.id === UNASSIGNED_STAGE_ID)
    expect(unassigned?.items).toHaveLength(3)
  })

  it('omits the unassigned column when every applicant maps to a pipeline stage', () => {
    const columns = buildPipelineColumns(STAGES, fill('s-applied', false, 5, 'app'))
    expect(columns.some((col) => col.stage.id === UNASSIGNED_STAGE_ID)).toBe(false)
  })

  it('keeps empty pipeline stages so both surfaces list the same stages', () => {
    const counts = countsByStageId(qualified)
    expect(counts['s-sourced']).toBe(0)
  })

  it('gives the board and the run sheet identical per-stage counts', () => {
    expect(countsByStageId(qualified)).toEqual({
      's-referred': 4,
      's-sourced': 0,
      's-applied': 733,
      's-initial': 15,
      's-ta': 4,
      's-bar': 1,
      's-problem': 2,
      's-hired': 1,
      [UNASSIGNED_STAGE_ID]: 60,
    })
  })
})

describe('resolveStageBucketId', () => {
  const stageIds = pipelineStageIdSet(STAGES)

  it('returns the stage id when the stage belongs to the pipeline', () => {
    expect(resolveStageBucketId('s-applied', stageIds)).toBe('s-applied')
  })

  it('returns the unassigned bucket for a stage outside the pipeline', () => {
    expect(resolveStageBucketId('s-archived-pipeline', stageIds)).toBe(UNASSIGNED_STAGE_ID)
  })

  it('returns the unassigned bucket when the applicant has no stage', () => {
    expect(resolveStageBucketId(null, stageIds)).toBe(UNASSIGNED_STAGE_ID)
  })
})
