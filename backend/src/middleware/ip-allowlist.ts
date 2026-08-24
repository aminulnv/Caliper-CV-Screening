import type { FastifyRequest, FastifyReply } from 'fastify';
import {
  clientIpFromRequest,
  ipAllowed,
  parseAllowedIpCidrs,
} from '../config/runtime-security.js';

const cidrs = parseAllowedIpCidrs(process.env.ALLOWED_IP_CIDRS);

export async function requireAllowedIp(req: FastifyRequest, reply: FastifyReply): Promise<void> {
  if (cidrs.length === 0) return;
  const path = (req.url ?? '').split('?')[0];
  if (path === '/health') return;

  const ip = clientIpFromRequest(req.headers as Record<string, unknown>, req.ip);
  if (ipAllowed(ip, cidrs)) return;

  reply.status(403).send({ error: 'Forbidden' });
}
