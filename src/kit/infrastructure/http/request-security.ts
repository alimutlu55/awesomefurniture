import { AGENT_MCP_PATH } from '../../../setup/infrastructure/business/entry-serving';
import { readBoundedText, RequestBodyError } from './request-body';

export interface RequestLimiter { limit(options: { key: string }): Promise<{ success: boolean }> }

/** Deliberately narrow: public /.well-known resources remain available. The build also rejects these files. */
export function sensitivePath(pathname: string): boolean {
  let path: string;
  try { path = decodeURIComponent(pathname).toLowerCase(); } catch { return true; }
  return /(?:^|\/)\.(?:env(?:[./-]|$)|git(?:[/-]|$)|aws(?:\/|$)|npmrc$|git-credentials$)/.test(path)
    || /(?:^|\/)(?:terraform\.tfstate(?:\..*)?|service[_-]?account(?:key)?\.json|gcp-credentials\.json)$/.test(path);
}

export async function protectRequest(request: Request, limiter: RequestLimiter): Promise<Response | null> {
  const path = new URL(request.url).pathname;
  if (sensitivePath(path)) return new Response(null, { status: 404 });
  const mcp = path === AGENT_MCP_PATH;
  if (!path.startsWith('/api/') && !mcp) return null;
  // Stripe retries signed server-to-server events; never subject it to browser challenges or visitor quotas.
  if (path === '/api/payments/stripe/webhook') return null;
  // Analytics batches have their own allowance, so a busy tab never uses up what saving and paying need.
  // The agents' server builds a design on each call: its own allowance (MCP_RATE_LIMITER), so assistants never use up a
  // person's, and larger, as everyone who uses one assistant may call from the same address.
  const key = (path === '/api/analytics' ? 'analytics:ip:' : mcp ? 'mcp:ip:' : 'api:ip:') + (request.headers.get('CF-Connecting-IP') ?? 'unknown');
  if (!(await limiter.limit({ key })).success) {
    return Response.json({ error: { code: 'RATE_LIMITED', message: 'Too many requests. Please try again in a minute.' } },
      { status: 429, headers: { 'Retry-After': '60', 'Cache-Control': 'no-store' } });
  }
  if (path !== '/api/security/csp-report') return null;
  if (request.method !== 'POST') return new Response(null, { status: 405, headers: { Allow: 'POST' } });
  try {
    const report = JSON.parse(await readBoundedText(request, 16 * 1024)) as Record<string, unknown>;
    const body = report['csp-report'] as Record<string, unknown> | undefined;
    const directive = body?.['effective-directive'];
    if (typeof directive === 'string' && /^[a-z-]{1,48}$/.test(directive)) {
      // Reports are untrusted and may contain full URLs, tokens and private documents. Keep only a directive.
      console.info(JSON.stringify({ event: 'security_csp_violation', directive }));
    }
    return new Response(null, { status: 204, headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    return new Response(null, { status: error instanceof RequestBodyError ? error.status : 400 });
  }
}
