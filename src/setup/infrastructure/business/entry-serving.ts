import type { BusinessEntry } from '../../application/business/business-directory';
import type { FeatureKey } from '../../domain/features/feature-registry';
import { BUSINESS_ASSETS_PREFIX, businessAssetRelativePath } from './file-business-directory';

/** Where the build publishes the directory (`dist/_businesses/`): never served on any host. */
export const BUSINESS_INTERNAL_PREFIX = '/_businesses';
/** The robots.txt of an entry without the marketing site: nothing is indexed. */
export const ROBOTS_DISALLOW = 'User-agent: *\nDisallow: /\n';

/** The agents' MCP server (`src/assistants/app/agent-mcp.ts`): the same address on every entry's host. */
export const AGENT_MCP_PATH = '/mcp';

/** What an entry answers once the request has passed `protectRequest`, when the API has not answered it. */
export type EntryPage =
  /** The built files as they are: the entry agrees `marketing-site`, so the pages, robots, sitemap, llms and manifest
   * the build made are its own (B86). */
  | 'built'
  | 'robots-disallow'
  /** The built manifest, renamed for the entry (`businessManifest`). */
  | 'manifest'
  /** The built editor page, rewritten for the entry (`businessEditorPage`). */
  | 'editor-page'
  /** A built file that is not HTML; any HTML answers 404. */
  | 'static';

/** How a request on an entry's host is answered (B89): the same for every entry, read from its agreement. */
export type EntryRoute =
  | { readonly kind: 'not-found' }
  /** One of the entry's own asset files, under the published directory (`<id>/assets/<rel>`); 404 when absent. */
  | { readonly kind: 'entry-asset'; readonly file: string }
  /** Run `protectRequest`; then the agents' MCP server, with the entry's catalog. */
  | { readonly kind: 'agent-mcp' }
  /** Run `protectRequest`; then, when `api`, the API; then `page`. */
  | { readonly kind: 'guarded'; readonly api: boolean; readonly page: EntryPage };

const EDITOR_PATHS: ReadonlySet<string> = new Set(['/', '/editor', '/editor/', '/editor.html']);

const agrees = (entry: BusinessEntry, key: FeatureKey) => entry.agreement.includes(key);

function within(path: string, prefix: string): boolean {
  return path === prefix || path.startsWith(`${prefix}/`);
}

/**
 * The one serving rule for every host's entry (B89), read by the Worker and the dev server alike; they only adapt the
 * request and the response. Nothing here compares the entry's id:
 * - `/_businesses*` → 404; `/business-assets/*` from the entry's own assets (404 when it has none);
 * - `/mcp` → the agents' MCP server on every entry: its tools answer from the entry's catalog and features, as the page's
 *   `window` functions do, and need no account;
 * - `account` agreed: `/api/*` through the API, and the CSP reports (the Worker's). Not agreed: `/api*` → 404;
 * - `marketing-site` agreed: the built pages, robots, sitemap, llms and manifest as built. Not agreed: `/llms.txt` and
 *   `/sitemap.xml` → 404, robots disallows, the manifest and the editor page (at `/` and the editor paths) are
 *   rewritten for the entry, and any other HTML → 404.
 */
export function entryRoute(path: string, entry: BusinessEntry): EntryRoute {
  if (within(path, BUSINESS_INTERNAL_PREFIX)) return { kind: 'not-found' };
  if (path === BUSINESS_ASSETS_PREFIX.slice(0, -1)) return { kind: 'not-found' };
  if (path.startsWith(BUSINESS_ASSETS_PREFIX)) {
    const rel = businessAssetRelativePath(path);
    return rel ? { kind: 'entry-asset', file: `${entry.id}/assets/${rel}` } : { kind: 'not-found' };
  }

  if (path === AGENT_MCP_PATH) return { kind: 'agent-mcp' };

  const account = agrees(entry, 'account');
  const marketing = agrees(entry, 'marketing-site');
  if (!account && within(path, '/api')) return { kind: 'not-found' };
  if (!marketing && (path === '/llms.txt' || path === '/sitemap.xml')) return { kind: 'not-found' };

  return { kind: 'guarded', api: account, page: marketing ? 'built' : unsitedPage(path) };
}

/** What an entry without the marketing site answers for `path`. */
function unsitedPage(path: string): EntryPage {
  if (path === '/robots.txt') return 'robots-disallow';
  if (path === '/manifest.json') return 'manifest';
  // Under Cloudflare html_handling: "auto-trailing-slash", /editor/ is the canonical 200 path.
  if (EDITOR_PATHS.has(path)) return 'editor-page';
  return 'static';
}

/** Whether an entry's CSP reports to `/api/security/csp-report`: only where `/api/*` is served (`account`). */
export function entryReportsCsp(entry: BusinessEntry): boolean {
  return agrees(entry, 'account');
}
