const SOURCE_LABELS: Record<string, string> = {
  linkedin: 'LinkedIn',
  indeed: 'Indeed',
  wellfound: 'Wellfound',
  xing: 'Xing',
  github: 'GitHub',
  glassdoor: 'Glassdoor',
  ziprecruiter: 'ZipRecruiter',
  monster: 'Monster',
  dice: 'Dice',
  hired: 'Hired',
  naukri: 'Naukri',
  seek: 'SEEK',
  reed: 'Reed',
  totaljobs: 'Totaljobs',
  stepstone: 'StepStone',
  simplyhired: 'SimplyHired',
  careerbuilder: 'CareerBuilder',
  stackoverflow: 'Stack Overflow',
  dribbble: 'Dribbble',
  behance: 'Behance',
  bayt: 'Bayt',
  gulftalent: 'GulfTalent',
  about: 'About.me',
  web: 'Web',
}

function hostSourceKey(url: string | null | undefined): string | null {
  if (!url) return null
  try {
    const host = new URL(url).hostname.replace(/^www\./, '').toLowerCase()
    if (host.includes('linkedin.com')) return 'linkedin'
    if (host.includes('wellfound.com') || host.includes('angel.co')) return 'wellfound'
    if (host.endsWith('.co.uk')) return host.split('.')[0] || null
    return host.split('.')[0] || null
  } catch {
    return null
  }
}

export function profileSourceKey(
  source?: string | null,
  url?: string | null,
): string | null {
  const trimmed = source?.trim().toLowerCase()
  if (trimmed && trimmed !== 'web') return trimmed
  return hostSourceKey(url)
}

export function profileSourceLabel(
  source?: string | null,
  url?: string | null,
): string {
  const key = profileSourceKey(source, url)
  if (!key) return 'Profile'
  return SOURCE_LABELS[key] ?? key.replace(/[-_]+/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase())
}

export function openProfileCta(source?: string | null, url?: string | null): string {
  const label = profileSourceLabel(source, url)
  return label === 'Profile' ? 'Open profile' : `Open ${label}`
}

/** Visible origin for Talent leads, e.g. "Found on LinkedIn". */
export function foundOnLabel(
  source?: string | null,
  url?: string | null,
): string | null {
  if (!profileSourceKey(source, url) && !url?.trim()) return null
  return `Found on ${profileSourceLabel(source, url)}`
}
