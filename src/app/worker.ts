import { handleApi, sweepCredits, type ApiEnvironment } from './api-router';
import { withSecurityHeaders } from '../infrastructure/http/security-headers';
import { protectRequest, type RequestLimiter } from '../infrastructure/http/request-security';
import { safeError } from '../infrastructure/http/safe-error';
import {
  BUSINESS_ASSETS_PREFIX,
  createFileBusinessDirectory,
} from '../infrastructure/business/file-business-directory';
import {
  businessEditorPage,
  businessManifest,
  readPageStudio,
  unavailablePage,
} from '../infrastructure/business/business-page';
import type { BusinessEntry } from '../application/business/business-directory';

export interface WorkerEnvironment extends ApiEnvironment {
  ASSETS: { fetch(request: Request): Promise<Response> };
  API_RATE_LIMITER: RequestLimiter;
  BUSINESS_BASE_DOMAIN?: string;
}

const BUSINESS_INTERNAL_PREFIX = '/_businesses';
const ROBOTS_DISALLOW = 'User-agent: *\nDisallow: /\n';

const notFound = () => new Response('Not found', {
  status: 404,
  headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' },
});

function isInternalBusinessPath(pathname: string): boolean {
  return pathname === BUSINESS_INTERNAL_PREFIX
    || pathname.startsWith(`${BUSINESS_INTERNAL_PREFIX}/`)
    || pathname === '/business-assets'
    || pathname.startsWith(BUSINESS_ASSETS_PREFIX);
}

function safeAssetRelativePath(pathname: string): string | null {
  let decoded: string;
  try { decoded = decodeURIComponent(pathname.slice(BUSINESS_ASSETS_PREFIX.length)); } catch { return null; }
  if (!decoded || decoded.startsWith('/') || decoded.includes('\\')) return null;
  const parts = decoded.split('/');
  if (parts.some(part => !part || part === '.' || part === '..')) return null;
  return parts.join('/');
}

async function fetchAssetText(env: WorkerEnvironment, origin: string, assetPath: string): Promise<string | null> {
  const res = await env.ASSETS.fetch(new Request(new URL(assetPath, origin)));
  if (!res.ok) return null;
  return res.text();
}

async function handleBusinessRequest(
  request: Request,
  env: WorkerEnvironment,
  business: BusinessEntry,
): Promise<Response> {
  const url = new URL(request.url);
  const path = url.pathname;

  if (path === '/api' || path.startsWith('/api/')) return notFound();
  if (path === BUSINESS_INTERNAL_PREFIX || path.startsWith(`${BUSINESS_INTERNAL_PREFIX}/`)) return notFound();

  const guarded = await protectRequest(request, env.API_RATE_LIMITER);
  if (guarded) return guarded;

  if (path === '/robots.txt') {
    return new Response(ROBOTS_DISALLOW, {
      status: 200,
      headers: { 'Content-Type': 'text/plain; charset=utf-8' },
    });
  }

  if (path === '/manifest.json') {
    const raw = await fetchAssetText(env, url.origin, '/manifest.json');
    if (raw === null) return notFound();
    const studio = readPageStudio(business.profile, business.assets);
    return new Response(businessManifest(raw, studio), {
      status: 200,
      headers: { 'Content-Type': 'application/manifest+json; charset=utf-8', 'Cache-Control': 'no-store' },
    });
  }

  if (path.startsWith(BUSINESS_ASSETS_PREFIX)) {
    const rel = safeAssetRelativePath(path);
    if (!rel) return notFound();
    const assetUrl = new URL(`${BUSINESS_INTERNAL_PREFIX}/${business.id}/assets/${rel}`, url.origin);
    const res = await env.ASSETS.fetch(new Request(assetUrl, { method: request.method }));
    return res.ok ? res : notFound();
  }

  if (path === '/' || path === '/editor' || path === '/editor/' || path === '/editor.html') {
    const rawHtml = await fetchAssetText(env, url.origin, '/editor/index.html')
      ?? await fetchAssetText(env, url.origin, '/editor.html');
    if (rawHtml === null) return notFound();
    const studio = readPageStudio(business.profile, business.assets);
    return new Response(businessEditorPage(rawHtml, studio, business), {
      status: 200,
      headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' },
    });
  }

  // Non-HTML static assets (textures, icons, chunks) pass through; marketing HTML pages do not exist here.
  const assetResponse = await env.ASSETS.fetch(request);
  const contentType = assetResponse.headers.get('Content-Type') ?? '';
  if (contentType.toLowerCase().includes('text/html')) return notFound();
  return assetResponse;
}

export default {
  async fetch(request: Request, env: WorkerEnvironment, context?: { waitUntil(promise: Promise<unknown>): void }): Promise<Response> {
    try {
      const url = new URL(request.url);
      const host = request.headers.get('Host') ?? url.host;
      const directory = createFileBusinessDirectory({
        baseDomain: env.BUSINESS_BASE_DOMAIN ?? '',
        read: path => fetchAssetText(env, url.origin, `${BUSINESS_INTERNAL_PREFIX}/${path}`),
      });
      const answer = await directory.byHost(host);

      let response: Response;
      if (answer.kind === 'unknown') {
        response = notFound();
      } else if (answer.kind === 'unavailable') {
        response = new Response(unavailablePage(answer.name), {
          status: 503,
          headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' },
        });
      } else if (answer.kind === 'business') {
        response = await handleBusinessRequest(request, env, answer.business);
      } else if (isInternalBusinessPath(url.pathname)) {
        response = notFound();
      } else {
        response = await protectRequest(request, env.API_RATE_LIMITER)
          ?? await handleApi(request, env, { waitUntil: context ? promise => context.waitUntil(promise) : undefined })
          ?? await env.ASSETS.fetch(request);
      }

      return withSecurityHeaders(response);
    } catch (error) {
      const requestId = crypto.randomUUID();
      console.error(JSON.stringify({ event: 'worker_request_failed', requestId, error: safeError(error) }));
      return withSecurityHeaders(Response.json({ error: { code: 'SERVER_ERROR', message: 'Please try again later.', reason: requestId } },
        { status: 500, headers: { 'Cache-Control': 'no-store', 'X-Request-ID': requestId } }));
    }
  },
  async scheduled(_controller: unknown, env: WorkerEnvironment, context: { waitUntil(promise: Promise<unknown>): void }) {
    context.waitUntil(sweepCredits(env));
  },
};
