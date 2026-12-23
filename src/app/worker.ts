import { handleApi, sweepCredits, type ApiEnvironment } from './api-router';
import { handleAgentMcp } from '../assistants/app/agent-mcp';
import { withSecurityHeaders } from '../kit/infrastructure/http/security-headers';
import { protectRequest } from './request-protection';
import type { RequestLimiter } from '../kit/infrastructure/http/request-security';
import { safeError } from '../kit/infrastructure/http/safe-error';
import { recordAgentFetch } from '../usage/infrastructure/agent-fetches';
import { serverAnalyticsFor } from '../usage/infrastructure/analytics-store';
import { createFileBusinessDirectory } from '../setup/infrastructure/business/file-business-directory';
import {
  BUSINESS_INTERNAL_PREFIX,
  entryReportsCsp,
  entryRoute,
  ROBOTS_DISALLOW,
} from '../setup/infrastructure/business/entry-serving';
import {
  businessEditorPage,
  businessManifest,
  unavailablePage,
} from '../setup/infrastructure/business/business-page';
import { requestBusiness } from '../setup/infrastructure/business/entry-catalog';
import type { BusinessDirectory, BusinessEntry } from '../setup/application/business/business-directory';

export interface WorkerEnvironment extends ApiEnvironment {
  ASSETS: { fetch(request: Request): Promise<Response> };
  API_RATE_LIMITER: RequestLimiter;
  /** The agents' server's own, larger allowance: an assistant calls from its company's addresses, many people from one. */
  MCP_RATE_LIMITER: RequestLimiter;
  BUSINESS_BASE_DOMAIN?: string;
}

const notFound = () => new Response('Not found', {
  status: 404,
  headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' },
});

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

/** Answers a request on any entry's host (B89): the route is `entryRoute`'s, read from the entry's agreement. */
async function serveEntry(
  request: Request,
  env: WorkerEnvironment,
  entry: BusinessEntry,
  waitUntil: ((promise: Promise<unknown>) => void) | undefined,
): Promise<Response> {
  const url = new URL(request.url);
  const route = entryRoute(url.pathname, entry);
  if (route.kind === 'not-found') return notFound();

  if (route.kind === 'entry-asset') {
    const assetUrl = new URL(`${BUSINESS_INTERNAL_PREFIX}/${route.file}`, url.origin);
    const res = await env.ASSETS.fetch(new Request(assetUrl, { method: request.method }));
    return res.ok ? res : notFound();
  }

  const guarded = await protectRequest(request, route.kind === 'agent-mcp' ? env.MCP_RATE_LIMITER : env.API_RATE_LIMITER);
  if (guarded) return guarded;
  // The entry's catalog is resolved for the agents' server as for the API: only when it is asked.
  if (route.kind === 'agent-mcp') return handleAgentMcp(request, env, { business: requestBusiness(entry), waitUntil });
  // The entry's catalog is resolved only for an API request, so a profile that fails to resolve never stops its pages.
  if (route.api && url.pathname.startsWith('/api/')) {
    const api = await handleApi(request, env, { business: requestBusiness(entry), waitUntil });
    if (api) return api;
  }

  switch (route.page) {
    case 'built': {
      const assetResponse = await env.ASSETS.fetch(request);
      // Cloudflare Assets html_handling: "auto-trailing-slash" answers 307 for paths missing their trailing slash;
      // upgrade pure trailing-slash redirects on GET/HEAD to 301 so search engines consolidate signals cleanly.
      if (assetResponse.status === 307 && (request.method === 'GET' || request.method === 'HEAD')) {
        const location = assetResponse.headers.get('Location');
        if (location === `${url.pathname}/` || location === `${url.pathname}/${url.search}`) {
          const headers = new Headers(assetResponse.headers);
          headers.set('Location', `${url.pathname}/${url.search}`);
          return new Response(null, { status: 301, headers });
        }
      }
      return assetResponse;
    }
    case 'robots-disallow':
      return new Response(ROBOTS_DISALLOW, {
        status: 200,
        headers: { 'Content-Type': 'text/plain; charset=utf-8' },
      });
    case 'manifest': {
      const raw = await fetchAssetText(env, url.origin, '/manifest.json');
      if (raw === null) return notFound();
      return new Response(businessManifest(raw, entry.studio), {
        status: 200,
        headers: { 'Content-Type': 'application/manifest+json; charset=utf-8', 'Cache-Control': 'no-store' },
      });
    }
    case 'editor-page': {
      // Under Cloudflare html_handling: "auto-trailing-slash", /editor/ is the canonical 200 path
      // (/editor/index.html and /editor.html both redirect to /editor/).
      const rawHtml = await fetchAssetText(env, url.origin, '/editor/');
      if (rawHtml === null) return notFound();
      return new Response(businessEditorPage(rawHtml, entry.studio, entry), {
        status: 200,
        headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' },
      });
    }
    case 'static': {
      // Non-HTML static assets (textures, icons, chunks) pass through; the marketing pages are not this entry's.
      const assetResponse = await env.ASSETS.fetch(request);
      const contentType = assetResponse.headers.get('Content-Type') ?? '';
      if (contentType.toLowerCase().includes('text/html')) return notFound();
      return assetResponse;
    }
  }
}

export default {
  async fetch(request: Request, env: WorkerEnvironment, context?: { waitUntil(promise: Promise<unknown>): void }): Promise<Response> {
    try {
      const url = new URL(request.url);
      const host = request.headers.get('Host') ?? url.host;
      const answer = await directoryFor(env, url.origin).byHost(host);

      let response: Response;
      if (answer.kind === 'entry' && answer.canonicalHost) {
        // One address per page for search engines (B89): a record's other hosts (www) move to its first, path kept.
        const target = new URL(url.pathname + url.search, `https://${answer.canonicalHost}`);
        const method = request.method === 'GET' || request.method === 'HEAD';
        response = new Response(null, { status: method ? 301 : 308, headers: { Location: target.href } });
      } else if (answer.kind === 'unknown') {
        response = notFound();
      } else if (answer.kind === 'unavailable') {
        response = new Response(unavailablePage(answer.name), {
          status: 503,
          headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' },
        });
      } else {
        response = await serveEntry(request, env, answer.entry, context ? promise => context.waitUntil(promise) : undefined);
        // AI assistants and crawlers are counted where the entry has product analytics, once the answer is on its way.
        if (context && answer.entry.agreement.includes('analytics')) {
          context.waitUntil(recordAgentFetch({ request, response, limiter: env.API_RATE_LIMITER, analytics: serverAnalyticsFor(env),
            business: answer.entry.id }).catch(error => console.error(JSON.stringify({ event: 'agent_fetch_count_failed', error: safeError(error) }))));
        }
      }

      return withSecurityHeaders(response, { reportCsp: answer.kind === 'entry' && entryReportsCsp(answer.entry) });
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
