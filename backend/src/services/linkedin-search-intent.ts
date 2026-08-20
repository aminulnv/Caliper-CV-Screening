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
  if (/\b(indeed|xing|github|wellfound|naukri|dice|glassdoor|seek|monster)\b/i.test(stripped)) {
    return stripped;
  }
  return `${stripped} professional profiles and resumes on Indeed, Xing, Wellfound, GitHub, Naukri, or similar job boards`.replace(
    /\s+/g,
    ' ',
  );
}
