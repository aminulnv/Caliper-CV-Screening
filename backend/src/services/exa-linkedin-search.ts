/**
 * People discovery via Exa (semantic search) across job boards and
 * professional networks — LinkedIn plus Indeed, Xing, Wellfound, GitHub, etc.
 * https://docs.exa.ai/reference/search-api-guide-for-coding-agents
 */

import type { DiscoverySearchParams } from './discovery-params.js';
import {
  buildFullExaProfileSummary,
  buildProfileSnippet,
  extractRoleCompanyFromText,
  headlineFromPageTitle,
  mergeRoleCompany,
  normalizeLocation,
  parseLocationFromText,
  parseTitleAtCompany,
  sanitizeCompany,
  sanitizeRoleTitle,
} from './linkedin-profile-parse.js';
import {
  linkedinSearchIntent,
  queryForLinkedInExaSearch,
  queryForOtherBoardsExaSearch,
} from './linkedin-search-intent.js';
import {
  DEFAULT_EXA_PEOPLE_DOMAINS,
  normalizePeopleProfileUrl,
  resolveExaPeopleIncludeDomains,
} from './people-profile-url.js';
import type { LinkedInSearchHit, LinkedInUrlSearchResult } from './serper-linkedin-search.js';

const EXA_SEARCH = 'https://api.exa.ai/search';

export function exaApiKey(): string | undefined {
  return process.env.EXA_API_KEY?.trim();
}

/** Natural-language query for Exa people search (not Google keyword syntax). */
export function buildExaPeopleSearchQuery(params: DiscoverySearchParams): string {
  const role = params.roleTitle.trim();
  const skills = params.keywords.slice(0, 4).filter(Boolean);
  const location = params.locationQuery?.trim();
  const seniority = params.seniorityLevel?.trim();
  const exclude = params.seniorityExclude?.slice(0, 5).filter(Boolean) ?? [];

  const subject = seniority ? `${seniority} ${role}` : `${role} professionals`;
  const parts: string[] = [subject];
  if (skills.length) parts.push(`with experience in ${skills.join(', ')}`);
  if (location) parts.push(`in ${location}`);
  if (exclude.length) {
    parts.push(`not ${exclude.join(', ')} level`);
  }
  parts.push(
    'candidate profiles on LinkedIn and other job boards such as Indeed, Xing, Wellfound, and GitHub',
  );

  return parts.join(' ').replace(/\s+/g, ' ').trim();
}

function snippetFromHighlights(highlights: unknown): string | undefined {
  if (!Array.isArray(highlights)) return undefined;
  const text = highlights
    .map((h) => (typeof h === 'string' ? h : ''))
    .filter(Boolean)
    .join(' ')
    .trim();
  return text || undefined;
}

function personFromEntity(entities: unknown): Partial<LinkedInSearchHit> {
  if (!Array.isArray(entities)) return {};
  for (const raw of entities) {
    const entity = raw as Record<string, unknown>;
    if (entity.type !== 'person') continue;
    const props = entity.properties as Record<string, unknown> | undefined;
    if (!props) continue;
    const name = typeof props.name === 'string' ? props.name : undefined;
    const title =
      typeof props.title === 'string'
        ? props.title
        : typeof props.headline === 'string'
          ? props.headline
          : undefined;
    const company =
      typeof props.company === 'string'
        ? props.company
        : typeof (props.company as Record<string, unknown>)?.name === 'string'
          ? String((props.company as Record<string, unknown>).name)
          : undefined;
    const location =
      typeof props.location === 'string'
        ? props.location
        : typeof props.locationName === 'string'
          ? props.locationName
          : undefined;
    return {
      searchTitle: name && title ? `${name} - ${title}` : name ?? title,
      roleTitle: sanitizeRoleTitle(title),
      company: sanitizeCompany(company),
      location: normalizeLocation(location),
    };
  }
  return {};
}

function mapExaResult(row: Record<string, unknown>): LinkedInSearchHit | null {
  const link = typeof row.url === 'string' ? row.url : '';
  const normalized = normalizePeopleProfileUrl(link);
  if (!normalized) return null;

  const pageTitle = typeof row.title === 'string' ? row.title : undefined;
  const highlightSnippet = snippetFromHighlights(row.highlights);
  const textSnippet = typeof row.text === 'string' ? row.text.slice(0, 4000) : undefined;
  const combinedText = [highlightSnippet, textSnippet].filter(Boolean).join('\n');

  const entityFields = personFromEntity(row.entities);
  const pageHeadline = pageTitle ? headlineFromPageTitle(pageTitle) : undefined;
  const fromPageTitle = pageHeadline ? parseTitleAtCompany(pageHeadline) : {};
  const fromHighlights = extractRoleCompanyFromText(combinedText);

  const merged = mergeRoleCompany(
    { role: fromHighlights.role, company: fromHighlights.company, score: 100 },
    { role: fromPageTitle.role, company: fromPageTitle.company, score: 90 },
    { role: entityFields.roleTitle, company: entityFields.company, score: 70 },
    { role: pageHeadline, company: undefined, score: 40 },
  );

  const roleTitle = merged.role;
  const company = merged.company;
  const location = normalizeLocation(
    entityFields.location ?? parseLocationFromText(combinedText) ?? parseLocationFromText(pageTitle ?? ''),
  );

  return {
    url: normalized,
    searchTitle: pageTitle ?? entityFields.searchTitle,
    roleTitle,
    snippet: buildProfileSnippet(combinedText, { role: roleTitle, company, location }),
    profileText: buildFullExaProfileSummary(combinedText, {
      role: roleTitle,
      company,
      location,
    }),
    company,
    location,
  };
}

async function fetchExaResults(
  apiKey: string,
  body: Record<string, unknown>,
): Promise<Record<string, unknown>[]> {
  const res = await fetch(EXA_SEARCH, {
    method: 'POST',
    headers: {
      'x-api-key': apiKey,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
  });

  const raw = await res.text();
  let data: Record<string, unknown> = {};
  try {
    data = JSON.parse(raw) as Record<string, unknown>;
  } catch {
    /* non-JSON */
  }

  const errorMsg =
    typeof data.message === 'string'
      ? data.message
      : typeof data.error === 'string'
        ? data.error
        : raw.slice(0, 240);

  if (!res.ok) {
    throw new Error(`Exa search failed (${res.status}): ${errorMsg}`);
  }

  return Array.isArray(data.results) ? (data.results as Record<string, unknown>[]) : [];
}

function hitsFromExaRows(results: Record<string, unknown>[]): LinkedInSearchHit[] {
  const hits: LinkedInSearchHit[] = [];
  const seen = new Set<string>();
  for (const row of results) {
    const hit = mapExaResult(row);
    if (!hit || seen.has(hit.url)) continue;
    seen.add(hit.url);
    hits.push(hit);
  }
  return hits;
}

function isLinkedInHit(hit: LinkedInSearchHit): boolean {
  try {
    return new URL(hit.url).hostname.replace(/^www\./, '').toLowerCase().includes('linkedin.com');
  } catch {
    return false;
  }
}

function mergeExaHits(
  other: LinkedInSearchHit[],
  linkedin: LinkedInSearchHit[],
  limit: number,
  intent: ReturnType<typeof linkedinSearchIntent>,
): LinkedInSearchHit[] {
  const seen = new Set<string>();
  const out: LinkedInSearchHit[] = [];
  const take = (hit: LinkedInSearchHit | undefined) => {
    if (!hit || seen.has(hit.url) || out.length >= limit) return;
    seen.add(hit.url);
    out.push(hit);
  };

  if (intent === 'exclude') {
    for (const hit of other) take(hit);
    return out;
  }
  if (intent === 'linkedin-only') {
    for (const hit of linkedin) take(hit);
    return out;
  }

  let otherIndex = 0;
  let linkedinIndex = 0;
  while (out.length < limit && (otherIndex < other.length || linkedinIndex < linkedin.length)) {
    if (otherIndex < other.length) take(other[otherIndex++]);
    if (out.length >= limit) break;
    if (linkedinIndex < linkedin.length) take(linkedin[linkedinIndex++]);
  }
  return out;
}

function otherBoardDomains(includeDomains: string[] | undefined): string[] {
  const source = includeDomains ?? [...DEFAULT_EXA_PEOPLE_DOMAINS];
  return source.filter((domain) => domain !== 'linkedin.com' && !domain.endsWith('.linkedin.com'));
}

export async function searchLinkedInProfilesWithExa(
  params: DiscoverySearchParams,
  limit: number,
  queryOverride?: string,
): Promise<LinkedInUrlSearchResult> {
  const apiKey = exaApiKey();
  if (!apiKey) {
    throw new Error('EXA_API_KEY is not configured. Add it to the backend environment.');
  }

  const query = queryOverride?.trim() || buildExaPeopleSearchQuery(params);
  const cap = Math.max(1, Math.min(Math.max(limit * 2, limit), 25));
  const intent = linkedinSearchIntent(query);
  const includeDomains = resolveExaPeopleIncludeDomains();
  const otherDomains = otherBoardDomains(includeDomains);
  const contents = {
    highlights: { numSentences: 4, highlightsPerUrl: 4 },
    text: { maxCharacters: 4000 },
  };

  const linkedinQuery = queryForLinkedInExaSearch(query) || query;
  const otherQuery = queryForOtherBoardsExaSearch(query) || query;

  const searches: Array<Promise<LinkedInSearchHit[]>> = [];

  if (intent !== 'exclude') {
    searches.push(
      fetchExaResults(apiKey, {
        query: linkedinQuery,
        type: 'auto',
        category: 'people',
        includeDomains: ['linkedin.com'],
        numResults: cap,
        contents,
      }).then(hitsFromExaRows),
    );
  } else {
    searches.push(Promise.resolve([]));
  }

  if (intent !== 'linkedin-only') {
    const otherBody: Record<string, unknown> = {
      query: otherQuery,
      type: 'auto',
      excludeDomains: ['linkedin.com', 'lnkd.in'],
      numResults: cap,
      contents,
    };
    if (includeDomains !== undefined && otherDomains.length) {
      otherBody.includeDomains = otherDomains;
    }
    searches.push(
      fetchExaResults(apiKey, otherBody)
        .then(hitsFromExaRows)
        .catch((err) => {
          if (intent === 'exclude') throw err;
          console.warn(
            '[discovery] non-LinkedIn Exa search failed:',
            err instanceof Error ? err.message : err,
          );
          return [] as LinkedInSearchHit[];
        }),
    );
  } else {
    searches.push(Promise.resolve([]));
  }

  const [linkedinHits, otherHits] = await Promise.all(searches);
  const otherOnly = otherHits.filter((hit) => !isLinkedInHit(hit));
  const hits = mergeExaHits(otherOnly, linkedinHits, Math.max(1, Math.min(limit, 25)), intent);

  if (hits.length === 0) {
    throw new Error(
      `No candidate profiles found via Exa for: ${query}. Try refining the job description or location.`,
    );
  }

  return {
    hits,
    searchQuery: query,
    searchProvider: 'exa',
  };
}
