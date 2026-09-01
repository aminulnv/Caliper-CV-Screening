import type { FastifyRequest, FastifyReply } from 'fastify';
import { createRemoteJWKSet, jwtVerify } from 'jose';
import { setAppIdentity, sql, withRlsBypass } from '../services/db.js';
import { restoreRequestSql } from './request-db.js';
import { hasPendingInvite, resolveWorkspaceAccess } from '../services/workspace-access.js';
import type { UserRole } from '../types/index.js';

declare module 'fastify' {
  interface FastifyRequest {
    userId: string;
    userEmail: string;
    workspaceId: string;
    userRole: UserRole;
  }
}

const GOOGLE_CLIENT_ID = process.env.GOOGLE_CLIENT_ID!;
const GOOGLE_ISSUERS = ['https://accounts.google.com', 'accounts.google.com'];

const ALLOWED_DOMAINS = (process.env.ALLOWED_EMAIL_DOMAINS ?? 'nextventures.io,wearenext.io,fn.com')
  .split(',')
  .map((d) => d.trim().toLowerCase())
  .filter(Boolean);

const JWKS = createRemoteJWKSet(new URL('https://www.googleapis.com/oauth2/v3/certs'));

export const NO_WORKSPACE_ACCESS = {
  error: 'no_workspace_access',
  message: 'This Google account is not on the Caliper invite list. Ask an admin to add you.',
} as const;

export type VerifiedIdentity = {
  sub: string;
  email: string;
  name: string;
  picture: string | null;
};

function isAllowedEmail(email: string): boolean {
  const domain = email.split('@')[1]?.toLowerCase();
  return ALLOWED_DOMAINS.includes(domain ?? '');
}

async function migrateUserSub(
  oldSub: string,
  newSub: string,
  email: string,
  name: string,
  picture: string | null,
): Promise<void> {
  if (oldSub === newSub) return;

  const tempEmail = `${email}.__sub_migrate__`;

  await withRlsBypass(async () => {
  await sql.begin(async (tx) => {
    await tx`
      INSERT INTO users (sub, email, name)
      VALUES (${newSub}, ${tempEmail}, ${name})
      ON CONFLICT (sub) DO UPDATE SET name = EXCLUDED.name, last_seen_at = NOW()
    `;
    await tx`UPDATE user_roles SET user_id = ${newSub} WHERE user_id = ${oldSub}`;
    await tx`UPDATE workspace_invites SET invited_by = ${newSub} WHERE invited_by = ${oldSub}`;
    await tx`UPDATE job_profiles SET created_by = ${newSub} WHERE created_by = ${oldSub}`;
    await tx`UPDATE screening_runs SET owner_id = ${newSub} WHERE owner_id = ${oldSub}`;
    // run_shares.user_id cascades on user delete — migrate before removing the old sub row.
    await tx`UPDATE run_shares SET user_id = ${newSub} WHERE user_id = ${oldSub}`;
    await tx`UPDATE run_shares SET shared_by = ${newSub} WHERE shared_by = ${oldSub}`;
    await tx`UPDATE candidate_evaluations SET overridden_by = ${newSub} WHERE overridden_by = ${oldSub}`;
    await tx`UPDATE audit_log SET user_id = ${newSub} WHERE user_id = ${oldSub}`;
    await tx`DELETE FROM users WHERE sub = ${oldSub}`;
    await tx`
      UPDATE users
      SET email = ${email},
          name = ${name},
          avatar_url = COALESCE(${picture}, avatar_url),
          last_seen_at = NOW()
      WHERE sub = ${newSub}
    `;
  });
  });
}

export async function upsertUserFromIdentity(identity: VerifiedIdentity): Promise<void> {
  const { sub, email, name, picture } = identity;
  const [existingByEmail] = await sql`SELECT sub FROM users WHERE email = ${email} LIMIT 1`;

  if (existingByEmail && existingByEmail.sub !== sub) {
    await migrateUserSub(existingByEmail.sub as string, sub, email, name, picture);
  } else {
    await sql`
      INSERT INTO users (sub, email, name, avatar_url)
      VALUES (${sub}, ${email}, ${name}, ${picture})
      ON CONFLICT (sub) DO UPDATE SET
        email = EXCLUDED.email,
        name = EXCLUDED.name,
        avatar_url = COALESCE(EXCLUDED.avatar_url, users.avatar_url),
        last_seen_at = NOW()
    `;
  }
}

export async function verifyGoogleJwt(
  req: FastifyRequest,
  reply: FastifyReply,
): Promise<VerifiedIdentity | null> {
  const authHeader = req.headers.authorization;
  if (!authHeader?.startsWith('Bearer ')) {
    reply.status(401).send({ error: 'Unauthorized' });
    return null;
  }

  const token = authHeader.slice(7);

  let payload: Record<string, unknown>;
  try {
    const result = await jwtVerify(token, JWKS, {
      issuer: GOOGLE_ISSUERS,
      audience: GOOGLE_CLIENT_ID,
    });
    payload = result.payload as Record<string, unknown>;
  } catch (err) {
    console.log('[auth] JWT verify failed:', err);
    reply.status(401).send({ error: 'Unauthorized' });
    return null;
  }

  const sub = payload.sub as string;
  const email = typeof payload.email === 'string' ? payload.email.toLowerCase() : undefined;
  const emailVerified = payload.email_verified;

  if (!sub || !email || emailVerified !== true) {
    reply.status(401).send({
      error: 'Sign-In Token Is Missing a Verified Email. Sign Out and Sign In Again with Google.',
    });
    return null;
  }

  const name =
    (typeof payload.name === 'string' && payload.name) ||
    (typeof payload.given_name === 'string' && payload.given_name) ||
    email;

  const picture = typeof payload.picture === 'string' && payload.picture ? payload.picture : null;

  return { sub, email, name, picture };
}

async function passesDomainGate(email: string): Promise<boolean> {
  if (isAllowedEmail(email)) return true;
  return hasPendingInvite(email);
}

export async function authenticate(req: FastifyRequest, reply: FastifyReply): Promise<void> {
  restoreRequestSql(req);
  const identity = await verifyGoogleJwt(req, reply);
  if (!identity) return;

  const { sub, email, name } = identity;

  try {
    await setAppIdentity({ userId: sub, userEmail: email });

    if (!(await passesDomainGate(email))) {
      const domain = email.split('@')[1];
      reply.status(403).send({
        error: `Access Restricted to Company Accounts (@${domain} Is Not Allowed)`,
      });
      return;
    }

    await upsertUserFromIdentity(identity);

    const access = await resolveWorkspaceAccess(sub, email);
    if (access.status === 'none') {
      reply.status(403).send(NO_WORKSPACE_ACCESS);
      return;
    }

    await setAppIdentity({ userId: sub, userEmail: email, workspaceId: access.workspaceId });

    req.userId = sub;
    req.userEmail = email;
    req.workspaceId = access.workspaceId;
    req.userRole = access.role;
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    console.error('[auth] database error:', message);
    reply.status(500).send({
      error:
        process.env.NODE_ENV === 'development'
          ? `Database error during sign-in: ${message}`
          : 'Internal Server Error',
    });
  }
}
