import { describe, expect, it } from 'vitest'
import {
  corsOrigins,
  ipAllowed,
  isLocalhostOrigin,
  parseAllowedIpCidrs,
  productionSecurityViolations,
  resolvePostgresSsl,
} from '../backend/src/config/runtime-security.ts'

describe('resolvePostgresSsl', () => {
  it('disables TLS for local non-RDS URLs', () => {
    expect(resolvePostgresSsl('postgresql://u:p@localhost:5432/db', { NODE_ENV: 'development' })).toBe(false)
  })

  it('requires cert verification for RDS in production', () => {
    expect(
      resolvePostgresSsl('postgresql://u:p@foo.rds.amazonaws.com:5432/db', { NODE_ENV: 'production' }),
    ).toEqual({ rejectUnauthorized: true })
  })
})

describe('corsOrigins', () => {
  it('keeps localhost origins in development', () => {
    const origins = corsOrigins('http://localhost:5173', { NODE_ENV: 'development' })
    expect(origins).toContain('http://localhost:5173')
    expect(origins).toContain('http://localhost:8080')
  })

  it('uses only the configured origin in production', () => {
    expect(corsOrigins('https://caliper.nextventures.io', { NODE_ENV: 'production' })).toEqual([
      'https://caliper.nextventures.io',
    ])
  })
})

describe('productionSecurityViolations', () => {
  const base = { NODE_ENV: 'production', CORS_ORIGIN: 'https://caliper.nextventures.io' }

  it('is empty when production flags are clean', () => {
    expect(productionSecurityViolations(base)).toEqual([])
  })

  it('rejects TLS bypass and localhost CORS', () => {
    expect(
      productionSecurityViolations({
        ...base,
        DATABASE_SSL: 'false',
        DATABASE_TLS_INSECURE: 'true',
        RECRUITEE_TLS_INSECURE: 'true',
        SMTP_TLS_INSECURE: '1',
        NODE_TLS_REJECT_UNAUTHORIZED: '0',
        CORS_ORIGIN: 'http://localhost:5173',
        LINKEDIN_DISCOVERY_MODE: 'mock',
      }).length,
    ).toBeGreaterThanOrEqual(6)
  })
})

describe('ip allowlist', () => {
  it('allows any IP when no CIDRs are configured', () => {
    expect(ipAllowed('8.8.8.8', [])).toBe(true)
  })

  it('allows addresses inside a CIDR', () => {
    const cidrs = parseAllowedIpCidrs('10.0.0.0/8,192.168.1.10')
    expect(ipAllowed('10.1.2.3', cidrs)).toBe(true)
    expect(ipAllowed('192.168.1.10', cidrs)).toBe(true)
    expect(ipAllowed('8.8.8.8', cidrs)).toBe(false)
  })
})

describe('isLocalhostOrigin', () => {
  it('detects loopback hosts', () => {
    expect(isLocalhostOrigin('http://localhost:5173')).toBe(true)
    expect(isLocalhostOrigin('https://caliper.nextventures.io')).toBe(false)
  })
})
