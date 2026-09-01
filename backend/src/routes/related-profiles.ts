import type { FastifyInstance } from 'fastify';
import Anthropic from '@anthropic-ai/sdk';
import OpenAI from 'openai';
import { authenticate } from '../middleware/auth.js';
import { requireRole } from '../middleware/rbac.js';
import { writeAuditLog } from '../middleware/audit.js';
import { sql, withRlsBypass } from '../services/db.js';
import {
  NeedsCountryError,
  suggestRelatedProfileSearch,
} from '../services/linkedin-discovery.js';
import { getWorkspaceKeys, getWorkspaceSettings } from '../services/workspace.js';
import { pickRunnableModel } from '../services/screening-model.js';
import { assertCanSpend, logAiUsage, BudgetExceededError } from '../services/ai-usage.js';
import {
  DEFAULT_DISCOVER_LIMIT,
  MAX_DISCOVER_LIMIT,
  rescoreRelatedProfile,
  runRelatedProfileDiscovery,
} from '../services/related-profile-discovery-runner.js';
import { anthropicUsage, openaiChatUsage } from '../lib/token-usage.js';
import { isProfileComplete, type AlignmentEvidence } from '../services/criteria-alignment.js';

const PIPELINE_STATUSES = ['new', 'watching', 'interested', 'reach_out', 'rejected'] as const;
type PipelineStatus = (typeof PIPELINE_STATUSES)[number];

function parseEvidence(value: unknown): AlignmentEvidence | null {
  if (!value || typeof value !== 'object') return null;
  const ev = value as Partial<AlignmentEvidence>;
  return {
    matched_must: Array.isArray(ev.matched_must) ? ev.matched_must.filter(Boolean) : [],
    missing_must: Array.isArray(ev.missing_must) ? ev.missing_must.filter(Boolean) : [],
    matched_nice: Array.isArray(ev.matched_nice) ? ev.matched_nice.filter(Boolean) : [],
    matched_flags: Array.isArray(ev.matched_flags) ? ev.matched_flags.filter(Boolean) : [],
    summary_bullets: Array.isArray(ev.summary_bullets) ? ev.summary_bullets.filter(Boolean) : [],
  };
}

/** postgres.js returns camelCase; frontend expects snake_case. */
function formatRelatedProfile(row: Record<string, unknown>) {
  const evidence = parseEvidence(row.alignmentEvidence ?? row.alignment_evidence);
  const title = (row.title ?? null) as string | null;
  const company = (row.company ?? null) as string | null;
  const profileSummary = (row.profileSummary ?? row.profile_summary ?? null) as string | null;

  return {
    id: row.id,
    job_id: row.jobId ?? row.job_id,
    name: row.name,
    title,
    company,
    location: row.location ?? null,
    linkedin_url: (row.linkedinUrl ?? row.linkedin_url ?? null) as string | null,
    headline: row.headline ?? null,
    profile_summary: profileSummary,
    alignment_stars: (row.alignmentStars ?? row.alignment_stars ?? null) as number | null,
    alignment_rationale: (row.alignmentRationale ?? row.alignment_rationale ?? null) as string | null,
    alignment_evidence: evidence,
    pipeline_status: (row.pipelineStatus ?? row.pipeline_status ?? 'new') as PipelineStatus,
    recruiter_note: (row.recruiterNote ?? row.recruiter_note ?? null) as string | null,
    profile_complete: isProfileComplete({
      title,
      company,
      headline: (row.headline ?? null) as string | null,
      profileSummary,
      alignmentRationale: (row.alignmentRationale ?? row.alignment_rationale ?? null) as string | null,
    }),
    photo_url: (row.photoUrl ?? row.photo_url ?? null) as string | null,
    source: row.source,
    discovered_at: row.discoveredAt ?? row.discovered_at,
    created_at: row.createdAt ?? row.created_at,
  };
}

function formatDiscovery(row: Record<string, unknown>) {
  return {
    id: row.id,
    job_id: row.jobId ?? row.job_id,
    status: row.status,
    profiles_found: row.profilesFound ?? row.profiles_found,
    error_message: row.errorMessage ?? row.error_message ?? null,
    needs_country: Boolean(row.needsCountry ?? row.needs_country),
    search_query: row.searchQuery ?? row.search_query ?? null,
    search_country: row.searchCountry ?? row.search_country ?? null,
    model_id: row.modelId ?? row.model_id ?? null,
    urls_found: row.urlsFound ?? row.urls_found ?? null,
    search_provider: row.searchProvider ?? row.search_provider ?? null,
    started_at: row.startedAt ?? row.started_at ?? null,
    completed_at: row.completedAt ?? row.completed_at ?? null,
    created_at: row.createdAt ?? row.created_at,
  };
}

const PROFILE_COLUMNS = sql`
  id, job_id, name, title, company, location, linkedin_url, headline,
  profile_summary, alignment_stars, alignment_rationale, alignment_evidence,
  pipeline_status, recruiter_note, source, photo_url, discovered_at, created_at
`;

async function loadJobForWorkspace(jobId: string, workspaceId: string) {
  const [job] = await sql`
    SELECT id, name, description, screening_model
    FROM job_profiles
    WHERE id = ${jobId} AND workspace_id = ${workspaceId}
  `;
  return job ?? null;
}

function normalizeLinkedinUrls(raw: string[] | undefined): string[] {
  if (!raw?.length) return [];
  return raw
    .map((u) => u.trim())
    .filter((u) => u.length > 0 && (u.includes('linkedin.com') || u.includes('github.com')));
}

export async function relatedProfilesRoutes(app: FastifyInstance) {
  app.addHook('preHandler', authenticate);

  app.get<{ Params: { id: string }; Querystring: { pipeline?: string; min_stars?: string; complete_only?: string } }>(
    '/jobs/:id/related-profiles',
    async (req, reply) => {
      const job = await loadJobForWorkspace(req.params.id, req.workspaceId);
      if (!job) return reply.status(404).send({ error: 'Job Not Found' });

      const pipeline = req.query.pipeline?.trim();
      const minStarsRaw = Number(req.query.min_stars);
      const minStars = Number.isFinite(minStarsRaw) ? minStarsRaw : null;
      const completeOnly = req.query.complete_only === 'true';

      const profiles = await sql`
        SELECT ${PROFILE_COLUMNS}
        FROM related_profiles
        WHERE job_id = ${req.params.id} AND workspace_id = ${req.workspaceId}
        ${pipeline && PIPELINE_STATUSES.includes(pipeline as PipelineStatus)
          ? sql`AND pipeline_status = ${pipeline}`
          : sql``}
        ${minStars != null ? sql`AND alignment_stars >= ${minStars}` : sql``}
        ORDER BY alignment_stars DESC NULLS LAST, discovered_at DESC
      `;

      let formatted = profiles.map((row) => formatRelatedProfile(row as Record<string, unknown>));
      if (completeOnly) {
        formatted = formatted.filter((p) => p.profile_complete);
      }
      return formatted;
    },
  );

  app.get<{ Params: { id: string } }>('/jobs/:id/related-profiles/discoveries', async (req, reply) => {
    const job = await loadJobForWorkspace(req.params.id, req.workspaceId);
    if (!job) return reply.status(404).send({ error: 'Job Not Found' });

    const rows = await sql`
      SELECT id, job_id, status, profiles_found, error_message, needs_country,
             search_query, search_country, model_id, urls_found, search_provider,
             started_at, completed_at, created_at
      FROM related_profile_discoveries
      WHERE job_id = ${req.params.id} AND workspace_id = ${req.workspaceId}
      ORDER BY created_at DESC
      LIMIT 10
    `;
    return rows.map((row) => formatDiscovery(row as Record<string, unknown>));
  });

  app.get<{ Params: { id: string; discoveryId: string } }>(
    '/jobs/:id/related-profiles/discoveries/:discoveryId',
    async (req, reply) => {
      const [row] = await sql`
        SELECT id, job_id, status, profiles_found, error_message, needs_country,
               search_query, search_country, model_id, urls_found, search_provider,
               started_at, completed_at, created_at
        FROM related_profile_discoveries
        WHERE id = ${req.params.discoveryId}
          AND job_id = ${req.params.id}
          AND workspace_id = ${req.workspaceId}
      `;
      if (!row) return reply.status(404).send({ error: 'Discovery Not Found' });
      return formatDiscovery(row as Record<string, unknown>);
    },
  );

  app.post<{
    Params: { id: string };
    Body: { search_country?: string; model_id?: string };
  }>(
    '/jobs/:id/related-profiles/suggest-search',
    { preHandler: requireRole('recruiter') },
    async (req, reply) => {
      const jobId = req.params.id;
      const job = await loadJobForWorkspace(jobId, req.workspaceId);
      if (!job) return reply.status(404).send({ error: 'Job Not Found' });

      const description = (job.description as string | null)?.trim();
      if (!description) {
        return reply.status(400).send({
          error: 'Add a Job Description Before Suggesting Profile Search Terms.',
        });
      }

      const settings = await getWorkspaceSettings(req.workspaceId);
      const keys = await getWorkspaceKeys(req.workspaceId);
      const bodyModel = req.body?.model_id?.trim();
      const preferredModel =
        bodyModel ||
        (job.screeningModel as string | null) ||
        settings.default_model ||
        'claude-sonnet-4-6';
      const { modelId } = pickRunnableModel(preferredModel, settings.allowed_models, keys);

      try {
        await assertCanSpend(req.userId, req.workspaceId);
        const suggestion = await suggestRelatedProfileSearch({
          jobTitle: job.name as string,
          jobDescription: description,
          modelId,
          keys,
          searchCountry: req.body?.search_country,
          workspaceId: req.workspaceId,
          userId: req.userId,
          jobId,
        });
        return suggestion;
      } catch (err) {
        if (err instanceof BudgetExceededError) {
          return reply.status(403).send({
            error: 'budget_exceeded',
            message: err.message,
            spent_usd: err.spentUsd,
            budget_usd: err.budgetUsd,
          });
        }
        if (err instanceof NeedsCountryError) {
          return reply.status(422).send({ error: err.message, needs_country: true });
        }
        const raw = err instanceof Error ? err.message : 'Could not suggest search terms';
        const message = /^connection error\.?$/i.test(raw.trim())
          ? 'Could not reach the AI provider. Check your network, VPN, or Anthropic/OpenAI API key in Settings.'
          : raw;
        return reply.status(500).send({ error: message });
      }
    },
  );

  app.post<{
    Params: { id: string };
    Body: {
      linkedin_urls?: string[];
      limit?: number;
      search_country?: string;
      model_id?: string;
      search_query?: string;
      rescore_existing?: boolean;
    };
  }>(
    '/jobs/:id/related-profiles/discover',
    { preHandler: requireRole('recruiter') },
    async (req, reply) => {
      const jobId = req.params.id;
      const job = await loadJobForWorkspace(jobId, req.workspaceId);
      if (!job) return reply.status(404).send({ error: 'Job Not Found' });

      const description = (job.description as string | null)?.trim();
      if (!description) {
        return reply.status(400).send({
          error: 'Add a Job Description Before Discovering Related Profiles.',
        });
      }

      const settings = await getWorkspaceSettings(req.workspaceId);
      const keys = await getWorkspaceKeys(req.workspaceId);
      const bodyModel = req.body?.model_id?.trim();
      const preferredModel =
        bodyModel ||
        (job.screeningModel as string | null) ||
        settings.default_model ||
        'claude-sonnet-4-6';
      const { modelId, substituted } = pickRunnableModel(preferredModel, settings.allowed_models, keys);

      const limitRaw = Number(req.body?.limit ?? DEFAULT_DISCOVER_LIMIT);
      const limit = Number.isFinite(limitRaw)
        ? Math.min(Math.max(1, Math.floor(limitRaw)), MAX_DISCOVER_LIMIT)
        : DEFAULT_DISCOVER_LIMIT;

      const linkedinUrls = normalizeLinkedinUrls(req.body?.linkedin_urls);
      const searchQuery = req.body?.search_query?.trim();
      if (!searchQuery && linkedinUrls.length === 0) {
        return reply.status(400).send({ error: 'Add a Search Prompt or Paste Profile URLs.' });
      }

      try {
        await assertCanSpend(req.userId, req.workspaceId);
      } catch (err) {
        if (err instanceof BudgetExceededError) {
          return reply.status(403).send({
            error: 'budget_exceeded',
            message: err.message,
            spent_usd: err.spentUsd,
            budget_usd: err.budgetUsd,
          });
        }
        throw err;
      }

      const [discovery] = await sql`
        INSERT INTO related_profile_discoveries (
          job_id, workspace_id, status, started_at,
          search_query, search_country, model_id, initiated_by
        )
        VALUES (
          ${jobId}, ${req.workspaceId}, 'in_progress', now(),
          ${searchQuery ?? null}, ${req.body?.search_country ?? null}, ${modelId},
          ${req.userId}
        )
        RETURNING id
      `;

      const auditIp = req.headers['x-forwarded-for']?.toString() ?? req.ip;

      void withRlsBypass(() =>
        runRelatedProfileDiscovery({
          discoveryId: discovery.id as string,
          jobId,
          workspaceId: req.workspaceId,
          userId: req.userId,
          jobTitle: job.name as string,
          jobDescription: description,
          linkedinUrls: linkedinUrls.length ? linkedinUrls : undefined,
          limit,
          modelId,
          substituted,
          searchCountry: req.body?.search_country,
          searchQueryOverride: searchQuery,
          rescoreExisting: req.body?.rescore_existing === true,
          keys,
          auditIp,
        }),
      ).catch((err) =>
        console.error(`[related-profiles ${discovery.id}] background discovery failed:`, err),
      );

      return reply.status(202).send({
        discovery_id: discovery.id,
        status: 'in_progress',
        limit,
        model_id: modelId,
        model_substituted: substituted,
      });
    },
  );

  app.post<{ Params: { id: string; profileId: string }; Body: { model_id?: string } }>(
    '/jobs/:id/related-profiles/:profileId/rescore',
    { preHandler: requireRole('recruiter') },
    async (req, reply) => {
      const job = await loadJobForWorkspace(req.params.id, req.workspaceId);
      if (!job) return reply.status(404).send({ error: 'Job Not Found' });

      const description = (job.description as string | null)?.trim();
      if (!description) {
        return reply.status(400).send({ error: 'Job Description Required for Rescoring.' });
      }

      const settings = await getWorkspaceSettings(req.workspaceId);
      const keys = await getWorkspaceKeys(req.workspaceId);
      const bodyModel = req.body?.model_id?.trim();
      const preferredModel =
        bodyModel ||
        (job.screeningModel as string | null) ||
        settings.default_model ||
        'claude-sonnet-4-6';
      const { modelId } = pickRunnableModel(preferredModel, settings.allowed_models, keys);

      try {
        await assertCanSpend(req.userId, req.workspaceId);
        const result = await rescoreRelatedProfile({
          profileId: req.params.profileId,
          jobId: req.params.id,
          workspaceId: req.workspaceId,
          userId: req.userId,
          jobTitle: job.name as string,
          jobDescription: description,
          modelId,
          keys,
        });
        if (!result) return reply.status(404).send({ error: 'Profile Not Found' });

        const [row] = await sql`
          SELECT ${PROFILE_COLUMNS}
          FROM related_profiles
          WHERE id = ${req.params.profileId}
        `;
        return formatRelatedProfile(row as Record<string, unknown>);
      } catch (err) {
        if (err instanceof BudgetExceededError) {
          return reply.status(403).send({
            error: 'budget_exceeded',
            message: err.message,
            spent_usd: err.spentUsd,
            budget_usd: err.budgetUsd,
          });
        }
        const message = err instanceof Error ? err.message : 'Rescore failed';
        return reply.status(500).send({ error: message });
      }
    },
  );

  app.patch<{
    Params: { id: string; profileId: string };
    Body: { pipeline_status?: PipelineStatus; recruiter_note?: string | null };
  }>(
    '/jobs/:id/related-profiles/:profileId',
    { preHandler: requireRole('recruiter') },
    async (req, reply) => {
      const status = req.body?.pipeline_status;
      const note = req.body?.recruiter_note;

      if (status && !PIPELINE_STATUSES.includes(status)) {
        return reply.status(400).send({ error: 'Invalid Pipeline Status' });
      }
      if (!status && note === undefined) {
        return reply.status(400).send({ error: 'Nothing to Update' });
      }

      const [row] = await sql`
        UPDATE related_profiles
        SET
          pipeline_status = COALESCE(${status ?? null}, pipeline_status),
          recruiter_note = CASE
            WHEN ${note !== undefined} THEN ${note ?? null}
            ELSE recruiter_note
          END,
          pipeline_updated_at = now(),
          pipeline_updated_by = ${req.userId}
        WHERE id = ${req.params.profileId}
          AND job_id = ${req.params.id}
          AND workspace_id = ${req.workspaceId}
        RETURNING ${PROFILE_COLUMNS}
      `;
      if (!row) return reply.status(404).send({ error: 'Profile Not Found' });
      return formatRelatedProfile(row as Record<string, unknown>);
    },
  );

  app.post<{ Params: { id: string; profileId: string }; Body: { model_id?: string } }>(
    '/jobs/:id/related-profiles/:profileId/outreach-draft',
    { preHandler: requireRole('recruiter') },
    async (req, reply) => {
      const job = await loadJobForWorkspace(req.params.id, req.workspaceId);
      if (!job) return reply.status(404).send({ error: 'Job Not Found' });

      const [profile] = await sql`
        SELECT name, title, company, headline, profile_summary, alignment_rationale
        FROM related_profiles
        WHERE id = ${req.params.profileId}
          AND job_id = ${req.params.id}
          AND workspace_id = ${req.workspaceId}
      `;
      if (!profile) return reply.status(404).send({ error: 'Profile Not Found' });

      const description = (job.description as string | null)?.trim() ?? '';
      const settings = await getWorkspaceSettings(req.workspaceId);
      const keys = await getWorkspaceKeys(req.workspaceId);
      const bodyModel = req.body?.model_id?.trim();
      const preferredModel =
        bodyModel ||
        (job.screeningModel as string | null) ||
        settings.default_model ||
        'claude-sonnet-4-6';
      const { modelId } = pickRunnableModel(preferredModel, settings.allowed_models, keys);

      const prompt = JSON.stringify({
        job_title: job.name,
        job_summary: description.slice(0, 4000),
        candidate: {
          name: profile.name,
          title: profile.title,
          company: profile.company,
          headline: profile.headline,
          summary: profile.profileSummary,
          fit_rationale: profile.alignmentRationale,
        },
      });

      const system = `Write a concise, personalized recruiter outreach message (LinkedIn InMail or email).
Tone: professional, specific, not salesy. 120–180 words. No subject line. Copy-only — no send instructions.
Reference one concrete detail from the candidate profile and one from the role.`;

      try {
        await assertCanSpend(req.userId, req.workspaceId);

        let draft: string;
        if (modelId.startsWith('claude-')) {
          if (!keys.anthropic) return reply.status(503).send({ error: 'Anthropic API Key Not Configured' });
          const client = new Anthropic({ apiKey: keys.anthropic });
          const response = await client.messages.create({
            model: modelId,
            max_tokens: 512,
            system,
            messages: [{ role: 'user', content: prompt }],
          });
          draft = response.content[0].type === 'text' ? response.content[0].text.trim() : '';
          await logAiUsage({
            workspaceId: req.workspaceId,
            userId: req.userId,
            feature: 'jd_alignment',
            usage: anthropicUsage(modelId, response),
            jobId: req.params.id,
          });
        } else {
          if (!keys.openai) return reply.status(503).send({ error: 'OpenAI API Key Not Configured' });
          const client = new OpenAI({ apiKey: keys.openai });
          const response = await client.chat.completions.create({
            model: modelId,
            max_tokens: 512,
            messages: [
              { role: 'system', content: system },
              { role: 'user', content: prompt },
            ],
          });
          draft = response.choices[0]?.message?.content?.trim() ?? '';
          await logAiUsage({
            workspaceId: req.workspaceId,
            userId: req.userId,
            feature: 'jd_alignment',
            usage: openaiChatUsage(modelId, response),
            jobId: req.params.id,
          });
        }

        return { draft };
      } catch (err) {
        if (err instanceof BudgetExceededError) {
          return reply.status(403).send({
            error: 'budget_exceeded',
            message: err.message,
            spent_usd: err.spentUsd,
            budget_usd: err.budgetUsd,
          });
        }
        const message = err instanceof Error ? err.message : 'Could not generate outreach draft';
        return reply.status(500).send({ error: message });
      }
    },
  );

  app.get<{ Params: { id: string; profileId: string } }>(
    '/jobs/:id/related-profiles/:profileId/screened-match',
    async (req, reply) => {
      const [profile] = await sql`
        SELECT name, linkedin_url
        FROM related_profiles
        WHERE id = ${req.params.profileId}
          AND job_id = ${req.params.id}
          AND workspace_id = ${req.workspaceId}
      `;
      if (!profile) return reply.status(404).send({ error: 'Profile Not Found' });

      const name = (profile.name as string).trim();

      const [match] = await sql`
        SELECT rc.id AS candidate_id, rc.run_id, rc.name
        FROM run_candidates rc
        JOIN screening_runs sr ON sr.id = rc.run_id
        WHERE sr.job_id = ${req.params.id}
          AND sr.workspace_id = ${req.workspaceId}
          AND lower(trim(rc.name)) = lower(trim(${name}))
        ORDER BY rc.created_at DESC NULLS LAST
        LIMIT 1
      `;

      if (!match) return { match: null };
      return {
        match: {
          candidate_id: match.candidateId ?? match.candidate_id,
          run_id: match.runId ?? match.run_id,
          name: match.name,
        },
      };
    },
  );

  app.delete<{ Params: { id: string; profileId: string } }>(
    '/jobs/:id/related-profiles/:profileId',
    { preHandler: requireRole('recruiter') },
    async (req, reply) => {
      const result = await sql`
        DELETE FROM related_profiles
        WHERE id = ${req.params.profileId}
          AND job_id = ${req.params.id}
          AND workspace_id = ${req.workspaceId}
        RETURNING id
      `;
      if (!result.length) return reply.status(404).send({ error: 'Profile Not Found' });

      await writeAuditLog({
        req,
        action: 'related_profiles.remove',
        entityType: 'job',
        entityId: req.params.id,
        payload: { profile_id: req.params.profileId },
      });

      return { success: true };
    },
  );
}
