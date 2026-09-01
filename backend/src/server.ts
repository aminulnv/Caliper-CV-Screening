import 'dotenv/config';
import './config/env.js';
import Fastify from 'fastify';
import cors from '@fastify/cors';
import multipart from '@fastify/multipart';
import rateLimit from '@fastify/rate-limit';

import { corsOrigins } from './config/runtime-security.js';
import { runsRoutes } from './routes/runs.js';
import { candidatesRoutes } from './routes/candidates.js';
import { cvRoutes } from './routes/cv.js';
import { jobsRoutes } from './routes/jobs.js';
import { recruiteeRoutes } from './routes/recruitee.js';
import { settingsRoutes } from './routes/settings.js';
import { relatedProfilesRoutes } from './routes/related-profiles.js';
import { workspaceRoutes } from './routes/workspace.js';
import { notificationsRoutes } from './routes/notifications.js';
import { searchRoutes } from './routes/search.js';
import { cvSearchRoutes } from './routes/cv-search.js';
import { usageRoutes } from './routes/usage.js';
import { activityRoutes } from './routes/activity.js';
import { dispositionsRoutes } from './routes/dispositions.js';
import { runRetentionCleanup } from './services/retention.js';
import { runScheduledRecruiteeJobSync } from './services/recruitee-sync.js';
import { failStaleScreeningRuns } from './services/stale-runs.js';
import { ensurePlatformRecruiteeInWorkspace } from './services/workspace.js';
import { attachRequestDb, releaseRequestDb } from './middleware/request-db.js';
import { requireAllowedIp } from './middleware/ip-allowlist.js';

const PORT = Number(process.env.PORT ?? 3001);
const CORS_ORIGIN = process.env.CORS_ORIGIN ?? 'http://localhost:5173';

const server = Fastify({ logger: true, trustProxy: true });

server.addHook('onSend', async (_req, reply) => {
  void reply.header('X-Content-Type-Options', 'nosniff');
  void reply.header('X-Frame-Options', 'DENY');
  void reply.header('Referrer-Policy', 'strict-origin-when-cross-origin');
  void reply.header('X-DNS-Prefetch-Control', 'off');
  if (process.env.NODE_ENV === 'production') {
    void reply.header('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  }
});
await server.register(cors, {
  origin: corsOrigins(CORS_ORIGIN),
  credentials: true,
});
await server.register(multipart, { limits: { fileSize: 10 * 1024 * 1024 } }); // 10MB max
await server.register(rateLimit, { max: 100, timeWindow: '1 minute' });

server.addHook('onRequest', requireAllowedIp);
server.addHook('onRequest', attachRequestDb);
server.addHook('onResponse', releaseRequestDb);
server.addHook('onRequestAbort', releaseRequestDb);

// API versioning prefix
const API_PREFIX = '/api/v1';

await server.register(runsRoutes, { prefix: API_PREFIX });
await server.register(candidatesRoutes, { prefix: API_PREFIX });
await server.register(cvRoutes, { prefix: API_PREFIX });
await server.register(jobsRoutes, { prefix: API_PREFIX });
await server.register(recruiteeRoutes, { prefix: API_PREFIX });
await server.register(settingsRoutes, { prefix: API_PREFIX });
await server.register(workspaceRoutes, { prefix: API_PREFIX });
await server.register(notificationsRoutes, { prefix: API_PREFIX });
await server.register(searchRoutes, { prefix: API_PREFIX });
await server.register(cvSearchRoutes, { prefix: API_PREFIX });
await server.register(usageRoutes, { prefix: API_PREFIX });
await server.register(activityRoutes, { prefix: API_PREFIX });
await server.register(dispositionsRoutes, { prefix: API_PREFIX });
await server.register(relatedProfilesRoutes, { prefix: API_PREFIX });

// Health check — no auth required
server.get('/health', async () => ({ status: 'ok' }));

// Centralized error handler — never expose stack traces in production (OWASP A04)
server.setErrorHandler((error: Error & { statusCode?: number }, _req, reply) => {
  server.log.error(error);
  const status = error.statusCode ?? 500;
  const isDev = process.env.NODE_ENV !== 'production';
  reply.status(status).send({
    error: status >= 500 ? 'Internal Server Error' : error.message,
    ...(status >= 500 && isDev && error.message ? { message: error.message } : {}),
  });
});

const RETENTION_ENABLED = process.env.RETENTION_ENABLED !== 'false';
const RETENTION_INTERVAL_MS = Number(process.env.RETENTION_INTERVAL_MS ?? 24 * 60 * 60 * 1000);
const RECRUITEE_SYNC_ENABLED = process.env.RECRUITEE_SYNC_ENABLED !== 'false';
const RECRUITEE_SYNC_INTERVAL_MS = Number(
  process.env.RECRUITEE_SYNC_INTERVAL_MS ?? 15 * 60 * 1000,
);
const STALE_RUN_SWEEP_ENABLED = process.env.STALE_RUN_SWEEP_ENABLED !== 'false';
const STALE_RUN_SWEEP_INTERVAL_MS = Number(
  process.env.STALE_RUN_SWEEP_INTERVAL_MS ?? 5 * 60 * 1000,
);

function scheduleRetentionCleanup(): void {
  const run = () => {
    runRetentionCleanup()
      .then((stats) => server.log.info({ stats }, 'Retention cleanup finished'))
      .catch((err) => server.log.error(err, 'Retention cleanup failed'));
  };

  // Stagger first run so the server is up; then daily (configurable).
  setTimeout(run, 60_000);
  setInterval(run, RETENTION_INTERVAL_MS);
}

function scheduleRecruiteeJobSync(): void {
  const run = () => {
    runScheduledRecruiteeJobSync()
      .then((stats) => server.log.info({ stats }, 'Recruitee job sync finished'))
      .catch((err) => server.log.error(err, 'Recruitee job sync failed'));
  };

  setTimeout(run, 30_000);
  setInterval(run, RECRUITEE_SYNC_INTERVAL_MS);
}

function scheduleStaleRunSweep(): void {
  const run = () => {
    failStaleScreeningRuns()
      .then((stats) => {
        if (stats.failedCount > 0) {
          server.log.warn({ stats }, 'Failed stale screening runs');
        }
      })
      .catch((err) => server.log.error(err, 'Stale screening-run sweep failed'));
  };

  setTimeout(run, 2_000);
  setInterval(run, STALE_RUN_SWEEP_INTERVAL_MS);
}

try {
  await ensurePlatformRecruiteeInWorkspace();
  await server.listen({ port: PORT, host: '0.0.0.0' });
  console.log(`Caliper backend running on port ${PORT}`);
  if (RETENTION_ENABLED) {
    scheduleRetentionCleanup();
    console.log(`Retention cleanup scheduled every ${RETENTION_INTERVAL_MS}ms`);
  }
  if (RECRUITEE_SYNC_ENABLED) {
    scheduleRecruiteeJobSync();
    console.log(`Recruitee job sync scheduled every ${RECRUITEE_SYNC_INTERVAL_MS}ms`);
  }
  if (STALE_RUN_SWEEP_ENABLED) {
    scheduleStaleRunSweep();
    console.log(`Stale screening-run sweep scheduled every ${STALE_RUN_SWEEP_INTERVAL_MS}ms`);
  }
} catch (err) {
  server.log.error(err);
  process.exit(1);
}
