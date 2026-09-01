import https from 'node:https';
import { isProductionEnv } from '../config/runtime-security.js';

let tlsInsecureAgent: https.Agent | undefined;

function envFlagTrue(value: string | undefined): boolean {
  const v = value?.trim().toLowerCase();
  return v === 'true' || v === '1' || v === 'yes';
}

/** Dev-only escape hatch when corporate SSL inspection breaks outbound HTTPS. */
export function devTlsInsecureEnabled(env: NodeJS.ProcessEnv = process.env): boolean {
  if (isProductionEnv(env)) return false;
  return envFlagTrue(env.RECRUITEE_TLS_INSECURE) || envFlagTrue(env.OUTBOUND_TLS_INSECURE);
}

/** @deprecated Use devTlsInsecureEnabled — kept for Recruitee call sites. */
export function recruiteeTlsInsecureEnabled(env: NodeJS.ProcessEnv = process.env): boolean {
  return devTlsInsecureEnabled(env);
}

function tlsInsecureAgentInstance(): https.Agent {
  if (!tlsInsecureAgent) {
    tlsInsecureAgent = new https.Agent({ rejectUnauthorized: false });
  }
  return tlsInsecureAgent;
}

function normalizeHeaders(headers?: HeadersInit): Record<string, string> | undefined {
  if (!headers) return undefined;
  if (headers instanceof Headers) {
    const out: Record<string, string> = {};
    headers.forEach((value, key) => { out[key] = value; });
    return out;
  }
  if (Array.isArray(headers)) {
    return Object.fromEntries(headers);
  }
  return headers;
}

type OutboundResponse = {
  ok: boolean;
  status: number;
  headers: Headers;
  text: () => Promise<string>;
  json: () => Promise<unknown>;
  arrayBuffer: () => Promise<ArrayBuffer>;
};

function nodeHeadersToFetchHeaders(raw: NodeJS.Dict<string | string[]> | undefined): Headers {
  const headers = new Headers();
  if (!raw) return headers;
  for (const [key, value] of Object.entries(raw)) {
    if (value == null) continue;
    if (Array.isArray(value)) {
      for (const item of value) headers.append(key, item);
    } else {
      headers.set(key, value);
    }
  }
  return headers;
}

function writeRequestBody(
  req: import('node:http').ClientRequest,
  body: RequestInit['body'],
): void {
  if (body == null) return;
  if (typeof body === 'string') {
    req.write(body);
    return;
  }
  if (Buffer.isBuffer(body)) {
    req.write(body);
    return;
  }
  if (body instanceof Uint8Array) {
    req.write(Buffer.from(body));
    return;
  }
  if (typeof body === 'object' && 'arrayBuffer' in body && typeof body.arrayBuffer === 'function') {
    void body.arrayBuffer().then((ab) => {
      req.write(Buffer.from(ab));
      req.end();
    });
    return;
  }
}

/** HTTPS via node:https when native fetch cannot honor rejectUnauthorized. */
function httpsOutboundFetch(url: string | URL, init?: RequestInit): Promise<OutboundResponse> {
  const parsed = typeof url === 'string' ? new URL(url) : url;
  const method = init?.method ?? 'GET';
  const headers = normalizeHeaders(init?.headers);
  const body = init?.body;
  const bodyIsStream = body != null
    && typeof body === 'object'
    && 'arrayBuffer' in body
    && typeof (body as Blob).arrayBuffer === 'function';

  return new Promise((resolve, reject) => {
    const req = https.request(
      {
        protocol: parsed.protocol,
        hostname: parsed.hostname,
        port: parsed.port || 443,
        path: `${parsed.pathname}${parsed.search}`,
        method,
        headers,
        agent: tlsInsecureAgentInstance(),
      },
      (res) => {
        const chunks: Buffer[] = [];
        res.on('data', (chunk) => chunks.push(Buffer.from(chunk)));
        res.on('end', () => {
          const responseBody = Buffer.concat(chunks);
          const status = res.statusCode ?? 0;
          const fetchHeaders = nodeHeadersToFetchHeaders(res.headers);
          resolve({
            ok: status >= 200 && status < 300,
            status,
            headers: fetchHeaders,
            text: async () => responseBody.toString('utf8'),
            json: async () => JSON.parse(responseBody.toString('utf8')) as unknown,
            arrayBuffer: async () => {
              const ab = new ArrayBuffer(responseBody.byteLength);
              new Uint8Array(ab).set(responseBody);
              return ab;
            },
          });
        });
      },
    );

    const signal = init?.signal;
    if (signal) {
      if (signal.aborted) {
        req.destroy();
        reject(new DOMException('The operation was aborted.', 'AbortError'));
        return;
      }
      signal.addEventListener('abort', () => {
        req.destroy();
        reject(new DOMException('The operation was aborted.', 'AbortError'));
      }, { once: true });
    }

    req.on('error', reject);

    if (bodyIsStream) {
      writeRequestBody(req, body);
      return;
    }

    writeRequestBody(req, body);
    req.end();
  });
}

/** Outbound HTTPS fetch with optional dev TLS bypass. */
export function outboundFetch(
  url: string | URL,
  init?: RequestInit,
): Promise<Response> {
  if (devTlsInsecureEnabled()) {
    return httpsOutboundFetch(url, init) as unknown as Promise<Response>;
  }
  return fetch(url, init);
}

/** Pass to Anthropic/OpenAI SDK clients on corporate VPNs during local dev. */
export function aiSdkFetchOptions(): { fetch: typeof fetch } | undefined {
  if (!devTlsInsecureEnabled()) return undefined;
  return { fetch: outboundFetch as typeof fetch };
}

export function formatOutboundFetchError(err: unknown, context = 'external service'): string {
  const message = err instanceof Error ? err.message : String(err);
  const causeMessage =
    err instanceof Error && err.cause instanceof Error ? err.cause.message : '';
  const combined = `${message} ${causeMessage}`.toLowerCase();

  if (
    combined.includes('self-signed')
    || combined.includes('certificate')
    || combined.includes('unable to verify')
  ) {
    return devTlsInsecureEnabled()
      ? `Could not reach ${context} (TLS error persists even with RECRUITEE_TLS_INSECURE). Check VPN and API credentials.`
      : `Could not reach ${context} (TLS certificate issue). If you are on a corporate VPN, set RECRUITEE_TLS_INSECURE=true in backend/.env for local dev, or configure NODE_EXTRA_CA_CERTS with your corporate root CA.`;
  }

  if (combined.includes('connection error') || combined.includes('connect timeout')) {
    return `Could not reach ${context}. Check your network, VPN, and API key in Settings.`;
  }

  if (combined.includes('abort') || combined.includes('timeout')) {
    return `${context} request timed out. Try again in a moment.`;
  }

  if (message.startsWith('Recruitee API error')) return message;
  if (message === 'fetch failed' && causeMessage) return causeMessage;

  return message || `${context} request failed`;
}
