import type { FastifyInstance } from 'fastify';
import { authenticate } from '../middleware/auth.js';
import { requireRole } from '../middleware/rbac.js';
import { sql } from '../services/db.js';
import { getWorkspaceKeys } from '../services/workspace.js';
import { embedTexts, EMBEDDING_MODEL } from '../services/cv-embedding.js';
import { assertCanSpend, logAiUsage, BudgetExceededError } from '../services/ai-usage.js';
import { semanticCvSearchEnabled } from '../config/features.js';
import { recordCvSearchOpen, recordCvSearchQuery } from '../services/talent-search-log.js';

const MIN_QUERY_LENGTH = 3;
const DEFAULT_LIMIT = 20;
const MAX_LIMIT = 50;
const MIN_SIMILARITY = 0.25;

export async function cvSearchRoutes(app: FastifyInstance) {
  app.addHook('preHandler', authenticate);

  app.get<{ Querystring: { q?: string; limit?: string } }>(
    '/cv-search',
    {
      preHandler: requireRole('recruiter'),
      config: {
        rateLimit: {
          max: 20,
          timeWindow: '1 minute',
        },
      },
    },
    async (req, reply) => {
      if (!semanticCvSearchEnabled) {
        return reply.status(503).send({
          error: 'Talent Search Is Not Enabled Yet. Requires pgvector on the Database.',
        });
      }

      const query = req.query.q?.trim() ?? '';
      if (query.length < MIN_QUERY_LENGTH) {
        return reply.status(400).send({
          error: `Query Must Be at Least ${MIN_QUERY_LENGTH} Characters`,
        });
      }

      const limitRaw = Number(req.query.limit ?? DEFAULT_LIMIT);
      const limit = Number.isFinite(limitRaw)
        ? Math.min(Math.max(1, Math.floor(limitRaw)), MAX_LIMIT)
        : DEFAULT_LIMIT;

      const keys = await getWorkspaceKeys(req.workspaceId);
      if (!keys.openai) {
        return reply.status(503).send({
          error: 'OpenAI API Key Required for Semantic CV Search',
        });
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

      let queryEmbedding: number[];
      try {
        const embedded = await embedTexts([query], keys.openai);
        queryEmbedding = embedded.embeddings[0];
        await logAiUsage({
          workspaceId: req.workspaceId,
          userId: req.userId,
          feature: 'cv_search',
          usage: embedded.usage,
        });
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        return reply.status(502).send({ error: `Embedding Failed: ${message}` });
      }

      const vectorStr = `[${queryEmbedding.join(',')}]`;

      let rows;
      try {
        rows = await sql`
        SELECT rc.id, rc.name, rc.title, rc.score, rc.status, rc.run_id,
               jp.id AS job_id, jp.name AS job_name,
               1 - (cve.embedding <=> ${vectorStr}::vector) AS similarity
        FROM cv_embeddings cve
        JOIN run_candidates rc ON rc.id = cve.candidate_id
        JOIN screening_runs sr ON sr.id = rc.run_id
        LEFT JOIN job_profiles jp ON sr.job_id = jp.id
        WHERE cve.workspace_id = ${req.workspaceId}
          AND cve.status = 'ready'
          AND (
            sr.owner_id = ${req.userId}
            OR EXISTS (
              SELECT 1 FROM run_shares rs
              WHERE rs.run_id = sr.id AND rs.user_id = ${req.userId}
            )
          )
        ORDER BY cve.embedding <=> ${vectorStr}::vector
        LIMIT ${limit}
      `;
      } catch (err) {
        req.log.error({ err }, 'Talent Search database query failed');
        return reply.status(503).send({
          error: 'Talent Search Database Is Not Ready. Please Try Again Later.',
        });
      }

      const results = rows
        .map((row) => ({
          candidate_id: row.id as string,
          name: (row.name as string | null) ?? null,
          title: (row.title as string | null) ?? null,
          score: row.score != null ? Number(row.score) : null,
          status: (row.status as string | null) ?? null,
          run_id: (row.runId ?? row.run_id) as string,
          job_id: (row.jobId ?? row.job_id) as string | null,
          job_name: (row.jobName ?? row.job_name) as string | null,
          similarity: Number(row.similarity),
        }))
        .filter((row) => row.similarity >= MIN_SIMILARITY);

      const topSimilarity = results[0]?.similarity ?? null;
      const auditIp = req.headers['x-forwarded-for']?.toString() ?? req.ip;
      try {
        await recordCvSearchQuery({
          workspaceId: req.workspaceId,
          userId: req.userId,
          query,
          resultCount: results.length,
          topSimilarity,
          model: EMBEDDING_MODEL,
          ip: auditIp,
        });
      } catch (err) {
        req.log.warn({ err }, 'Failed to record Talent Search query');
      }

      return {
        query,
        model: EMBEDDING_MODEL,
        results,
      };
    },
  );

  app.post<{
    Body: { candidate_id?: string; run_id?: string; query?: string };
  }>(
    '/cv-search/open',
    {
      preHandler: requireRole('recruiter'),
      config: {
        rateLimit: {
          max: 60,
          timeWindow: '1 minute',
        },
      },
    },
    async (req, reply) => {
      const candidateId = req.body?.candidate_id?.trim() ?? '';
      const runId = req.body?.run_id?.trim() ?? '';
      const query = req.body?.query?.trim() ?? '';
      if (!candidateId || !runId) {
        return reply.status(400).send({ error: 'Candidate ID and Run ID Are Required' });
      }

      const [candidate] = await sql`
        SELECT rc.id, rc.name, rc.run_id
        FROM run_candidates rc
        JOIN screening_runs sr ON sr.id = rc.run_id
        WHERE rc.id = ${candidateId}
          AND sr.id = ${runId}
          AND sr.workspace_id = ${req.workspaceId}
          AND (
            sr.owner_id = ${req.userId}
            OR EXISTS (
              SELECT 1 FROM run_shares rs
              WHERE rs.run_id = sr.id AND rs.user_id = ${req.userId}
            )
          )
        LIMIT 1
      `;

      if (!candidate) {
        return reply.status(404).send({ error: 'Candidate Not Found' });
      }

      const auditIp = req.headers['x-forwarded-for']?.toString() ?? req.ip;
      await recordCvSearchOpen({
        workspaceId: req.workspaceId,
        userId: req.userId,
        candidateId,
        runId,
        query,
        candidateName: (candidate.name as string | null) ?? null,
        ip: auditIp,
      });

      return { ok: true };
    },
  );
}
