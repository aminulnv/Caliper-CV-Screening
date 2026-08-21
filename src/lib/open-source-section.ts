/** Split Talent profile summaries into background vs Open source evidence. */

export const OPEN_SOURCE_SECTION_MARKER = '--- Open source ---'

export function extractOpenSourceSection(summary: string | null | undefined): {
  background: string
  openSource: string | null
} {
  if (!summary?.trim()) return { background: '', openSource: null }
  const marker = summary.indexOf(OPEN_SOURCE_SECTION_MARKER)
  if (marker < 0) return { background: summary.trim(), openSource: null }
  const background = summary.slice(0, marker).trim()
  const openSource = summary.slice(marker + OPEN_SOURCE_SECTION_MARKER.length).trim()
  return { background, openSource: openSource || null }
}

export function parseOpenSourceBullets(openSource: string): {
  header: string | null
  bullets: string[]
} {
  const lines = openSource
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
  const bullets = lines.filter((line) => /^[•\-*]/.test(line)).map((line) => line.replace(/^[•\-*]\s*/, ''))
  const header = lines.find((line) => !/^[•\-*]/.test(line)) ?? null
  return { header, bullets }
}
