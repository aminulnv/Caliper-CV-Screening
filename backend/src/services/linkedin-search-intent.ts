/** How the Talent search prompt treats LinkedIn vs other job boards. */

export type LinkedInSearchIntent = 'mix' | 'exclude' | 'linkedin-only';

export function linkedinSearchIntent(query: string | undefined): LinkedInSearchIntent {
  const q = (query ?? '').toLowerCase().replace(/\s+/g, ' ').trim();
  if (!q) return 'mix';

  if (/\b(only|just|exclusively)\s+linkedin\b/.test(q) || /\blinkedin\s+only\b/.test(q)) {
    return 'linkedin-only';
  }

  if (
    /\boutside\s+(of\s+)?linkedin\b.{0,24}\b(as well|too|also)\b/.test(q) ||
    /\b(as well|also|too)\b.{0,40}\boutside\s+(of\s+)?linkedin\b/.test(q)
  ) {
    return 'mix';
  }

  if (
    /\b(not|no|except|excluding|without)\b.{0,40}\blinkedin\b/.test(q) ||
    /\boutside\s+(of\s+)?linkedin\b/.test(q)
  ) {
    return 'exclude';
  }

  if (/\bother\s+(job\s+)?(boards?|sites?|sources?)\b/.test(q)) return 'mix';

  return 'mix';
}

export function queryForLinkedInExaSearch(query: string): string {
  return query
    .replace(/\b(outside|besides|except|excluding)\s+(of\s+)?linkedin(\s+(as well|too|also))?\b/gi, '')
    .replace(/\b(as well|also|too)\b.{0,20}\boutside\s+(of\s+)?linkedin\b/gi, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function queryForOtherBoardsExaSearch(query: string): string {
  const stripped = query
    .replace(/\bon\s+linkedin\b/gi, '')
    .replace(/\blinkedin\s+only\b/gi, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (/\b(indeed|xing|wellfound|naukri|dice|glassdoor|seek|monster|stackoverflow)\b/i.test(stripped)) {
    return stripped;
  }
  return `${stripped} professional profiles and resumes on Indeed, Wellfound, Naukri, Dice, Stack Overflow, or similar job boards`.replace(
    /\s+/g,
    ' ',
  );
}

export function queryForGithubExaSearch(query: string): string {
  const stripped = query
    .replace(/\bon\s+linkedin\b/gi, '')
    .replace(/\blinkedin\s+only\b/gi, '')
    .replace(/\boutside\s+(of\s+)?linkedin(\s+(as well|too|also))?\b/gi, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (/\bgithub\b/i.test(stripped)) return stripped;
  return `${stripped} software engineer developer GitHub profile open source repositories`.replace(/\s+/g, ' ');
}

const TECH_ROLE_PATTERN =
  /\b(software|engineer|developer|devops|sre|fullstack|full[\s-]?stack|backend|front[\s-]?end|frontend|mobile|ios|android|ml|machine learning|data scientist|data engineer|platform|infrastructure|security engineer|qa engineer|test engineer|golang|rust|typescript|python|java|kotlin|react|node\.?js|cloud|kubernetes|ai engineer)\b/i;

/** True when the job looks technical enough to boost GitHub sourcing. */
export function isTechRole(jobTitle: string, jobDescription?: string, searchQuery?: string): boolean {
  const blob = [jobTitle, jobDescription?.slice(0, 4000), searchQuery].filter(Boolean).join(' ');
  return TECH_ROLE_PATTERN.test(blob);
}

export type SourceQuota = { linkedin: number; boards: number; github: number };

/** Per-source slots for a discovery limit, adjusted for tech roles and LinkedIn intent. */
export function sourceQuotas(
  limit: number,
  intent: LinkedInSearchIntent,
  tech: boolean,
): SourceQuota {
  const n = Math.max(1, Math.min(limit, 25));
  if (intent === 'linkedin-only') {
    return { linkedin: n, boards: 0, github: 0 };
  }
  if (intent === 'exclude') {
    if (tech) {
      const github = Math.max(1, Math.round(n * 0.45));
      return { linkedin: 0, boards: n - github, github };
    }
    const github = Math.max(1, Math.round(n * 0.25));
    return { linkedin: 0, boards: n - github, github };
  }
  if (tech) {
    const linkedin = Math.max(1, Math.round(n * 0.3));
    const github = Math.max(1, Math.round(n * 0.4));
    const boards = Math.max(1, n - linkedin - github);
    return { linkedin, boards, github };
  }
  const linkedin = Math.max(1, Math.round(n * 0.4));
  const github = Math.max(1, Math.round(n * 0.2));
  const boards = Math.max(1, n - linkedin - github);
  return { linkedin, boards, github };
}
