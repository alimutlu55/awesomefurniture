import { Readable } from 'node:stream';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { loadEnv, type Plugin } from 'vite';
import { handleApi, type ApiEnvironment } from '../src/app/api-router.ts';
import { handleAgentMcp } from '../src/assistants/app/agent-mcp.ts';
import { AGENT_MCP_PATH, entryRoute } from '../src/setup/infrastructure/business/entry-serving.ts';
import { requestBusiness } from '../src/setup/infrastructure/business/entry-catalog.ts';
import { devSourceDirs, resolveDevBusinessHost } from './business-directory.ts';

export interface DesignImageMiddlewareOptions {
  /** The project root: the hosts are looked up in its `devSourceDirs`. */
  readonly root: () => string;
  /** The server environment the API runs with (read once the Vite config is resolved). */
  readonly environment: () => ApiEnvironment;
  /** The API to call; `handleApi` unless a check passes its own. */
  readonly api?: typeof handleApi;
}

/**
 * The dev and preview servers' `/api/*` middleware (B90): looks the host up as the dev middleware does (B89), refuses
 * (404) what `entryRoute` does not send to the API, and calls the API with the entry and its catalog, as the Worker does.
 * `/mcp` is the agents' server, on every entry. Any other path outside `/api/` goes to `next()`.
 */
export function designImageMiddleware({ root, environment, api = handleApi }: DesignImageMiddlewareOptions) {
  return async function middleware(req: IncomingMessage, res: ServerResponse, next: () => void) {
    const path = new URL(req.url ?? '/', 'http://local.test').pathname;
    if (!path.startsWith('/api/') && path !== AGENT_MCP_PATH) { next(); return; }
    const controller = new AbortController();
    const abort = () => { if (!res.writableEnded) controller.abort(); };
    res.on('close', abort);
    try {
      // The host's entry, looked up as the dev middleware does (B89), and its catalog, as the Worker passes them (B90).
      const { answer } = await resolveDevBusinessHost(req.headers.host ?? '', devSourceDirs(root()));
      const route = answer.kind === 'entry' ? entryRoute(path, answer.entry) : null;
      if (answer.kind !== 'entry' || !(route?.kind === 'agent-mcp' || (route?.kind === 'guarded' && route.api))) {
        res.statusCode = 404; res.setHeader('Content-Type', 'text/plain; charset=utf-8'); res.end('Not found'); return;
      }
      const business = requestBusiness(answer.entry);
      const method = req.method ?? 'GET', headers = new Headers();
      for (const [key, value] of Object.entries(req.headers)) {
        if (value !== undefined) headers.set(key, Array.isArray(value) ? value.join(', ') : value);
      }
      const init: RequestInit & { duplex: 'half' } = { method, headers, signal: controller.signal, duplex: 'half' };
      if (method !== 'GET' && method !== 'HEAD') init.body = Readable.toWeb(req) as ReadableStream<Uint8Array>;
      const request = new Request(`http://${req.headers.host ?? 'localhost'}${req.url}`, init);
      const result = route.kind === 'agent-mcp' ? await handleAgentMcp(request, environment(), { business, allowTest: true })
        : await api(request, environment(), { business, allowTest: true });
      if (!result) { next(); return; }
      res.statusCode = result.status;
      result.headers.forEach((value, key) => res.setHeader(key, value));
      if (result.status >= 300 && result.status < 400) { res.end(); return; }
      res.end(Buffer.from(await result.arrayBuffer()));
    } catch {
      if (!res.writableEnded) {
        res.statusCode = 500; res.setHeader('Content-Type', 'application/json');
        res.end(JSON.stringify({ error: { code: 'SERVER_ERROR', message: 'The image service is unavailable.' } }));
      }
    } finally { res.off('close', abort); }
  };
}

/** The same `/api` handlers run in Vite dev/preview and in the deployed Worker. Only server code reads these keys.
 * Without SUPABASE_SECRET_KEY, credits run in test mode: kept in memory, paid with a pretend checkout. */
export function designImageDev(): Plugin {
  let environment: Omit<ApiEnvironment, 'AI_RATE_LIMITER'> = {};
  let root = process.cwd();
  let windowEnd = 0, count = 0;
  const limiter = { async limit() {
    if (Date.now() > windowEnd) { count = 0; windowEnd = Date.now() + 60_000; }
    return { success: ++count <= 3 };
  } };
  const middleware = designImageMiddleware({ root: () => root, environment: () => ({ ...environment, AI_RATE_LIMITER: limiter }) });
  return {
    name: 'design-image-api',
    configResolved(config) {
      root = config.root;
      const files = loadEnv(config.mode, config.envDir, ['GEMINI_', 'LOG_', 'AI_', 'CREDITS_', 'SUPABASE_', 'STRIPE_']);
      const read = (name: string) => process.env[name] || files[name];
      environment = {
        GEMINI_API_KEY: read('GEMINI_API_KEY'), LOG_LEVEL: read('LOG_LEVEL'), AI_MOCK_DELAY_MS: read('AI_MOCK_DELAY_MS'),
        SUPABASE_URL: read('SUPABASE_URL'), SUPABASE_SECRET_KEY: read('SUPABASE_SECRET_KEY'),
        STRIPE_SECRET_KEY: read('STRIPE_SECRET_KEY'), STRIPE_WEBHOOK_SECRET: read('STRIPE_WEBHOOK_SECRET'),
        CREDITS_MODE: read('CREDITS_MODE') || (read('SUPABASE_SECRET_KEY') ? 'live' : 'test'),
        CREDITS_REQUIRE_ACCOUNT: read('CREDITS_REQUIRE_ACCOUNT'),
      };
    },
    configureServer(server) { server.middlewares.use((req, res, next) => { void middleware(req, res, next); }); },
    configurePreviewServer(server) { server.middlewares.use((req, res, next) => { void middleware(req, res, next); }); },
  };
}
