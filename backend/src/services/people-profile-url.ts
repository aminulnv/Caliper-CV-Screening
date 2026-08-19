/**
 * People-profile URL helpers for Exa discovery across job boards
 * and professional networks — not LinkedIn-only.
 */

import { isLinkedInProfileUrl, normalizeLinkedInProfileUrl } from './serper-linkedin-search.js';

/** Default Exa includeDomains — public people/resume surfaces, not company career pages. */
export const DEFAULT_EXA_PEOPLE_DOMAINS = [
  'linkedin.com',
  'xing.com',
  'wellfound.com',
  'angel.co',
  'indeed.com',
  'glassdoor.com',
  'ziprecruiter.com',
  'monster.com',
  'dice.com',
  'hired.com',
  'naukri.com',
  'seek.com',
  'seek.com.au',
  'reed.co.uk',
  'totaljobs.com',
  'stepstone.com',
  'stepstone.de',
  'simplyhired.com',
  'careerbuilder.com',
  'cv-library.co.uk',
  'bayt.com',
  'gulftalent.com',
  'github.com',
  'stackoverflow.com',
  'dribbble.com',
  'behance.net',
  'about.me',
] as const;

const GITHUB_RESERVED = new Set([
  'about',
  'blog',
  'codespaces',
  'collections',
  'copilot',
  'customer-stories',
  'enterprise',
  'events',
  'explore',
  'features',
  'issues',
  'login',
  'marketplace',
  'new',
  'notifications',
  'orgs',
  'pricing',
  'pulls',
  'search',
  'security',
  'settings',
  'sponsors',
  'stars',
  'topics',
  'trending',
]);

const JOB_LISTING_SEGMENT =
  /(?:^|\/)(?:jobs?|vacancies|vacancy|careers?|postings?|viewjob|joblisting|pagead|clk|apply)(?:\/|$)/i;

export function resolveExaPeopleIncludeDomains(): string[] | undefined {
  const raw = process.env.EXA_PEOPLE_INCLUDE_DOMAINS?.trim();
  if (!raw || raw.toLowerCase() === 'default') {
    return [...DEFAULT_EXA_PEOPLE_DOMAINS];
  }
  if (raw === '*' || raw.toLowerCase() === 'all') return undefined;
  const parsed = [
    ...new Set(
      raw
        .split(',')
        .map((d) => d.trim().toLowerCase().replace(/^www\./, ''))
        .filter(Boolean),
    ),
  ];
  return parsed.length ? parsed : [...DEFAULT_EXA_PEOPLE_DOMAINS];
}

function hostnameOf(url: URL): string {
  return url.hostname.replace(/^www\./, '').toLowerCase();
}

function pathOf(url: URL): string {
  return url.pathname.replace(/\/+$/, '') || '/';
}

function isJobListingUrl(host: string, path: string): boolean {
  if (host.includes('linkedin.com')) {
    return !/^\/in\//i.test(path);
  }
  if (JOB_LISTING_SEGMENT.test(path)) return true;
  if (/\/job[_-]/i.test(path)) return true;
  if (/-jobs(?:\.html)?$/i.test(path)) return true;
  return false;
}

function isGithubUserProfile(path: string): boolean {
  const segments = path.split('/').filter(Boolean);
  if (segments.length !== 1) return false;
  const handle = segments[0].toLowerCase();
  if (GITHUB_RESERVED.has(handle)) return false;
  if (handle.endsWith('.git')) return false;
  return true;
}

function isLikelyPeopleProfile(host: string, path: string): boolean {
  if (isJobListingUrl(host, path)) return false;
  if (host === 'github.com' || host.endsWith('.github.com')) {
    return isGithubUserProfile(path);
  }
  if (host.includes('linkedin.com')) {
    return isLinkedInProfileUrl(`https://${host}${path}`);
  }
  if (host === 'stackoverflow.com' || host.endsWith('.stackoverflow.com')) {
    return /^\/users\/[^/]+/i.test(path);
  }
  if (host === 'xing.com' || host.endsWith('.xing.com')) {
    return /^\/profile\//i.test(path);
  }
  if (host === 'wellfound.com' || host === 'angel.co' || host.endsWith('.angel.co')) {
    const segments = path.split('/').filter(Boolean);
    return /^\/u\//i.test(path) || /^\/people\//i.test(path) || segments.length === 1;
  }
  return path !== '/' && path.length > 1;
}

export function normalizePeopleProfileUrl(url: string): string | null {
  const linkedin = normalizeLinkedInProfileUrl(url);
  if (linkedin) return linkedin;

  try {
    const parsed = new URL(url.startsWith('http') ? url : `https://${url}`);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;
    const host = hostnameOf(parsed);
    const path = pathOf(parsed);
    if (!isLikelyPeopleProfile(host, path)) return null;
    parsed.search = '';
    parsed.hash = '';
    parsed.hostname = parsed.hostname.toLowerCase();
    parsed.pathname = path === '/' ? '/' : path;
    return parsed.toString().replace(/\/$/, '');
  } catch {
    return null;
  }
}

/** Stable source key stored on related_profiles.source (e.g. linkedin, indeed). */
export function profileSourceFromUrl(url: string): string {
  try {
    const host = hostnameOf(new URL(url.startsWith('http') ? url : `https://${url}`));
    if (host.includes('linkedin.com')) return 'linkedin';
    if (host.includes('wellfound.com') || host.includes('angel.co')) return 'wellfound';
    if (host.endsWith('.co.uk')) return host.split('.')[0] || 'web';
    const labels = host.split('.');
    return labels[0] || 'web';
  } catch {
    return 'web';
  }
}

export function nameHintFromProfileUrl(url: string): string {
  try {
    const parsed = new URL(url.startsWith('http') ? url : `https://${url}`);
    const segments = pathOf(parsed).split('/').filter(Boolean);
    const skip = new Set(['in', 'u', 'profile', 'users', 'r', 'resume', 'people', 'member']);
    const slug =
      [...segments].reverse().find((s) => !skip.has(s.toLowerCase()) && !/^\d+$/.test(s)) ??
      segments[0] ??
      'profile';
    return slug.replace(/-[0-9a-f]{6,}$/i, '').replace(/[-_]+/g, ' ');
  } catch {
    return 'profile';
  }
}

export { isLinkedInProfileUrl };
