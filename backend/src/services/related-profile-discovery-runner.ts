import { sql } from './db.js';
import {
  discoverSimilarProfiles,
  NeedsCountryError,
  type DiscoveredProfile,
} from './linkedin-discovery.js';
import {
  scoreProfileFit,
  type JobCriterionInput,
} from './criteria-alignment.js';
import { capStarsForSeniorityMismatch, type SeniorityBand } from './seniority-match.js';
import type { WorkspaceKeys } from './model-router.js';
import { logAiUsage } from './ai-usage.js';
import { writeAuditLogDirect } from '../middleware/audit.js';

const DEFAULT_DISCOVER_LIMIT = 18;
const MAX_DISCOVER_LIMIT = 25;

export { DEFAULT_DISCOVER_LIMIT, MAX_DISCOVER_LIMIT };

export type DiscoveryRunParams = {
  discoveryId: string;
  jobId: string;
  workspaceId: string;
  userId: string;
  jobTitle: string;
  jobDescription: string;
  linkedinUrls?: string[];
  limit?: number;
  modelId: string;
  substituted: boolean;
  searchCountry?: string;
  searchQueryOverride?: string;
  rescoreExisting?: boolean;
  keys: WorkspaceKeys;
  auditIp?: string;
};

async function loadJobCriteria(jobId: string): Promise<JobCriterionInput[]> {
  const rows = await sql<{ kind: string; name: string }[]>`
    SELECT kind, name
    FROM job_criteria
    WHERE job_id = ${jobId} AND archived = false
    ORDER BY kind, name
  `;
  return rows
    .filter((r) => r.kind === 'must' || r.kind === 'nice' || r.kind === 'flag')
    .map((r) => ({ kind: r.kind as JobCriterionInput['kind'], name: r.name }));
}

async function scoreAndUpsertProfile(
  profile: DiscoveredProfile,
  ctx: {
    jobId: string;
    workspaceId: string;
    discoveryId: string;
    jobTitle: string;
    jobDescription: string;
    modelId: string;
    keys: WorkspaceKeys;
    userId: string;
    seniorityBand?: SeniorityBand;
    criteria: JobCriterionInput[];
    rescoreExisting: boolean;
  },
): Promise<void> {
  let stars: number | null = null;
  let rationale: string | null = null;
  let evidence: Record<string, unknown> | null = null;

  const autoScore = process.env.RELATED_PROFILES_AUTO_SCORE !== 'false';
  if (autoScore) {
    const alignment = await scoreProfileFit(
      {
        jobTitle: ctx.jobTitle,
        jobDescription: ctx.jobDescription,
        seniorityBand: ctx.seniorityBand,
        criteria: ctx.criteria.length ? ctx.criteria : undefined,
        profile: {
          name: profile.name,
          title: profile.title,
          company: profile.company,
          location: profile.location,
          headline: profile.headline,
          profileSummary: profile.profileSummary,
          workExperience: profile.workExperience,
          education: profile.education,
        },
        modelId: ctx.modelId,
      },
      ctx.keys,
    );
    await logAiUsage({
      workspaceId: ctx.workspaceId,
      userId: ctx.userId,
      feature: 'jd_alignment',
      usage: alignment.usage,
      jobId: ctx.jobId,
    });
    const capped = capStarsForSeniorityMismatch(
      alignment.result.stars,
      ctx.jobTitle,
      profile.title ?? profile.headline,
      ctx.seniorityBand ?? { level: '', exclude: [] },
    );
    stars = capped;
    rationale =
      capped < alignment.result.stars
        ? `${alignment.result.rationale} (Score capped for seniority mismatch vs target band.)`
        : alignment.result.rationale;
    evidence = alignment.result.evidence;
  }

  const evidenceJson = evidence ? JSON.stringify(evidence) : null;

  if (ctx.rescoreExisting) {
    await sql`
      INSERT INTO related_profiles (
        job_id, workspace_id, discovery_id, name, title, company, location,
        linkedin_url, headline, profile_summary, alignment_stars,
        alignment_rationale, alignment_evidence, source, photo_url
      ) VALUES (
        ${ctx.jobId}, ${ctx.workspaceId}, ${ctx.discoveryId}, ${profile.name},
        ${profile.title ?? null}, ${profile.company ?? null}, ${profile.location ?? null},
        ${profile.linkedinUrl ?? null}, ${profile.headline ?? null},
        ${profile.profileSummary}, ${stars}, ${rationale}, ${evidenceJson},
        ${profile.source || 'web'}, ${profile.photoUrl ?? null}
      )
      ON CONFLICT (job_id, linkedin_url) WHERE linkedin_url IS NOT NULL
      DO UPDATE SET
        name = EXCLUDED.name,
        title = EXCLUDED.title,
        company = EXCLUDED.company,
        location = EXCLUDED.location,
        headline = EXCLUDED.headline,
        profile_summary = EXCLUDED.profile_summary,
        discovery_id = EXCLUDED.discovery_id,
        discovered_at = now(),
        source = EXCLUDED.source,
        photo_url = COALESCE(EXCLUDED.photo_url, related_profiles.photo_url),
        alignment_stars = EXCLUDED.alignment_stars,
        alignment_rationale = EXCLUDED.alignment_rationale,
        alignment_evidence = EXCLUDED.alignment_evidence
    `;
    return;
  }

  await sql`
    INSERT INTO related_profiles (
      job_id, workspace_id, discovery_id, name, title, company, location,
      linkedin_url, headline, profile_summary, alignment_stars,
      alignment_rationale, alignment_evidence, source, photo_url
    ) VALUES (
      ${ctx.jobId}, ${ctx.workspaceId}, ${ctx.discoveryId}, ${profile.name},
      ${profile.title ?? null}, ${profile.company ?? null}, ${profile.location ?? null},
      ${profile.linkedinUrl ?? null}, ${profile.headline ?? null},
      ${profile.profileSummary}, ${stars}, ${rationale}, ${evidenceJson},
      ${profile.source || 'web'}, ${profile.photoUrl ?? null}
    )
    ON CONFLICT (job_id, linkedin_url) WHERE linkedin_url IS NOT NULL
    DO UPDATE SET
      name = EXCLUDED.name,
      title = EXCLUDED.title,
      company = EXCLUDED.company,
      location = EXCLUDED.location,
      headline = EXCLUDED.headline,
      profile_summary = EXCLUDED.profile_summary,
      discovery_id = EXCLUDED.discovery_id,
      discovered_at = now(),
      source = EXCLUDED.source,
      photo_url = COALESCE(EXCLUDED.photo_url, related_profiles.photo_url),
      alignment_stars = COALESCE(related_profiles.alignment_stars, EXCLUDED.alignment_stars),
      alignment_rationale = COALESCE(related_profiles.alignment_rationale, EXCLUDED.alignment_rationale),
      alignment_evidence = COALESCE(related_profiles.alignment_evidence, EXCLUDED.alignment_evidence)
  `;
}

export async function runRelatedProfileDiscovery(params: DiscoveryRunParams): Promise<void> {
  const limit = Math.min(
    Math.max(1, params.limit ?? DEFAULT_DISCOVER_LIMIT),
    MAX_DISCOVER_LIMIT,
  );
  const rescoreExisting = params.rescoreExisting === true;

  try {
    const criteria = await loadJobCriteria(params.jobId);

    const {
      profiles: discovered,
      searchQuery,
      urlsFound,
      searchProvider,
      locationQuery,
      locationScope,
      seniorityBand,
    } = await discoverSimilarProfiles({
      jobTitle: params.jobTitle,
      jobDescription: params.jobDescription,
      linkedinUrls: params.linkedinUrls,
      limit,
      modelId: params.modelId,
      keys: params.keys,
      searchCountry: params.searchCountry,
      searchQueryOverride: params.searchQueryOverride,
      workspaceId: params.workspaceId,
      userId: params.userId,
      jobId: params.jobId,
    });

    let saved = 0;
    let exaSourceCount = 0;
    let nubelaSourceCount = 0;

    for (const profile of discovered) {
      if (profile.dataSource === 'nubela') nubelaSourceCount += 1;
      else if (profile.dataSource === 'exa') exaSourceCount += 1;

      await scoreAndUpsertProfile(profile, {
        jobId: params.jobId,
        workspaceId: params.workspaceId,
        discoveryId: params.discoveryId,
        jobTitle: params.jobTitle,
        jobDescription: params.jobDescription,
        modelId: params.modelId,
        keys: params.keys,
        userId: params.userId,
        seniorityBand,
        criteria,
        rescoreExisting,
      });
      saved += 1;
    }

    await sql`
      UPDATE related_profile_discoveries
      SET
        status = 'completed',
        profiles_found = ${saved},
        completed_at = now(),
        search_query = ${searchQuery},
        search_country = ${params.searchCountry ?? null},
        model_id = ${params.modelId},
        urls_found = ${urlsFound},
        search_provider = ${searchProvider},
        needs_country = false
      WHERE id = ${params.discoveryId}
    `;

    await writeAuditLogDirect({
      workspaceId: params.workspaceId,
      userId: params.userId,
      action: 'related_profiles.discover',
      entityType: 'job',
      entityId: params.jobId,
      payload: {
        discovery_id: params.discoveryId,
        profiles_found: saved,
        search_query: searchQuery,
        urls_found: urlsFound,
        search_provider: searchProvider,
        location_query: locationQuery ?? null,
        location_scope: locationScope ?? null,
        seniority_level: seniorityBand?.level ?? null,
        exa_profiles: exaSourceCount,
        nubela_profiles: nubelaSourceCount,
        model_id: params.modelId,
        model_substituted: params.substituted,
        rescore_existing: rescoreExisting,
      },
      ip: params.auditIp ?? null,
    });
  } catch (err) {
    if (err instanceof NeedsCountryError) {
      await sql`
        UPDATE related_profile_discoveries
        SET
          status = 'failed',
          error_message = ${err.message},
          needs_country = true,
          completed_at = now()
        WHERE id = ${params.discoveryId}
      `;
      return;
    }
    const message = err instanceof Error ? err.message : 'Discovery failed';
    await sql`
      UPDATE related_profile_discoveries
      SET status = 'failed', error_message = ${message}, completed_at = now()
      WHERE id = ${params.discoveryId}
    `;
  }
}

export async function rescoreRelatedProfile(params: {
  profileId: string;
  jobId: string;
  workspaceId: string;
  userId: string;
  jobTitle: string;
  jobDescription: string;
  modelId: string;
  keys: WorkspaceKeys;
}): Promise<{ stars: number; rationale: string; evidence: unknown } | null> {
  const [row] = await sql<
    {
      name: string;
      title: string | null;
      company: string | null;
      location: string | null;
      headline: string | null;
      profileSummary: string | null;
    }[]
  >`
    SELECT name, title, company, location, headline, profile_summary AS "profileSummary"
    FROM related_profiles
    WHERE id = ${params.profileId}
      AND job_id = ${params.jobId}
      AND workspace_id = ${params.workspaceId}
  `;
  if (!row) return null;

  const criteria = await loadJobCriteria(params.jobId);
  const alignment = await scoreProfileFit(
    {
      jobTitle: params.jobTitle,
      jobDescription: params.jobDescription,
      criteria: criteria.length ? criteria : undefined,
      profile: {
        name: row.name,
        title: row.title,
        company: row.company,
        location: row.location,
        headline: row.headline,
        profileSummary: row.profileSummary ?? '',
      },
      modelId: params.modelId,
    },
    params.keys,
  );

  await logAiUsage({
    workspaceId: params.workspaceId,
    userId: params.userId,
    feature: 'jd_alignment',
    usage: alignment.usage,
    jobId: params.jobId,
  });

  const { stars, rationale, evidence } = alignment.result;

  await sql`
    UPDATE related_profiles
    SET
      alignment_stars = ${stars},
      alignment_rationale = ${rationale},
      alignment_evidence = ${JSON.stringify(evidence)}::jsonb
    WHERE id = ${params.profileId}
  `;

  return { stars, rationale, evidence };
}
