export const CV_SEARCH_COLLAPSE_MS = 60_000;

export type CollapsibleSearchRow = {
  id: string;
  query: string;
  at: Date;
};

/** Same-query searches within the collapse window reuse one audit row. */
export function findCollapsibleSearch(
  recent: CollapsibleSearchRow[],
  query: string,
  now: Date = new Date(),
): CollapsibleSearchRow | undefined {
  const needle = query.trim();
  if (!needle) return undefined;
  return recent.find(
    (row) => row.query === needle && now.getTime() - row.at.getTime() <= CV_SEARCH_COLLAPSE_MS,
  );
}

export type TalentRecentQuery = {
  query: string;
  result_count: number;
  at: string;
};

export type TalentPipelineCounts = {
  watching: number;
  interested: number;
  reach_out: number;
};

export type TalentInsights = {
  searches_30d: number;
  avg_results: number | null;
  zero_result_rate: number | null;
  recent_queries: TalentRecentQuery[];
  internet_discoveries_30d: number;
  internet_profiles_30d: number;
  pipeline: TalentPipelineCounts;
  cv_search_enabled: boolean;
};

function asCount(value: unknown): number {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? n : 0;
}

function asIso(value: Date | string | null | undefined): string {
  if (value instanceof Date && !Number.isNaN(value.getTime())) return value.toISOString();
  if (typeof value === 'string' && value) {
    const parsed = new Date(value);
    if (!Number.isNaN(parsed.getTime())) return parsed.toISOString();
    return value;
  }
  return new Date().toISOString();
}

export function shapeTalentInsights(input: {
  searches30d?: unknown;
  avgResults?: unknown;
  zeroResultRate?: unknown;
  recentQueries?: Array<{
    query?: unknown;
    resultCount?: unknown;
    result_count?: unknown;
    createdAt?: Date | string;
    created_at?: Date | string;
  }>;
  internetDiscoveries30d?: unknown;
  internetProfiles30d?: unknown;
  watching?: unknown;
  interested?: unknown;
  reachOut?: unknown;
  cvSearchEnabled: boolean;
}): TalentInsights {
  const searches = asCount(input.searches30d);
  const avgRaw = input.avgResults == null ? null : Number(input.avgResults);
  const zeroRaw = input.zeroResultRate == null ? null : Number(input.zeroResultRate);

  return {
    searches_30d: searches,
    avg_results:
      searches === 0 || avgRaw == null || !Number.isFinite(avgRaw)
        ? null
        : Math.round(avgRaw * 10) / 10,
    zero_result_rate:
      searches === 0 || zeroRaw == null || !Number.isFinite(zeroRaw)
        ? null
        : Math.min(1, Math.max(0, Math.round(zeroRaw * 1000) / 1000)),
    recent_queries: (input.recentQueries ?? [])
      .map((row) => {
        const query = typeof row.query === 'string' ? row.query.trim() : '';
        const resultCount = Number(row.resultCount ?? row.result_count ?? 0);
        return {
          query,
          result_count: Number.isFinite(resultCount) ? resultCount : 0,
          at: asIso(row.createdAt ?? row.created_at),
        };
      })
      .filter((row) => row.query.length > 0)
      .slice(0, 5),
    internet_discoveries_30d: asCount(input.internetDiscoveries30d),
    internet_profiles_30d: asCount(input.internetProfiles30d),
    pipeline: {
      watching: asCount(input.watching),
      interested: asCount(input.interested),
      reach_out: asCount(input.reachOut),
    },
    cv_search_enabled: input.cvSearchEnabled,
  };
}

export type CvSearchAuditPayload = {
  query: string;
  result_count: number;
  top_similarity: number | null;
  model: string;
};

export function buildCvSearchQueryPayload(input: {
  query: string;
  resultCount: number;
  topSimilarity: number | null;
  model: string;
}): CvSearchAuditPayload {
  return {
    query: input.query.trim(),
    result_count: input.resultCount,
    top_similarity: input.topSimilarity,
    model: input.model,
  };
}
