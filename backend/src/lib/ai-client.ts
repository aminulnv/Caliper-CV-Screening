import Anthropic from '@anthropic-ai/sdk';
import OpenAI from 'openai';
import { devTlsInsecureEnabled, outboundFetch } from './outbound-fetch.js';

// SDK Fetch types differ slightly from DOM fetch; cast is safe for our wrapper.
const tlsAwareFetch = outboundFetch as Anthropic['fetch'];

const DEFAULT_AI_TIMEOUT_MS = 120_000;

function aiRequestTimeoutMs(env: NodeJS.ProcessEnv = process.env): number {
  const raw = Number(env.AI_REQUEST_TIMEOUT_MS);
  return Number.isFinite(raw) && raw > 0 ? raw : DEFAULT_AI_TIMEOUT_MS;
}

export function createAnthropicClient(apiKey: string): Anthropic {
  const timeout = aiRequestTimeoutMs();
  if (devTlsInsecureEnabled()) {
    return new Anthropic({ apiKey, timeout, maxRetries: 1, fetch: tlsAwareFetch as never });
  }
  return new Anthropic({ apiKey, timeout, maxRetries: 1 });
}

export function createOpenAIClient(apiKey: string): OpenAI {
  const timeout = aiRequestTimeoutMs();
  if (devTlsInsecureEnabled()) {
    return new OpenAI({ apiKey, timeout, maxRetries: 1, fetch: tlsAwareFetch as never });
  }
  return new OpenAI({ apiKey, timeout, maxRetries: 1 });
}
