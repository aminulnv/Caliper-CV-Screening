/**
 * Related-profile discovery across professional networks and job boards.
 *
 * Pipeline: JD → AI keywords → Exa people search (LinkedIn + other boards)
 * or Serper LinkedIn fallback → profile text from Exa → optional Nubela
 * enrich for LinkedIn URLs when Exa fields are thin → AI star scoring
 */

import type { WorkspaceKeys } from './model-router.js';
import {
  buildLinkedInSearchQueries,
  buildLinkedInSearchQueryList,
  extractDiscoveryParams,
  resolveDiscoveryLocation,
  type DiscoverySearchParams,
} from './discovery-params.js';
import { buildExaPeopleSearchQuery } from './exa-linkedin-search.js';
import { searchLinkedInProfilesWithExa, exaApiKey } from './exa-linkedin-search.js';
import {
  appendOpenSourceSection,
  enrichGithubProfile,
  githubLoginFromUrl,
} from './github-profile-enrich.js';
import {
  headlineFromPageTitle,
  nameFromPageTitle,
  normalizeLocation,
  resolveProfileDisplayFields,
  sanitizeCompany,
  sanitizeRoleTitle,
} from './linkedin-profile-parse.js';
import {
  applySearchCountry,
  locationScopeLabel,
  NeedsCountryError,
} from '../lib/search-location.js';
import type { SeniorityBand } from './seniority-match.js';
import {
  isLinkedInProfileUrl,
  nameHintFromProfileUrl,
  profileSourceFromUrl,
} from './people-profile-url.js';
import {
  normalizeLinkedInProfileUrl,
  parseSerperApiKeys,
  searchLinkedInProfileUrls,
  type LinkedInSearchHit,
} from './serper-linkedin-search.js';

export { NeedsCountryError };

export interface ProfileExperience {
  title?: string;
  company?: string;
  description?: string;
  startsAt?: string;
  endsAt?: string;
}

export interface ProfileEducation {
  school?: string;
  degree?: string;
  field?: string;
}

export interface DiscoveredProfile {
  name: string;
  title?: string;
  company?: string;
  location?: string;
  linkedinUrl: string;
  headline?: string;
  profileSummary: string;
  workExperience: ProfileExperience[];
  education: ProfileEducation[];
  photoUrl?: string;
  /** Where structured profile fields came from. */
  dataSource: 'exa' | 'nubela' | 'search' | 'manual' | 'mock';
  /** Site key for related_profiles.source (linkedin, indeed, github, …). */
  source: string;
}

export interface DiscoveryOptions {
  jobTitle: string;
  jobDescription: string;
  linkedinUrls?: string[];
  limit?: number;
  modelId?: string;
  keys?: WorkspaceKeys;
  /** User-selected country name, or `global` for worldwide search when JD has no location. */
  searchCountry?: string;
  /** User-edited natural-language search prompt (overrides AI-built query). */
  searchQueryOverride?: string;
  workspaceId?: string;
  userId?: string;
  jobId?: string;
}

export interface SuggestedProfileSearch {
  search_query: string;
  search_provider: string;
  location_query?: string | null;
  location_scope?: string | null;
  seniority_level?: string | null;
}

export interface DiscoveryResult {
  profiles: DiscoveredProfile[];
  searchQuery: string;
  urlsFound: number;
  searchProvider: string;
  locationQuery?: string;
  locationScope?: string | null;
  seniorityBand?: SeniorityBand;
}

const NUBELA_LINKEDIN = 'https://nubela.co/proxycurl/api/v2/linkedin';

function nubelaApiKey(): string | undefined {
  return process.env.NUBELA_API_KEY?.trim() || process.env.PROXYCURL_API_KEY?.trim();
}

function nubelaFallbackEnabled(): boolean {
  return process.env.NUBELA_FALLBACK !== 'false';
}

/** True when Exa/search payload is too thin to trust for display or AI scoring. */
export function exaProfileNeedsNubelaFallback(
  profile: Pick<DiscoveredProfile, 'title' | 'company' | 'profileSummary'>,
  hit?: Pick<LinkedInSearchHit, 'profileText' | 'roleTitle'>,
): boolean {
  const summary = profile.profileSummary?.trim() ?? '';
  const hasTitle = Boolean(profile.title?.trim());
  const hasCompany = Boolean(profile.company?.trim());

  if (summary.length < 120 || /^Found via LinkedIn search/i.test(summary)) return true;
  if (!hasTitle && !hasCompany) return true;

  const rawLen = hit?.profileText?.trim().length ?? 0;
  if (rawLen > 200 && (!hasTitle || !hasCompany)) return true;

  if (hit?.profileText && !hit.roleTitle && !hasTitle) return true;

  return false;
}

function linkedInSlugFromUrl(url: string): string {
  const match = url.match(/linkedin\.com\/in\/([^/?#]+)/i);
  const segment = match?.[1] ?? 'profile';
  return segment.replace(/\/(en|nl|fr|de|es|it|pt)$/i, '');
}

function stripLinkedInIdSuffix(slug: string): string {
  return slug.replace(/-[0-9a-f]{6,}$/i, '');
}

function nameFromSlug(slug: string): string {
  const cleaned = stripLinkedInIdSuffix(slug);
  return cleaned.replace(/-/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
}

function nameFromSerperTitle(title: string): string | undefined {
  return nameFromPageTitle(title);
}

function headlineFromSerperTitle(title: string): string | undefined {
  return headlineFromPageTitle(title);
}

function normalizeDiscoveredProfile(profile: DiscoveredProfile): DiscoveredProfile {
  const resolved = resolveProfileDisplayFields(profile);
  return {
    ...profile,
    title: resolved.title ?? profile.title,
    company: resolved.company ?? profile.company,
  };
}

function profileFromSearchHit(
  url: string,
  hit?: Pick<
    LinkedInSearchHit,
    'searchTitle' | 'snippet' | 'company' | 'location' | 'roleTitle' | 'profileText'
  >,
): DiscoveredProfile {
  const slugHint = isLinkedInProfileUrl(url)
    ? linkedInSlugFromUrl(url)
    : nameHintFromProfileUrl(url);
  const name =
    (hit?.searchTitle && nameFromSerperTitle(hit.searchTitle)) || nameFromSlug(slugHint);
  const headline =
    sanitizeRoleTitle(hit?.roleTitle) ??
    sanitizeRoleTitle(hit?.searchTitle ? headlineFromSerperTitle(hit.searchTitle) : undefined);
  const company = sanitizeCompany(hit?.company);
  const location = normalizeLocation(hit?.location);
  const profileSummary =
    hit?.profileText?.trim() ||
    hit?.snippet?.trim() ||
    'Found via candidate search.';

  return {
    name,
    title: headline,
    company,
    location,
    headline,
    linkedinUrl: url,
    workExperience: [],
    education: [],
    profileSummary,
    dataSource: hit?.profileText ? 'exa' : 'search',
    source: profileSourceFromUrl(url),
  };
}

function parseExperiences(raw: unknown): ProfileExperience[] {
  if (!Array.isArray(raw)) return [];
  return raw.slice(0, 8).map((exp) => {
    const e = exp as Record<string, unknown>;
    const company =
      typeof e.company === 'string'
        ? e.company
        : typeof (e.company as Record<string, unknown>)?.name === 'string'
          ? String((e.company as Record<string, unknown>).name)
          : undefined;
    const starts = e.starts_at as Record<string, unknown> | undefined;
    const ends = e.ends_at as Record<string, unknown> | undefined;
    const fmtDate = (d: Record<string, unknown> | undefined) => {
      if (!d) return undefined;
      const y = d.year;
      const m = d.month;
      if (typeof y === 'number') return typeof m === 'number' ? `${y}-${String(m).padStart(2, '0')}` : String(y);
      return undefined;
    };
    return {
      title: typeof e.title === 'string' ? e.title : undefined,
      company,
      description: typeof e.description === 'string' ? e.description : undefined,
      startsAt: fmtDate(starts),
      endsAt: fmtDate(ends),
    };
  });
}

function parseEducation(raw: unknown): ProfileEducation[] {
  if (!Array.isArray(raw)) return [];
  return raw.slice(0, 6).map((edu) => {
    const e = edu as Record<string, unknown>;
    return {
      school: typeof e.school === 'string' ? e.school : undefined,
      degree: typeof e.degree_name === 'string' ? e.degree_name : undefined,
      field: typeof e.field_of_study === 'string' ? e.field_of_study : undefined,
    };
  });
}

function buildProfileSummary(
  data: Record<string, unknown>,
  workExperience: ProfileExperience[],
  education: ProfileEducation[],
): string {
  const sections: string[] = [];

  if (typeof data.summary === 'string' && data.summary.trim()) {
    sections.push(`Summary:\n${data.summary.trim()}`);
  }
  if (typeof data.headline === 'string' && data.headline.trim()) {
    sections.push(`Headline: ${data.headline.trim()}`);
  }

  if (workExperience.length) {
    sections.push(
      'Work experience:\n' +
        workExperience
          .map((exp) => {
            const dates = [exp.startsAt, exp.endsAt ?? 'present'].filter(Boolean).join(' – ');
            const line = [exp.title, exp.company].filter(Boolean).join(' at ');
            const body = [line, dates ? `(${dates})` : '', exp.description].filter(Boolean).join(' ');
            return `- ${body}`;
          })
          .join('\n'),
    );
  }

  if (education.length) {
    sections.push(
      'Education:\n' +
        education
          .map((edu) => {
            const line = [edu.degree, edu.field, edu.school].filter(Boolean).join(', ');
            return line ? `- ${line}` : '';
          })
          .filter(Boolean)
          .join('\n'),
    );
  }

  return sections.join('\n\n').slice(0, 12_000) || 'No profile summary available.';
}

function profileFromLinkedInData(data: Record<string, unknown>, url: string): DiscoveredProfile {
  const fullName = [data.first_name, data.last_name].filter(Boolean).join(' ').trim();
  const workExperience = parseExperiences(data.experiences);
  const education = parseEducation(data.education);
  const current = workExperience[0];

  const locationParts = [data.city, data.state, data.country_full_name ?? data.country].filter(
    (v) => typeof v === 'string' && v.trim(),
  ) as string[];

  const photoUrl =
    typeof data.profile_pic_url === 'string' && data.profile_pic_url.trim()
      ? data.profile_pic_url.trim()
      : typeof data.profile_picture === 'string' && data.profile_picture.trim()
        ? data.profile_picture.trim()
        : undefined;

  return {
    name: fullName || 'Unknown',
    title: current?.title || (typeof data.headline === 'string' ? data.headline : undefined),
    company: current?.company,
    location: locationParts.length ? locationParts.join(', ') : undefined,
    linkedinUrl: url,
    headline: typeof data.headline === 'string' ? data.headline : undefined,
    workExperience,
    education,
    profileSummary: buildProfileSummary(data, workExperience, education),
    photoUrl,
    dataSource: 'nubela',
    source: 'linkedin',
  };
}

async function fetchLinkedInProfile(url: string, apiKey: string): Promise<DiscoveredProfile | null> {
  const endpoint = `${NUBELA_LINKEDIN}?url=${encodeURIComponent(url)}`;
  const res = await fetch(endpoint, {
    headers: { Authorization: `Bearer ${apiKey}` },
  });
  if (!res.ok) return null;
  const data = (await res.json()) as Record<string, unknown>;
  return profileFromLinkedInData(data, url);
}

function mockProfiles(jobTitle: string, jobDescription: string, limit: number): DiscoveredProfile[] {
  const role = jobTitle.trim() || 'Target role';
  const snippet = jobDescription.replace(/\s+/g, ' ').slice(0, 120);
  const templates = [
    { name: 'Alex Morgan', title: `Senior ${role}`, company: 'Northbridge Talent', location: 'Amsterdam, NL' },
    { name: 'Priya Shah', title: role, company: 'ScaleUp Partners', location: 'Berlin, DE' },
    { name: 'Jonas Berg', title: `Lead ${role}`, company: 'Venture People', location: 'Stockholm, SE' },
    { name: 'Maya Chen', title: 'People Operations Manager', company: 'FinTech Collective', location: 'London, UK' },
    { name: 'Luca Romano', title: 'HR Business Partner', company: 'Global Retail Co', location: 'Milan, IT' },
    { name: 'Emma Walsh', title: 'Recruitment Coordinator', company: 'Agency One', location: 'Dublin, IE' },
    { name: 'Samir Khan', title: `Director, ${role}`, company: 'Enterprise SaaS', location: 'Remote, EU' },
    { name: 'Nina Petrov', title: 'Talent Acquisition Specialist', company: 'HealthTech Labs', location: 'Warsaw, PL' },
  ];

  return templates.slice(0, limit).map((t, i) => ({
    name: t.name,
    title: t.title,
    company: t.company,
    location: t.location,
    linkedinUrl: `https://www.linkedin.com/in/mock-${i + 1}-${role.toLowerCase().replace(/\W+/g, '-')}`,
    headline: `${t.title} · ${t.company}`,
    workExperience: [{ title: t.title, company: t.company, description: `Experience relevant to ${role}.` }],
    education: [{ school: 'State University', degree: 'B.A.', field: 'Business Administration' }],
    profileSummary: [
      `${t.name} is a ${t.title} with experience relevant to ${role}.`,
      snippet ? `Job context: ${snippet}…` : '',
      'Work experience includes structured hiring and cross-functional collaboration.',
    ]
      .filter(Boolean)
      .join(' '),
    dataSource: 'mock' as const,
    source: 'linkedin',
  }));
}

async function searchForProfiles(
  params: DiscoverySearchParams,
  limit: number,
  queryOverride?: string,
): Promise<{ hits: LinkedInSearchHit[]; searchQuery: string; searchProvider: string }> {
  const pref = (process.env.LINKEDIN_SEARCH_PROVIDER ?? 'exa').toLowerCase();
  const hasExa = Boolean(exaApiKey());
  const hasSerper = parseSerperApiKeys().length > 0;
  const allowSerperFallback = process.env.LINKEDIN_SEARCH_SERPER_FALLBACK === 'true';
  const customQuery = queryOverride?.trim();

  const tryExa = (pref === 'exa' || pref === 'auto') && hasExa;

  if (tryExa && hasExa) {
    try {
      const result = await searchLinkedInProfilesWithExa(params, limit, customQuery);
      return result;
    } catch (err) {
      if (!allowSerperFallback || !hasSerper) throw err;
      console.warn('[discovery] Exa search failed, Serper fallback enabled:', err instanceof Error ? err.message : err);
    }
  }

  if (!hasSerper) {
    throw new Error(
      tryExa && !hasExa
        ? 'Candidate Search Is Not Configured. Add EXA_API_KEY or SERPER_API_KEY to the Backend Environment.'
        : 'Serper Is Not Configured. Add SERPER_API_KEY or SERPER_API_KEYS from https://serper.dev/api-keys.',
    );
  }

  if (customQuery) {
    return searchLinkedInProfileUrls([customQuery], limit);
  }

  const location = params.locationQuery?.trim() ?? '';
  const { primary, fallback } = buildLinkedInSearchQueries(params);
  const searchQueries = primary.length > 0 ? primary : fallback;
  return searchLinkedInProfileUrls(searchQueries, limit, {
    fallbackQueries: location && fallback.length > 0 ? fallback : undefined,
  });
}

function discoverySearchProvider(): string {
  const pref = (process.env.LINKEDIN_SEARCH_PROVIDER ?? 'exa').toLowerCase();
  const hasExa = Boolean(exaApiKey());
  if ((pref === 'exa' || pref === 'auto') && hasExa) return 'exa';
  return 'serper';
}

function buildSuggestedSearchQuery(params: DiscoverySearchParams): string {
  if (discoverySearchProvider() === 'exa') {
    return buildExaPeopleSearchQuery(params);
  }
  return buildLinkedInSearchQueryList(params)[0] ?? buildExaPeopleSearchQuery(params);
}

async function prepareDiscoveryParams(opts: DiscoveryOptions): Promise<{
  params: DiscoverySearchParams;
  locationScope: string | null;
  seniorityBand: SeniorityBand;
}> {
  if (!opts.modelId || !opts.keys) {
    throw new Error('AI Provider Keys Are Required to Derive Search Terms from the Job Description.');
  }

  const { params, usage } = await extractDiscoveryParams({
    jobTitle: opts.jobTitle,
    jobDescription: opts.jobDescription,
    modelId: opts.modelId,
    keys: opts.keys,
  });

  if (opts.workspaceId && opts.userId) {
    const { logAiUsage } = await import('./ai-usage.js');
    await logAiUsage({
      workspaceId: opts.workspaceId,
      userId: opts.userId,
      feature: 'discovery',
      usage,
      jobId: opts.jobId ?? null,
    });
  }

  const resolvedLocation = resolveDiscoveryLocation(params.locationQuery, opts.jobDescription);

  if (!resolvedLocation?.trim() && !opts.searchCountry?.trim()) {
    throw new NeedsCountryError();
  }

  params.locationQuery = applySearchCountry(resolvedLocation, opts.searchCountry);
  const locationScope = locationScopeLabel(params.locationQuery, opts.searchCountry);

  const seniorityBand: SeniorityBand = {
    level: params.seniorityLevel ?? 'matching the stated job level',
    exclude: params.seniorityExclude ?? [],
  };

  return { params, locationScope, seniorityBand };
}

export async function suggestRelatedProfileSearch(opts: DiscoveryOptions): Promise<SuggestedProfileSearch> {
  const { params, locationScope } = await prepareDiscoveryParams(opts);
  return {
    search_query: buildSuggestedSearchQuery(params),
    search_provider: discoverySearchProvider(),
    location_query: params.locationQuery ?? null,
    location_scope: locationScope,
    seniority_level: params.seniorityLevel ?? null,
  };
}

async function discoverFromJobDescription(opts: DiscoveryOptions, limit: number): Promise<DiscoveryResult> {
  const { params, locationScope, seniorityBand } = await prepareDiscoveryParams(opts);

  const { hits, searchProvider, searchQuery } = await searchForProfiles(
    params,
    limit,
    opts.searchQueryOverride,
  );

  if (hits.length === 0) {
    throw new Error(
      `No Candidate Profiles Found for Search: ${searchQuery}. Try Adding Location or Skills to the Job Description.`,
    );
  }

  const nubelaKey = nubelaApiKey();
  const useNubelaFallback = Boolean(nubelaKey) && nubelaFallbackEnabled();
  const profiles: DiscoveredProfile[] = [];

  for (const hit of hits) {
    let profile = profileFromSearchHit(hit.url, hit);

    if (
      useNubelaFallback &&
      isLinkedInProfileUrl(hit.url) &&
      exaProfileNeedsNubelaFallback(profile, hit)
    ) {
      const enriched = await fetchLinkedInProfile(hit.url, nubelaKey!);
      if (enriched) {
        console.info(
          `[discovery] Nubela fallback for ${hit.url} (Exa fields: title=${Boolean(profile.title)}, company=${Boolean(profile.company)}, summary=${profile.profileSummary.length} chars)`,
        );
        profile = enriched;
      }
    }

    if (githubLoginFromUrl(hit.url)) {
      try {
        const github = await enrichGithubProfile(hit.url);
        if (github) {
          profile = {
            ...profile,
            company: profile.company || github.company,
            location: profile.location || github.location,
            profileSummary: appendOpenSourceSection(profile.profileSummary, github.sectionMarkdown),
            source: 'github',
          };
        }
      } catch (err) {
        console.warn(
          `[discovery] GitHub enrich failed for ${hit.url}:`,
          err instanceof Error ? err.message : err,
        );
      }
    }

    profiles.push(normalizeDiscoveredProfile(profile));
  }

  return {
    profiles,
    searchQuery,
    urlsFound: hits.length,
    searchProvider,
    locationQuery: params.locationQuery,
    locationScope,
    seniorityBand,
  };
}

export async function discoverSimilarProfiles(opts: DiscoveryOptions): Promise<DiscoveryResult> {
  const limit = Math.max(1, Math.min(opts.limit ?? 10, 25));
  const mode = (process.env.LINKEDIN_DISCOVERY_MODE ?? 'auto').toLowerCase();

  const manualUrls = [...new Set((opts.linkedinUrls ?? []).map(normalizeLinkedInProfileUrl).filter(Boolean))] as string[];

  if (manualUrls.length > 0) {
    const profiles = manualUrls.slice(0, limit).map((url) => ({
      ...profileFromSearchHit(url),
      dataSource: 'manual' as const,
      source: 'linkedin',
    }));
    return { profiles, searchQuery: '(manual LinkedIn URLs)', urlsFound: manualUrls.length, searchProvider: 'manual' };
  }

  if (mode === 'mock') {
    return {
      profiles: mockProfiles(opts.jobTitle, opts.jobDescription, limit),
      searchQuery: '(mock mode)',
      urlsFound: limit,
      searchProvider: 'mock',
    };
  }

  return discoverFromJobDescription(opts, limit);
}
