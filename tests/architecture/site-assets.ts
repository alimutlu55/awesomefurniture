import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { buildBusinessDirectory } from '../../scripts/business-directory';

/** The repository's own built `_businesses/` files (furnidraw's record, its hosts and the development mapping), as a
 * production build writes them, keyed by their path under the site. */
async function builtSiteFiles(): Promise<ReadonlyMap<string, string>> {
  const out = mkdtempSync(join(tmpdir(), 'furnidraw-site-assets-'));
  try {
    const index = await buildBusinessDirectory({ sourceDirs: [resolve('businesses')], outputDir: out, production: true });
    const files = new Map<string, string>([['/_businesses/index.json', readFileSync(join(out, '_businesses/index.json'), 'utf8')]]);
    for (const record of index.businesses) {
      files.set(`/_businesses/${record.profile}`, readFileSync(join(out, '_businesses', record.profile), 'utf8'));
    }
    return files;
  } finally {
    rmSync(out, { recursive: true, force: true });
  }
}

const SITE_FILES = await builtSiteFiles();

/**
 * A fake ASSETS binding for Worker tests on furnidraw.com (B89): every host is looked up in the built index, so the
 * binding serves the real `_businesses/index.json` and profiles, and passes every other request to `fetch`.
 */
export function siteAssets(fetch: (request: Request) => Promise<Response>): { fetch(request: Request): Promise<Response> } {
  return {
    async fetch(request: Request) {
      const file = SITE_FILES.get(new URL(request.url).pathname);
      return file === undefined ? fetch(request) : new Response(file, { headers: { 'Content-Type': 'application/json' } });
    },
  };
}
