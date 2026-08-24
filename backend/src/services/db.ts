import 'dotenv/config';
import { AsyncLocalStorage } from 'node:async_hooks';
import postgres from 'postgres';
import { resolveDatabaseUrl } from '../config/database-url.js';
import { resolvePostgresSsl } from '../config/runtime-security.js';

const databaseUrl = resolveDatabaseUrl();

const als = new AsyncLocalStorage<postgres.Sql>();

export const pool = postgres(databaseUrl, {
  ssl: resolvePostgresSsl(databaseUrl),
  max: 20,
  idle_timeout: 30,
  connect_timeout: 10,
  transform: postgres.camel,
});

function activeSql(): postgres.Sql {
  return als.getStore() ?? pool;
}

/** Request-scoped client when RLS is bound; otherwise the pool (fail-closed under FORCE RLS). */
export const sql: postgres.Sql = new Proxy(function sqlTag() {
  /* apply trap */
}, {
  apply(_target, _thisArg, args) {
    return Reflect.apply(activeSql(), undefined, args);
  },
  get(_target, prop) {
    const src = activeSql() as unknown as Record<PropertyKey, unknown>;
    const value = src[prop];
    if (typeof value === 'function') return (value as (...fnArgs: unknown[]) => unknown).bind(src);
    return value;
  },
}) as unknown as postgres.Sql;

export function enterRequestSql(client: postgres.Sql): void {
  als.enterWith(client);
}

export async function clearAppGuc(client: postgres.Sql): Promise<void> {
  await client`SELECT set_config('app.rls_bypass', 'off', false)`;
  await client`SELECT set_config('app.workspace_id', '', false)`;
  await client`SELECT set_config('app.user_id', '', false)`;
  await client`SELECT set_config('app.user_email', '', false)`;
}

export async function setAppIdentity(params: {
  userId: string;
  userEmail: string;
  workspaceId?: string;
}): Promise<void> {
  const client = activeSql();
  await client`SELECT set_config('app.user_id', ${params.userId}, false)`;
  await client`SELECT set_config('app.user_email', ${params.userEmail}, false)`;
  if (params.workspaceId) {
    await client`SELECT set_config('app.workspace_id', ${params.workspaceId}, false)`;
  }
}

/** Cross-tenant jobs (retention, Recruitee sync, migrate helpers). */
export async function withRlsBypass<T>(fn: () => Promise<T>): Promise<T> {
  const reserved = await pool.reserve();
  try {
    await reserved`SELECT set_config('app.rls_bypass', 'on', false)`;
    return await als.run(reserved, fn);
  } finally {
    try {
      await clearAppGuc(reserved);
    } finally {
      reserved.release();
    }
  }
}
