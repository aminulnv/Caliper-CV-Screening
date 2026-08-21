/**
 * People discovery via Exa across LinkedIn, other job boards, and GitHub.
 * Three parallel Exa passes with per-source quotas and hostname diversification.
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
  isTechRole,
  linkedinSearchIntent,
  queryForGithubExaSearch,
  queryForLinkedInExaSearch,
  queryForOtherBoardsExaSearch,
  sourceQuotas,
  type SourceQuota,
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
  if (exclude.length) parts.push(`not ${exclude.join(', ')} level`);
  parts.push(
    'candidate profiles on LinkedIn, job boards such as Indeed and Wellfound, and GitHub',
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
    entityFields.location ??
      parseLocationFromText(combinedText) ??
      parseLocationFromText(pageTitle ?? ''),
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

function hostnameOf(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, '').toLowerCase();
  } catch {
    return '';
  }
}

function isLinkedInHit(hit: LinkedInSearchHit): boolean {
  return hostnameOf(hit.url).includes('linkedin.com');
}

function isGithubHit(hit: LinkedInSearchHit): boolean {
  const host = hostnameOf(hit.url);
  return host === 'github.com' || host.endsWith('.github.com');
}

/** Round-robin by hostname so one board (e.g. Xing) cannot fill the whole bucket. */
export function diversifyByHostname(hits: LinkedInSearchHit[], limit: number): LinkedInSearchHit[] {
  if (limit <= 0 || hits.length === 0) return [];
  const buckets = new Map<string, LinkedInSearchHit[]>();
  for (const hit of hits) {
    const host = hostnameOf(hit.url) || 'unknown';
    const list = buckets.get(host) ?? [];
    list.push(hit);
    buckets.set(host, list);
  }
  const queues = Array.from(buckets.values());
  const out: LinkedInSearchHit[] = [];
  const seen = new Set<string>();
  let progressed = true;
  while (out.length < limit && progressed) {
    progressed = false;
    for (const queue of queues) {
      while (queue.length > 0 && out.length < limit) {
        const hit = queue.shift()!;
        if (seen.has(hit.url)) continue;
        seen.add(hit.url);
        out.push(hit);
        progressed = true;
        break;
      }
    }
  }
  return out;
}

export function mergeSourceHits(
  linkedin: LinkedInSearchHit[],
  boards: LinkedInSearchHit[],
  github: LinkedInSearchHit[],
  quotas: SourceQuota,
): LinkedInSearchHit[] {
  const seen = new Set<string>();
  const out: LinkedInSearchHit[] = [];
  const total = quotas.linkedin + quotas.boards + quotas.github;
  const takeFrom = (pool: LinkedInSearchHit[], max: number) => {
    let taken = 0;
    for (const hit of pool) {
      if (taken >= max || out.length >= total) break;
      if (seen.has(hit.url)) continue;
      seen.add(hit.url);
      out.push(hit);
      taken += 1;
    }
  };

  takeFrom(github, quotas.github);
  takeFrom(boards, quotas.boards);
  takeFrom(linkedin, quotas.linkedin);

  for (const hit of [...github, ...boards, ...linkedin]) {
    if (out.length >= total) break;
    if (seen.has(hit.url)) continue;
    seen.add(hit.url);
    out.push(hit);
  }
  return out;
}

function jobBoardDomains(includeDomains: string[] | undefined): string[] {
  const source = includeDomains ?? [...DEFAULT_EXA_PEOPLE_DOMAINS];
  return source.filter(
    (domain) =>
      domain !== 'linkedin.com' &&
      !domain.endsWith('.linkedin.com') &&
      domain !== 'github.com' &&
      !domain.endsWith('.github.com'),
  );
}

const EXA_CONTENTS = {
  highlights: { numSentences: 4, highlightsPerUrl: 4 },
  text: { maxCharacters: 4000 },
};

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
  const intent = linkedinSearchIntent(query);
  const tech = isTechRole(params.roleTitle, undefined, query);
  const quotas = sourceQuotas(limit, intent, tech);
  const fetchCap = Math.max(1, Math.min(Math.max(limit * 2, limit), 25));
  const includeDomains = resolveExaPeopleIncludeDomains();
  const boardDomains = jobBoardDomains(includeDomains);

  const linkedinQuery = queryForLinkedInExaSearch(query) || query;
  const boardsQuery = queryForOtherBoardsExaSearch(query) || query;
  const githubQuery = queryForGithubExaSearch(query) || query;

  const linkedinPromise: Promise<LinkedInSearchHit[]> =
    quotas.linkedin > 0
      ? fetchExaResults(apiKey, {
          query: linkedinQuery,
          type: 'auto',
          category: 'people',
          includeDomains: ['linkedin.com'],
          numResults: fetchCap,
          contents: EXA_CONTENTS,
        }).then(hitsFromExaRows)
      : Promise.resolve([]);

  const boardsPromise: Promise<LinkedInSearchHit[]> =
    quotas.boards > 0
      ? (() => {
          const body: Record<string, unknown> = {
            query: boardsQuery,
            type: 'auto',
            excludeDomains: ['linkedin.com', 'lnkd.in', 'github.com'],
            numResults: fetchCap,
            contents: EXA_CONTENTS,
          };
          if (includeDomains !== undefined && boardDomains.length) {
            body.includeDomains = boardDomains;
          }
          return fetchExaResults(apiKey, body)
            .then(hitsFromExaRows)
            .catch((err) => {
              if (intent === 'exclude' && quotas.github === 0) throw err;
              console.warn(
                '[discovery] job-board Exa search failed:',
                err instanceof Error ? err.message : err,
              );
              return [] as LinkedInSearchHit[];
            });
        })()
      : Promise.resolve([]);

  const githubPromise: Promise<LinkedInSearchHit[]> =
    quotas.github > 0
      ? fetchExaResults(apiKey, {
          query: githubQuery,
          type: 'auto',
          includeDomains: ['github.com'],
          excludeDomains: ['linkedin.com', 'lnkd.in'],
          numResults: fetchCap,
          contents: EXA_CONTENTS,
        })
          .then(hitsFromExaRows)
          .catch((err) => {
            console.warn(
              '[discovery] GitHub Exa search failed:',
              err instanceof Error ? err.message : err,
            );
            return [] as LinkedInSearchHit[];
          })
      : Promise.resolve([]);

  const [linkedinRaw, boardsRaw, githubRaw] = await Promise.all([
    linkedinPromise,
    boardsPromise,
    githubPromise,
  ]);

  const linkedinHits = linkedinRaw.filter(isLinkedInHit);
  const boardsHits = diversifyByHostname(
    boardsRaw.filter((hit) => !isLinkedInHit(hit) && !isGithubHit(hit)),
    Math.max(quotas.boards * 2, quotas.boards),
  );
  const githubHits = githubRaw.filter(isGithubHit);

  const hits = mergeSourceHits(linkedinHits, boardsHits, githubHits, quotas).slice(
    0,
    Math.max(1, Math.min(limit, 25)),
  );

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
