import { PLATFORM_STUDIO } from '../helpers/platform-catalog';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import test from 'node:test';
import { IMAGE_VIEWS, type DesignImageRequest } from '../../src/pictures/application/projects/design-image';
import { createEditorMapper } from '../../src/saving/application/editor-mapper';
import { createImageSpecifications } from '../../src/pictures/application/projects/image-design-specification';
import { buildFromSpec } from '../../src/spec/application/build-from-spec';
import { resolveMaterials } from '../../src/catalogue/domain/materials/configured-materials';
import { PLATFORM_OFFER } from './platform-offer';

const { imageDesignSpecification } = createImageSpecifications({ studioCtx: PLATFORM_STUDIO });
const { projectToScene } = createEditorMapper({ studioCtx: PLATFORM_STUDIO });

/**
 * B87: the server keeps no catalog (B06). Each request is read with its own business's catalog, resolved from the
 * request's entry (B90), so in its own process, with nothing resolved before, the server answers an image request on furnidraw's entry and
 * resolves a pilot business's `/api/*`, and an id the request's catalog does not know is a 400, never a 500.
 *
 * The parent builds the request with the platform's catalog; the child answers it. The image goes through `handleApi`, the router the Worker calls with the entry's `requestBusiness`, in
 * the dev server's test mode (the mock image and the in-memory ledger; a deployed Worker never allows them). The Worker
 * itself (`worker.fetch`) resolves furnidraw's and joinery's entries for `/api/*`.
 */
function imageRequest(): DesignImageRequest {
  const built = buildFromSpec({ specVersion: 1, room: { width: 360, depth: 220, height: 260 },
    wardrobes: [{ against: 1, width: 180, height: 220, depth: 60 }] }, 'project', { offer: PLATFORM_OFFER });
  assert.ok(built.ok);
  return { specification: imageDesignSpecification(projectToScene(built.project)!), references: IMAGE_VIEWS.map(view => ({
    view, mimeType: 'image/jpeg', data: '/9j/2Q==', width: 1024, height: 768, camera: { position: [0, 180, 600], target: [0, 110, 0], fov: 35 },
  })) };
}

const CHILD = `
  import { readFileSync } from 'node:fs';
  import { handleApi } from './src/app/api-router.ts';
  import worker from './src/app/worker.ts';
  import { requestBusiness } from './src/setup/infrastructure/business/entry-catalog.ts';
  import { createCreditRuntime } from './src/account/infrastructure/credits/credit-environment.ts';
  import { siteEntry } from './scripts/lib/site-entry.ts';
  import { siteAssets } from './tests/architecture/site-assets.ts';
  const { good, unknownHandle } = JSON.parse(readFileSync(0, 'utf8'));
  const site = await siteEntry();
  const business = requestBusiness({ id: site.record.id, agreement: site.record.agreement, assets: site.source.assets,
    studio: site.record.studio ?? { name: site.record.name }, profile: site.rawProfile });
  const limiter = { limit: async () => ({ success: true }) };
  const env = { CREDITS_MODE: 'test', GEMINI_API_KEY: '', AI_MOCK_DELAY_MS: 0, AI_RATE_LIMITER: limiter, API_RATE_LIMITER: limiter, MCP_RATE_LIMITER: limiter };
  const origin = 'http://localhost:5173';
  const credits = createCreditRuntime(env, origin, { allowTest: true });
  credits.test.grant((await credits.authenticate(new Request(origin))).id, 100);
  const image = body => handleApi(new Request(origin + '/api/design-images', { method: 'POST', body: JSON.stringify(body),
    headers: { 'content-type': 'application/json', origin, 'x-debug-mode': 'true' } }), env, { business, allowTest: true });
  const answered = await image(good), refused = await image(unknownHandle);
  const { image: { id } } = await answered.json(), picture = () => handleApi(new Request(origin + '/api/design-images/' + id + '/file'), env, { business, allowTest: true });
  let made = await picture();
  for (let tries = 0; made.status === 404 && tries < 200; tries++) { await new Promise(resolve => setTimeout(resolve, 10)); made = await picture(); }

  // The Worker: furnidraw's entry from the built directory, joinery's from the pilot fixtures, on their own hosts.
  const fixture = name => readFileSync('tests/fixtures/businesses/' + name, 'utf8');
  const joinery = JSON.parse(fixture('directory.json')).businesses.find(record => record.id === 'joinery');
  const files = new Map([['/_businesses/index.json', JSON.stringify({ businesses: [{ ...joinery, profile: 'joinery/profile.json',
    assets: 'joinery/assets/', hosts: [] }] })], ['/_businesses/joinery/profile.json', fixture(joinery.profile)]]);
  const pilotAssets = { fetch: async request => { const file = files.get(new URL(request.url).pathname);
    return file === undefined ? new Response('Not found', { status: 404 }) : new Response(file); } };
  const furnidraw = await worker.fetch(new Request('https://furnidraw.com/api/design-images'),
    { ...env, ASSETS: siteAssets(async () => new Response('page')) });
  const pilot = await worker.fetch(new Request('https://joinery.studio.test/api/design-images', { method: 'POST',
    headers: { 'content-type': 'application/json', origin: 'https://joinery.studio.test' }, body: '{}' }),
    { ...env, BUSINESS_BASE_DOMAIN: 'studio.test', ASSETS: pilotAssets });

  process.stdout.write(JSON.stringify({
    image: answered.status, mock: Buffer.from(await made.arrayBuffer()).toString('base64') === good.references.find(r => r.view === 'front').data,
    unknownHandle: refused.status, refusedCode: (await refused.json()).error?.code,
    furnidraw: furnidraw.status, pilot: pilot.status, pilotBody: await pilot.json(),
  }));
`;

test('with nothing resolved before, the server answers an image request and resolves a business\'s /api/*', () => {
  const good = imageRequest();
  const unknownHandle = structuredClone(good);
  const piece = unknownHandle.specification.design.furniture[0]!;
  piece.materials = { ...resolveMaterials(piece), handleKind: 'b:elsewhere:bar', handleSize: 128 };
  const run = spawnSync(process.execPath, ['--import', 'tsx', '--input-type=module', '-e', CHILD],
    { encoding: 'utf8', input: JSON.stringify({ good, unknownHandle }) });
  assert.equal(run.status, 0, run.stderr);
  assert.deepEqual(JSON.parse(run.stdout), {
    image: 202, mock: true,
    // The handle is refused by the request's catalog (400), not by a lookup that found nothing (500).
    unknownHandle: 400, refusedCode: 'INVALID_DESIGN',
    // furnidraw.com's entry resolves: the image endpoint is reached, and says there is nowhere to keep images here.
    furnidraw: 503,
    // joinery's entry resolves (no 500): it has ai-images off, so its endpoint is refused by its own catalog's features.
    pilot: 403, pilotBody: { error: 'feature-off', feature: 'ai-images' },
  });
});
