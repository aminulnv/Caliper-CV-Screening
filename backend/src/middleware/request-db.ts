import type { FastifyRequest } from 'fastify';
import { clearAppGuc, enterRequestSql, pool } from '../services/db.js';

type RequestWithDb = FastifyRequest & { _sql?: Awaited<ReturnType<typeof pool.reserve>> };

function isHealthPath(url: string | undefined): boolean {
  const path = (url ?? '').split('?')[0];
  return path === '/health' || path.endsWith('/health');
}

export async function attachRequestDb(req: FastifyRequest): Promise<void> {
  if (isHealthPath(req.url) || isHealthPath(req.raw.url)) return;
  const scoped = req as RequestWithDb;
  if (scoped._sql) {
    enterRequestSql(scoped._sql);
    return;
  }
  const reserved = await pool.reserve();
  scoped._sql = reserved;
  enterRequestSql(reserved);
  await clearAppGuc(reserved);
  enterRequestSql(reserved);
}

export function restoreRequestSql(req: FastifyRequest): void {
  const reserved = (req as RequestWithDb)._sql;
  if (reserved) enterRequestSql(reserved);
}

export async function releaseRequestDb(req: FastifyRequest): Promise<void> {
  const scoped = req as RequestWithDb;
  const reserved = scoped._sql;
  if (!reserved) return;
  scoped._sql = undefined;
  try {
    await clearAppGuc(reserved);
  } catch {
    /* still release */
  } finally {
    reserved.release();
  }
}
