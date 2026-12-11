import { handleApi, sweepCredits, type ApiEnvironment } from './api-router';
import { withSecurityHeaders } from '../infrastructure/http/security-headers';
import { protectRequest, type RequestLimiter } from '../infrastructure/http/request-security';
import { safeError } from '../infrastructure/http/safe-error';
import {
  BUSINESS_ASSETS_PREFIX,
  businessAssetRelativePath,
  createFileBusinessDirectory,
} from '../infrastructure/business/file-business-directory';
import {
  businessEditorPage,
  businessManifest,
  unavailablePage,
} from '../infrastructure/business/business-page';
import type { BusinessDirectory, BusinessEntry } from '../application/business/business-directory';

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

async function fetchAssetText(env: WorkerEnvironment, origin: string, assetPath: string): Promise<string | null> {
  const res = await env.ASSETS.fetch(new Request(new URL(assetPath, origin)));
  if (!res.ok) return null;
  return res.text();
}

/** One directory per ASSETS binding (B89): an isolate reads the index, and each profile, once. */
const directories = new WeakMap<WorkerEnvironment['ASSETS'], BusinessDirectory>();

function directoryFor(env: WorkerEnvironment, origin: string): BusinessDirectory {
  let directory = directories.get(env.ASSETS);
  if (!directory) {
    directory = createFileBusinessDirectory({
      baseDomain: env.BUSINESS_BASE_DOMAIN ?? '',
      read: path => fetchAssetText(env, origin, `${BUSINESS_INTERNAL_PREFIX}/${path}`),
    });
    directories.set(env.ASSETS, directory);
  }
  return directory;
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
  if (path === '/llms.txt' || path === '/sitemap.xml') return notFound();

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
    return new Response(businessManifest(raw, business.studio), {
      status: 200,
      headers: { 'Content-Type': 'application/manifest+json; charset=utf-8', 'Cache-Control': 'no-store' },
    });
  }

  if (path.startsWith(BUSINESS_ASSETS_PREFIX)) {
    const rel = businessAssetRelativePath(path);
    if (!rel) return notFound();
    const assetUrl = new URL(`${BUSINESS_INTERNAL_PREFIX}/${business.id}/assets/${rel}`, url.origin);
    const res = await env.ASSETS.fetch(new Request(assetUrl, { method: request.method }));
    return res.ok ? res : notFound();
  }

  if (path === '/' || path === '/editor' || path === '/editor/' || path === '/editor.html') {
    // Under Cloudflare html_handling: "auto-trailing-slash", /editor/ is the canonical 200 path
    // (/editor/index.html and /editor.html both redirect to /editor/).
    const rawHtml = await fetchAssetText(env, url.origin, '/editor/');
    if (rawHtml === null) return notFound();
    return new Response(businessEditorPage(rawHtml, business.studio, business), {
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
      const answer = await directoryFor(env, url.origin).byHost(host);

      let response: Response;
      if (answer.kind === 'unknown') {
        response = notFound();
      } else if (answer.kind === 'unavailable') {
        response = new Response(unavailablePage(answer.name), {
          status: 503,
          headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' },
        });
      } else if (!answer.entry.agreement.includes('marketing-site')) {
        response = await handleBusinessRequest(request, env, answer.entry);
      } else if (isInternalBusinessPath(url.pathname)) {
        response = notFound();
      } else {
        response = await protectRequest(request, env.API_RATE_LIMITER)
          ?? await handleApi(request, env, { waitUntil: context ? promise => context.waitUntil(promise) : undefined })
          ?? await env.ASSETS.fetch(request);
      }

      return withSecurityHeaders(response, { reportCsp: answer.kind === 'entry' && answer.entry.agreement.includes('account') });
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
