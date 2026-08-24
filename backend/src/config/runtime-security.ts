/** Production security guards (AI Security Standard A02, A05, 1.5). */

export function isProductionEnv(env: NodeJS.ProcessEnv = process.env): boolean {
  return env.NODE_ENV === 'production';
}

export type PostgresSsl =
  | false
  | { rejectUnauthorized: boolean };

/** TLS for Postgres. Insecure flags are rejected in production by assertProductionSecurity. */
export function resolvePostgresSsl(
  databaseUrl: string,
  env: NodeJS.ProcessEnv = process.env,
): PostgresSsl {
  if (env.DATABASE_SSL === 'false') return false;
  const needsTls =
    env.DATABASE_SSL === 'true' || databaseUrl.includes('rds.amazonaws.com');
  if (!needsTls && !isProductionEnv(env)) return false;
  if (env.DATABASE_TLS_INSECURE === 'true') return { rejectUnauthorized: false };
  return { rejectUnauthorized: isProductionEnv(env) };
}

const LOCAL_DEV_ORIGINS = [
  'http://localhost:5173',
  'http://localhost:5174',
  'http://localhost:8080',
];

export function corsOrigins(
  corsOrigin: string,
  env: NodeJS.ProcessEnv = process.env,
): string[] {
  const primary = corsOrigin.trim().replace(/\/$/, '');
  if (isProductionEnv(env)) return primary ? [primary] : [];
  return [...new Set([primary, ...LOCAL_DEV_ORIGINS].filter(Boolean))];
}

export function isLocalhostOrigin(origin: string): boolean {
  try {
    const host = new URL(origin).hostname.toLowerCase();
    return host === 'localhost' || host === '127.0.0.1' || host === '::1';
  } catch {
    return /localhost|127\.0\.0\.1/i.test(origin);
  }
}

function envFlagTrue(value: string | undefined): boolean {
  const v = value?.trim().toLowerCase();
  return v === 'true' || v === '1' || v === 'yes';
}

function envFlagFalse(value: string | undefined): boolean {
  const v = value?.trim().toLowerCase();
  return v === 'false' || v === '0';
}

/** Throws if production env enables TLS bypass, mock discovery, or localhost CORS. */
export function productionSecurityViolations(
  env: NodeJS.ProcessEnv = process.env,
): string[] {
  if (!isProductionEnv(env)) return [];

  const violations: string[] = [];
  if (env.DATABASE_SSL === 'false') {
    violations.push('DATABASE_SSL=false is not allowed in production');
  }
  if (envFlagTrue(env.DATABASE_TLS_INSECURE)) {
    violations.push('DATABASE_TLS_INSECURE is not allowed in production');
  }
  if (envFlagTrue(env.RECRUITEE_TLS_INSECURE)) {
    violations.push('RECRUITEE_TLS_INSECURE is not allowed in production');
  }
  if (envFlagTrue(env.SMTP_TLS_INSECURE)) {
    violations.push('SMTP_TLS_INSECURE is not allowed in production');
  }
  if (envFlagFalse(env.NODE_TLS_REJECT_UNAUTHORIZED) || env.NODE_TLS_REJECT_UNAUTHORIZED === '0') {
    violations.push('NODE_TLS_REJECT_UNAUTHORIZED must not be disabled in production');
  }
  const cors = env.CORS_ORIGIN?.trim() ?? '';
  if (cors && isLocalhostOrigin(cors)) {
    violations.push('CORS_ORIGIN must not be localhost in production');
  }
  if ((env.LINKEDIN_DISCOVERY_MODE ?? '').trim().toLowerCase() === 'mock') {
    violations.push('LINKEDIN_DISCOVERY_MODE=mock is not allowed in production');
  }
  return violations;
}

export type IpCidr = { version: 4 | 6; network: bigint; prefix: number };

export function parseIp(ip: string): { version: 4 | 6; value: bigint } | null {
  const trimmed = ip.trim().replace(/^::ffff:/i, '');
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(trimmed)) {
    const parts = trimmed.split('.').map((p) => Number(p));
    if (parts.some((n) => n > 255)) return null;
    const value =
      (BigInt(parts[0]) << 24n) |
      (BigInt(parts[1]) << 16n) |
      (BigInt(parts[2]) << 8n) |
      BigInt(parts[3]);
    return { version: 4, value };
  }
  return null;
}

export function parseCidr(cidr: string): IpCidr | null {
  const raw = cidr.trim();
  if (!raw) return null;
  const [ipPart, prefixPart] = raw.includes('/') ? raw.split('/') : [raw, ''];
  const ip = parseIp(ipPart);
  if (!ip) return null;
  const maxPrefix = ip.version === 4 ? 32 : 128;
  const prefix = prefixPart === '' ? maxPrefix : Number(prefixPart);
  if (!Number.isInteger(prefix) || prefix < 0 || prefix > maxPrefix) return null;
  const mask = prefix === 0 ? 0n : (~0n << BigInt(maxPrefix - prefix)) & ((1n << BigInt(maxPrefix)) - 1n);
  return { version: ip.version, network: ip.value & mask, prefix };
}

export function parseAllowedIpCidrs(raw: string | undefined): IpCidr[] {
  if (!raw?.trim() || raw.trim() === '*') return [];
  return raw
    .split(',')
    .map((part) => parseCidr(part))
    .filter((c): c is IpCidr => c != null);
}

export function ipAllowed(ip: string, cidrs: IpCidr[]): boolean {
  if (cidrs.length === 0) return true;
  const parsed = parseIp(ip);
  if (!parsed) return false;
  return cidrs.some((cidr) => {
    if (cidr.version !== parsed.version) return false;
    const maxPrefix = cidr.version === 4 ? 32 : 128;
    const mask =
      cidr.prefix === 0
        ? 0n
        : (~0n << BigInt(maxPrefix - cidr.prefix)) & ((1n << BigInt(maxPrefix)) - 1n);
    return (parsed.value & mask) === cidr.network;
  });
}

export function clientIpFromRequest(headers: Record<string, unknown>, fallback: string): string {
  const cf = headers['cf-connecting-ip'];
  if (typeof cf === 'string' && cf.trim()) return cf.split(',')[0].trim();
  const forwarded = headers['x-forwarded-for'];
  if (typeof forwarded === 'string' && forwarded.trim()) return forwarded.split(',')[0].trim();
  const real = headers['x-real-ip'];
  if (typeof real === 'string' && real.trim()) return real.trim();
  return fallback;
}
