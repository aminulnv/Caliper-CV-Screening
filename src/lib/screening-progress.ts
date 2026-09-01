/** Progress and ETA helpers for in-flight screening runs. */

export function screeningProgressPercent(completed: number, total: number): number {
  if (!Number.isFinite(total) || total <= 0) return 0
  if (!Number.isFinite(completed) || completed <= 0) return 0
  return Math.min(100, Math.round((completed / total) * 100))
}

export function formatScreeningEta(seconds: number | null): string | null {
  if (seconds == null || !Number.isFinite(seconds) || seconds <= 0) return null
  if (seconds < 45) return 'Under a Minute'
  const minutes = Math.ceil(seconds / 60)
  if (minutes === 1) return 'About 1 Minute'
  if (minutes < 60) return `About ${minutes} Minutes`
  const hours = Math.floor(minutes / 60)
  const rem = minutes % 60
  if (rem === 0) return `About ${hours} Hour${hours === 1 ? '' : 's'}`
  return `About ${hours}h ${rem}m`
}

/**
 * Estimate remaining time from elapsed duration and completed CV count.
 * Returns null until at least one CV has finished (no rate to extrapolate).
 */
export function estimateScreeningEtaSeconds(
  startedAt: string | null | undefined,
  completed: number,
  total: number,
): number | null {
  if (!startedAt || completed <= 0 || total <= completed) return null
  const startedMs = Date.parse(startedAt)
  if (Number.isNaN(startedMs)) return null
  const elapsedSec = Math.max(1, (Date.now() - startedMs) / 1000)
  const rate = completed / elapsedSec
  if (rate <= 0) return null
  const remaining = total - completed
  return Math.max(5, Math.round(remaining / rate))
}

export function screeningStatusLabel(
  queued: boolean,
  completed: number,
  total: number,
): string {
  if (queued) return 'Screening Queued'
  if (completed > 0 && total > 0) return `Screening CVs (${completed}/${total})`
  return 'Screening in Progress'
}
