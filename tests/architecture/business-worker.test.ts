import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { extname, join, resolve } from 'node:path';
import worker, { type WorkerEnvironment } from '../../src/app/worker';
import { buildBusinessDirectory } from '../../scripts/business-directory';
import {
  businessEditorPage,
  businessManifest,
  pageEntryScript,
  withPageEntry,
} from '../../src/infrastructure/business/business-page';
import { withSecurityHeaders } from '../../src/infrastructure/http/security-headers';
import { marketingSitePageEntry } from '../../scripts/business-directory';

/** The marketing-site entry every built page carries (B86), and the source editor.html as the build writes it. */
const siteEntry = await marketingSitePageEntry([resolve('businesses')]);
const builtEditorHtml = () => withPageEntry(readFileSync(resolve('editor.html'), 'utf8'), siteEntry);
const pageEntries = (html: string) => [...html.matchAll(/<script type="application\/json" id="fd-business">([\s\S]*?)<\/script>/g)]
  .map(match => JSON.parse(match[1]!) as { id: string; profile: string });

const MIME: Readonly<Record<string, string>> = {
  '.html': 'text/html; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.txt': 'text/plain; charset=utf-8',
};

function createFakeEnv(businessesDir: string): WorkerEnvironment {
  const editorHtml = builtEditorHtml();
  const manifestJson = readFileSync(resolve('public/manifest.json'), 'utf8');
  const marketingHome = '<!doctype html><html><head><title>FurniDraw</title></head><body>Marketing Home</body></html>';
  const marketingGuide = '<!doctype html><html><head><title>Guide</title></head><body>Guide</body></html>';
  const publicRobots = 'User-agent: *\nAllow: /\nDisallow: /api/\nSitemap: https://furnidraw.com/sitemap.xml\n';

  return {
    BUSINESS_BASE_DOMAIN: 'studio.furnidraw.com',
    API_RATE_LIMITER: { limit: async () => ({ success: true }) },
    AI_RATE_LIMITER: { limit: async () => ({ success: true }) },
    ASSETS: {
      async fetch(request: Request): Promise<Response> {
        const path = new URL(request.url).pathname;
        if (path === '/') return new Response(marketingHome, { status: 200, headers: { 'Content-Type': 'text/html; charset=utf-8' } });
        if (path === '/guides/') return new Response(marketingGuide, { status: 200, headers: { 'Content-Type': 'text/html; charset=utf-8' } });
        // Match Cloudflare html_handling: "auto-trailing-slash": /editor/ is canonical 200,
        // while /editor/index.html and /editor.html redirect to /editor/.
        if (path === '/editor/') {
          return new Response(editorHtml, { status: 200, headers: { 'Content-Type': 'text/html; charset=utf-8' } });
        }
        if (path === '/editor/index.html' || path === '/editor.html') {
          return new Response(null, { status: 307, headers: { Location: '/editor/' } });
        }
        if (path === '/manifest.json') {
          return new Response(manifestJson, { status: 200, headers: { 'Content-Type': 'application/manifest+json; charset=utf-8' } });
        }
        if (path === '/robots.txt') {
          return new Response(publicRobots, { status: 200, headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
        }
        if (path === '/assets/chunk.js') {
          return new Response('console.log(1);', { status: 200, headers: { 'Content-Type': 'text/javascript; charset=utf-8' } });
        }
        if (path.startsWith('/_businesses/')) {
          const file = resolve(businessesDir, path.slice(1));
          if (file.startsWith(businessesDir + '/') && existsSync(file)) {
            const bytes = readFileSync(file);
            return new Response(bytes, { status: 200, headers: { 'Content-Type': MIME[extname(file)] ?? 'application/octet-stream' } });
          }
        }
        return new Response('Not found', { status: 404 });
      },
    },
  };
}

test('businessEditorPage rewrites editor.html literally (including $ sequences) and throws if any target is missing', () => {
  const editorHtml = existsSync(resolve('dist/editor/index.html'))
    ? readFileSync(resolve('dist/editor/index.html'), 'utf8')
    : builtEditorHtml();
  const rawProfile = readFileSync(resolve('tests/fixtures/businesses/joinery.json'), 'utf8');
  const studio = {
    name: 'Atelier du Bois',
    logo: '/business-assets/studio/atelier-du-bois.png',
    accent: '#315d49',
  };
  const out = businessEditorPage(editorHtml, studio, {
    id: 'joinery',
    agreement: ['studio'],
    assets: '/business-assets/',
    studio,
    profile: rawProfile,
  });

  assert.match(out, /<html[^>]*style="--acc:#315d49">/);
  assert.match(out, /<title>Atelier du Bois<\/title>/);
  assert.match(out, /<meta name="robots" content="noindex,nofollow">/);
  assert.match(out, /<meta name="description" content="Atelier du Bois">/);
  assert.doesNotMatch(out, /rel="help"/);
  assert.doesNotMatch(out, /\/llms\.txt/);
  assert.match(out, /<link rel="icon" href="\/business-assets\/studio\/atelier-du-bois\.png">/);
  assert.match(out, /<script type="application\/json" id="fd-business">/);
  assert.doesNotMatch(out, /favicon\.ico/);
  // The business's entry replaces the page's marketing-site entry: still exactly one, its own (B86).
  assert.deepEqual(pageEntries(out).map(e => [e.id, e.profile]), [['joinery', rawProfile]]);
  assert.throws(() => businessEditorPage(readFileSync(resolve('editor.html'), 'utf8'), studio, {
    id: 'joinery', agreement: ['studio'], assets: '/business-assets/', studio, profile: rawProfile,
  }), /#fd-business entry/, 'a page without an entry is refused');

  // Dollar sequences ($$, $&, $') in studio names and profile JSON must be inserted literally.
  const dollarName = "Cabinets $$ & $' $&";
  const dollarProfile = JSON.stringify({ schemaVersion: 1, studio: { name: dollarName } });
  const dollarStudio = { name: dollarName, accent: '#123456' };
  const dollarHtml = businessEditorPage(editorHtml, dollarStudio, {
    id: 'dollar',
    agreement: ['studio'],
    assets: '/business-assets/',
    studio: dollarStudio,
    profile: dollarProfile,
  });
  assert.ok(dollarHtml.includes('<title>Cabinets $$ &amp; $&#39; $&amp;</title>'), 'title preserves literal $$ and $&');
  assert.ok(dollarHtml.includes('<meta name="description" content="Cabinets $$ &amp; $&#39; $&amp;">'), 'description preserves literal $$ and $&');
  const scriptMatch = dollarHtml.match(/<script type="application\/json" id="fd-business">([\s\S]*?)<\/script>/);
  assert.ok(scriptMatch);
  const embedded = JSON.parse(scriptMatch[1]!) as { profile: string };
  assert.equal(embedded.profile, dollarProfile, 'embedded profile JSON survives HTML rewrite unchanged');

  // Throws when a required target is missing.
  assert.throws(() => businessEditorPage(editorHtml.replace(/<title>[^<]*<\/title>/, ''), studio, {
    id: 'joinery', agreement: ['studio'], assets: '/business-assets/', studio, profile: rawProfile,
  }), /<title>/);

  // Manifest rewrite
  const manifest = JSON.parse(businessManifest(readFileSync(resolve('public/manifest.json'), 'utf8'), studio));
  assert.equal(manifest.name, 'Atelier du Bois');
  assert.equal(manifest.short_name, 'Atelier du Bois');
  assert.equal(manifest.icons[0].src, '/business-assets/studio/atelier-du-bois.png');
});

test('pageEntryScript writes the one #fd-business; withPageEntry inserts it before </head> once (B86)', () => {
  const entry = { id: 'furnidraw', agreement: ['studio'] as const, assets: '/business-assets/', profile: '{"studio":{"name":"</script><b>"}}' };
  const script = pageEntryScript(entry);
  assert.equal(script.startsWith('<script type="application/json" id="fd-business">'), true);
  assert.equal(script.includes('</script><b>'), false, '< is escaped in the payload');
  const source = readFileSync(resolve('editor.html'), 'utf8');
  const page = withPageEntry(source, entry);
  assert.equal(page, source.replace('</head>', `${script}</head>`));
  assert.deepEqual(pageEntries(page).map(e => e.profile), [entry.profile]);
  assert.throws(() => withPageEntry(page, entry), /already carries/);
  assert.deepEqual(pageEntries(builtEditorHtml()).map(e => e.id), ['furnidraw']);
});

test('Worker routes business, suspended, unknown and platform hosts according to decision 4', async () => {
  const out = mkdtempSync(join(tmpdir(), 'furnidraw-worker-test-'));
  try {
    await buildBusinessDirectory({
      sourceDirs: [resolve('businesses'), resolve('tests/fixtures/businesses')],
      outputDir: out,
    });
    const env = createFakeEnv(out);

    // 1. Active business with logo (joinery)
    for (const path of ['/', '/editor/', '/editor.html']) {
      const res = await worker.fetch(new Request(`https://joinery.studio.furnidraw.com${path}`), env);
      assert.equal(res.status, 200, path);
      const html = await res.text();
      assert.match(html, /<title>Atelier du Bois<\/title>/);
      assert.match(html, /style="--acc:#315d49"/);
      assert.match(html, /\/business-assets\/studio\/atelier-du-bois\.png/);
      assert.deepEqual(pageEntries(html).map(e => e.id), ['joinery'], `${path}: exactly one #fd-business, joinery's`);
      assert.ok(res.headers.get('Content-Security-Policy'));
      const reportOnly = res.headers.get('Content-Security-Policy-Report-Only') ?? '';
      assert.ok(reportOnly.includes("default-src 'self'"), 'business page keeps CSP directives');
      assert.ok(!reportOnly.includes('report-uri'), 'business page omits /api/security/csp-report reporting');
    }

    const manifestRes = await worker.fetch(new Request('https://joinery.studio.furnidraw.com/manifest.json'), env);
    assert.equal(manifestRes.status, 200);
    const manifest = await manifestRes.json() as { name: string; icons: { src: string }[] };
    assert.equal(manifest.name, 'Atelier du Bois');
    assert.equal(manifest.icons[0]?.src, '/business-assets/studio/atelier-du-bois.png');

    const robotsRes = await worker.fetch(new Request('https://joinery.studio.furnidraw.com/robots.txt'), env);
    assert.equal(robotsRes.status, 200);
    assert.equal(await robotsRes.text(), 'User-agent: *\nDisallow: /\n');

    // Business's own assets succeed; other business's assets and traversal are 404 (D13).
    const logoRes = await worker.fetch(new Request('https://joinery.studio.furnidraw.com/business-assets/studio/atelier-du-bois.png'), env);
    assert.equal(logoRes.status, 200);
    assert.ok((await logoRes.arrayBuffer()).byteLength > 0);

    const oakRes = await worker.fetch(new Request('https://joinery.studio.furnidraw.com/business-assets/textures/oak.webp'), env);
    assert.equal(oakRes.status, 200);

    const crossTenant = await worker.fetch(new Request('https://kitchen-studio.studio.furnidraw.com/business-assets/studio/atelier-du-bois.png'), env);
    assert.equal(crossTenant.status, 404);

    const traversal = await worker.fetch(new Request('https://kitchen-studio.studio.furnidraw.com/business-assets/..%2F..%2Fjoinery%2Fassets%2Fstudio%2Fatelier-du-bois.png'), env);
    assert.equal(traversal.status, 404);

    // Business without logo (kitchen-studio) gets data:image/svg+xml letter icon and its accent.
    const ksRes = await worker.fetch(new Request('https://kitchen-studio.studio.furnidraw.com/'), env);
    assert.equal(ksRes.status, 200);
    const ksHtml = await ksRes.text();
    assert.match(ksHtml, /<title>Nordic Kitchen Studio<\/title>/);
    assert.match(ksHtml, /style="--acc:#b45309"/);
    assert.match(ksHtml, /data:image\/svg\+xml,/);

    // Marketing pages, /llms.txt, /sitemap.xml, /api/*, and /_businesses/* are 404 on a business host; non-HTML chunks pass through.
    assert.equal((await worker.fetch(new Request('https://joinery.studio.furnidraw.com/guides/'), env)).status, 404);
    assert.equal((await worker.fetch(new Request('https://joinery.studio.furnidraw.com/llms.txt'), env)).status, 404);
    assert.equal((await worker.fetch(new Request('https://joinery.studio.furnidraw.com/sitemap.xml'), env)).status, 404);
    assert.equal((await worker.fetch(new Request('https://joinery.studio.furnidraw.com/api/credits'), env)).status, 404);
    assert.equal((await worker.fetch(new Request('https://joinery.studio.furnidraw.com/_businesses/index.json'), env)).status, 404);
    assert.equal((await worker.fetch(new Request('https://joinery.studio.furnidraw.com/assets/chunk.js'), env)).status, 200);

    // 2. Suspended business gets 503 with noindex and no FurniDraw branding.
    const closedRes = await worker.fetch(new Request('https://closed.studio.furnidraw.com/'), env);
    assert.equal(closedRes.status, 503);
    const closedHtml = await closedRes.text();
    assert.match(closedHtml, /Closed Workshop is unavailable/);
    assert.match(closedHtml, /noindex/);
    assert.doesNotMatch(closedHtml, /FurniDraw/i);

    // 3. Unknown hosts get 404 (never the public app).
    for (const host of ['unknown.studio.furnidraw.com', 'furnidraw.localhost', 'a.joinery.studio.furnidraw.com', 'other.example.com']) {
      const res = await worker.fetch(new Request(`https://${host}/`), env);
      assert.equal(res.status, 404, host);
    }

    // 4. Platform host is unchanged (same status, body and headers) and blocks internal business paths.
    for (const path of ['/', '/editor/', '/guides/', '/manifest.json', '/robots.txt']) {
      const req = new Request(`https://furnidraw.com${path}`);
      const expected = withSecurityHeaders(await env.ASSETS.fetch(req));
      const actual = await worker.fetch(req, env);
      assert.equal(actual.status, expected.status, `platform ${path} status`);
      assert.equal(await actual.text(), await expected.text(), `platform ${path} body`);
      assert.equal(actual.headers.get('Content-Type'), expected.headers.get('Content-Type'), `platform ${path} content-type`);
      assert.equal(actual.headers.get('Content-Security-Policy'), expected.headers.get('Content-Security-Policy'), `platform ${path} CSP`);
      assert.ok((actual.headers.get('Content-Security-Policy-Report-Only') ?? '').includes('report-uri /api/security/csp-report'), `platform ${path} keeps CSP reporting`);
    }
    assert.equal((await worker.fetch(new Request('https://furnidraw.com/_businesses/index.json'), env)).status, 404);
    assert.equal((await worker.fetch(new Request('https://furnidraw.com/business-assets/studio/atelier-du-bois.png'), env)).status, 404);

    // 5. Worker never parses profile.json: branding comes solely from build-emitted index.json.
    const opaqueEnv: WorkerEnvironment = {
      ...env,
      ASSETS: {
        async fetch(request: Request): Promise<Response> {
          const path = new URL(request.url).pathname;
          if (path === '/_businesses/index.json') {
            return Response.json({
              businesses: [{
                id: 'opaque',
                status: 'active',
                name: 'Opaque Studio',
                agreement: ['studio'],
                profile: 'opaque/profile.json',
                assets: 'opaque/assets/',
                studio: { name: 'Opaque $$ Studio', accent: '#112233' },
              }],
            });
          }
          if (path === '/_businesses/opaque/profile.json') {
            return new Response('NOT_PARSED_BY_WORKER_$$', { status: 200, headers: { 'Content-Type': 'application/json' } });
          }
          return env.ASSETS.fetch(request);
        },
      },
    };
    const opaquePage = await worker.fetch(new Request('https://opaque.studio.furnidraw.com/'), opaqueEnv);
    assert.equal(opaquePage.status, 200);
    const opaqueHtml = await opaquePage.text();
    assert.ok(opaqueHtml.includes('<title>Opaque $$ Studio</title>'));
    assert.ok(opaqueHtml.includes('NOT_PARSED_BY_WORKER_$$'));
    const opaqueManifest = await worker.fetch(new Request('https://opaque.studio.furnidraw.com/manifest.json'), opaqueEnv);
    assert.equal(opaqueManifest.status, 200);
    assert.equal((await opaqueManifest.json() as { name: string }).name, 'Opaque $$ Studio');
  } finally {
    rmSync(out, { recursive: true, force: true });
  }
});
