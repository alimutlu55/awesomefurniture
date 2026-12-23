import { test, type TestContext } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { handleApi } from '../../src/app/api-router';
import { makeDesignImage, workflowSteps, type WorkflowStep } from '../../src/app/design-images';
import worker, { type WorkerEnvironment } from '../../src/app/worker';
import { IMAGE_VIEWS, type DesignImageOrdered, type DesignImageView } from '../../src/pictures/application/projects/design-image';
import { createImageSpecifications } from '../../src/pictures/application/projects/image-design-specification';
import { createEditorMapper } from '../../src/saving/application/editor-mapper';
import { buildFromSpec } from '../../src/spec/application/build-from-spec';
import { PLATFORM_STUDIO } from '../helpers/platform-catalog';
import { FURNIDRAW_BUSINESS } from './furnidraw-business';
import { imageBucket } from './image-bucket';
import { PLATFORM_OFFER } from './platform-offer';
import { siteAssets } from './site-assets';

/**
 * The AI images as the Worker serves them: an order through its own address, the Cloudflare Workflow that makes the image,
 * the bucket and the table that keep it, and the schedule that clears up. Only Supabase's and Google's addresses, the
 * bucket and the Workflow are stand-ins.
 */
const MINUTE = 60_000, DAY = 24 * 60 * MINUTE;
const built = buildFromSpec({ specVersion: 1, room: { width: 360, depth: 220, height: 260 }, wardrobes: [{ against: 1, width: 180, height: 220, depth: 60 }] }, 'project', { offer: PLATFORM_OFFER });
assert.ok(built.ok);
const DESIGN = JSON.stringify({ specification: createImageSpecifications({ studioCtx: PLATFORM_STUDIO }).imageDesignSpecification(createEditorMapper({ studioCtx: PLATFORM_STUDIO }).projectToScene(built.project)!),
  references: IMAGE_VIEWS.map(view => ({ view, mimeType: 'image/jpeg', data: '/9j/2Q==', width: 1024, height: 768, camera: { position: [0, 180, 600], target: [0, 110, 0], fov: 35 } })) });
const segment = (value: object) => Buffer.from(JSON.stringify(value)).toString('base64url');
/** A token shaped like a Supabase access token (an HS256 JWT), so verifying it asks Auth. */
const TOKEN = `${segment({ alg: 'HS256', typ: 'JWT' })}.${segment({ sub: 'person', email: 'person@example.test', role: 'authenticated', exp: 4102444800 })}.c2lnbmF0dXJl`;

type Row = Record<string, string | null>;
/** The table as Supabase's address answers for it: the filters these calls use, and nothing else of PostgREST. */
function tableAnswer(rows: Row[], method: string, url: URL, body: string) {
  const matches = (row: Row) => [...url.searchParams].every(([name, value]) => {
    const [, operator, wanted] = /^(eq|lt)\.(.*)$/.exec(value) ?? [];
    return !operator || (operator === 'eq' ? row[name] === wanted : row[name]! < wanted!);
  });
  const found = rows.filter(matches);
  if (method === 'POST') rows.push(JSON.parse(body) as Row);
  if (method === 'DELETE') found.forEach(row => rows.splice(rows.indexOf(row), 1));
  return found;
}

function site(t: TestContext, { without = [] as (keyof WorkerEnvironment)[] } = {}) {
  const journal: string[] = [], rows: Row[] = [], started: unknown[] = [], limiter = { limit: async () => ({ success: true }) };
  const answers: Record<string, unknown> = { credits_spend: { status: 'reserved', spend_id: 'hold', charge: 'paid', cost: 10, balance: 30, replay: false }, credits_release_stale: 0, analytics_prune: 0 };
  /** `design_image_end` as supabase/tests/design_images.sql holds the real one to. */
  const endAnswer = ({ p_image, p_failure, p_mime_type, p_expires_at, p_usage }: Record<string, unknown>) => {
    const row = rows.find(({ id }) => id === p_image);
    if (row?.status === 'making') {
      journal.push(p_failure ? `give back ${String(p_failure)}` : `keep ${JSON.stringify(p_usage)}`);
      Object.assign(row, { status: p_failure ? 'failed' : 'ready', failure: p_failure, mime_type: p_mime_type, expires_at: p_expires_at ?? row.expires_at });
    }
    return row ? [row] : [];
  };
  t.mock.method(globalThis, 'fetch', async (input: RequestInfo | URL, init?: RequestInit) => {
    const request = new Request(input, init), url = new URL(request.url), body = await request.text(), name = url.pathname.split('/').at(-1)!;
    if (url.hostname === 'generativelanguage.googleapis.com') {
      journal.push('google');
      return Response.json({ status: 'completed', usage: { total_input_tokens: 7 }, steps: [{ type: 'model_output', content: [{ type: 'image', mime_type: 'image/jpeg', data: '/9j/2Q==' }] }] });
    }
    assert.equal(url.hostname, 'supabase.test');
    if (url.pathname.startsWith('/auth/')) return Response.json({ id: 'person', email: 'person@example.test', role: 'authenticated' });
    if (name === 'design_images') { if (request.method !== 'GET') journal.push(`${request.method} image`); return Response.json(tableAnswer(rows, request.method, url, body)); }
    const said = JSON.parse(body || '{}') as Record<string, unknown>;
    if (name === 'design_image_end') return Response.json(endAnswer(said));
    if (name.startsWith('credits_')) journal.push([name, said.p_outcome, said.p_older_than_minutes, said.p_metadata && said.p_outcome ? JSON.stringify(said.p_metadata) : null].filter(Boolean).join(' '));
    return Response.json(answers[name] ?? []);
  });
  for (const kind of ['info', 'error'] as const) t.mock.method(console, kind, () => {});
  const bucket = imageBucket();
  const env: WorkerEnvironment = {
    SUPABASE_URL: 'https://supabase.test', SUPABASE_SECRET_KEY: 'sb_secret_test', GEMINI_API_KEY: 'gemini-test-key', AI_MOCK_DELAY_MS: 0,
    AI_RATE_LIMITER: limiter, API_RATE_LIMITER: limiter, MCP_RATE_LIMITER: limiter, ASSETS: siteAssets(async () => new Response('page')),
    DESIGN_IMAGES: bucket.fake, DESIGN_IMAGE_WORKFLOW: { async create(options) { started.push(options); } },
  };
  for (const name of without) delete env[name];
  const request = (path = '', init: RequestInit = {}) => new Request('https://furnidraw.com/api/design-images' + path,
    { ...init, headers: { authorization: `Bearer ${TOKEN}`, 'content-type': 'application/json', origin: 'https://furnidraw.com', ...init.headers } });
  const ask = (path?: string, init?: RequestInit) => worker.fetch(request(path, init), env);
  const order = async () => { const response = await ask('', { method: 'POST', body: DESIGN }); return { response, id: response.status === 202 ? (await response.json() as DesignImageOrdered).image.id : '' }; };
  const image = async (id: string) => (await (await ask()).json() as { images: DesignImageView[] }).images.find(image => image.id === id)!;
  const schedule = async () => { const work: Promise<unknown>[] = []; await worker.scheduled(null, env, { waitUntil: promise => { work.push(promise); } }); await Promise.all(work); };
  return { env, journal, rows, started, answers, bucket, request, ask, order, image, schedule };
}
/** A Workflow's step as Cloudflare runs one that succeeds: once, its answer kept as JSON. */
const steps = () => {
  const taken: [string, Parameters<WorkflowStep['do']>[1]][] = [];
  const step: WorkflowStep = { async do(name, config, work) { taken.push([name, config]); return JSON.parse(JSON.stringify(await work() ?? null)); } };
  return { step, taken };
};

test('the Worker hands an order to the Workflow by its id alone; the Workflow makes it, and its owner fetches it', async t => {
  const { env, journal, rows, started, bucket, ask, order, image } = site(t);
  const { id } = await order();
  assert.deepEqual(started, [{ id, params: { id } }]);
  assert.equal((await image(id)).status, 'making');
  assert.deepEqual(journal, ['credits_spend', 'POST image'], 'nothing is made while the person waits for the answer');
  const { step, taken } = steps();
  await makeDesignImage(env, id, workflowSteps(step));
  assert.deepEqual(journal.slice(2), ['google', 'keep {"total_input_tokens":7}']);
  assert.deepEqual([(await image(id)).status, rows[0]!.user_id, rows[0]!.business_id], ['ready', 'person', 'furnidraw']);
  const file = await ask(`/${id}/file`);
  assert.deepEqual([file.status, file.headers.get('Content-Type'), Buffer.from(await file.arrayBuffer()).toString('base64')], [200, 'image/jpeg', '/9j/2Q==']);
  assert.deepEqual([...bucket.objects.keys()], [`${rows[0]!.expires_at}/image/${id}`], 'the design it was made from is gone');
  // Google is paid each time, so a try at that part that fails is not repeated; the others are, a little later each time.
  assert.deepEqual(taken.map(([name, { retries, timeout }]) => [name, retries.limit, timeout]), [['read', 3, MINUTE], ['make', 0, 6 * MINUTE], ['hand over', 4, MINUTE]]);
});

test('an order is seen through to its start even when the person leaves in the middle of it', async t => {
  const { env, journal, started, request } = site(t), work: Promise<unknown>[] = [];
  let before: string[] | null = null;
  void worker.fetch(request('', { method: 'POST', body: DESIGN }), env, { waitUntil: promise => { work.push(promise); before ??= [...journal]; } });
  while (!work.length) await new Promise(setImmediate);
  assert.deepEqual(before, [], 'Cloudflare is told before any credits are held');
  await work[0];
  assert.deepEqual([journal, started.length], [['credits_spend', 'POST image'], 1]);
});

test('an order sent again finds the image its credits are held for', async t => {
  const { rows, started, answers, ask } = site(t), send = async () => await (await ask('', { method: 'POST', body: DESIGN })).json() as DesignImageOrdered & { error?: { code: string } };
  const { image: { id } } = await send();
  rows.unshift({ ...rows[0]!, id: 'another', spend_id: 'other' });
  answers.credits_spend = { ...answers.credits_spend as object, replay: true };
  assert.equal((await send()).image.id, id);
  assert.deepEqual([rows.length, started.length], [2, 1]);
  rows.length = 0;
  assert.equal((await send()).error!.code, 'ORDER_PENDING');
});

test('where images are not set up nobody is charged and nothing is asked of Google; the rest of the schedule still runs', async t => {
  for (const missing of ['GEMINI_API_KEY', 'DESIGN_IMAGES', 'DESIGN_IMAGE_WORKFLOW', 'SUPABASE_SECRET_KEY'] as const) {
    const { journal, order, schedule } = site(t, { without: [missing] });
    const { response } = await order();
    assert.deepEqual([response.status, (await response.json() as { error: { code: string } }).error.code, journal], [503, 'NOT_CONFIGURED', []], missing);
    await schedule();
    if (missing !== 'SUPABASE_SECRET_KEY') assert.ok(journal.includes('credits_release_stale 15'), missing);
    t.mock.restoreAll();
  }
});

test('the schedule gives an image up before the ledger forgets its hold, and clears away what was kept 7 days', async t => {
  const { env, journal, rows, bucket, order, image, schedule } = site(t);
  const old = (await order()).id;
  await makeDesignImage(env, old, workflowSteps(steps().step));
  const past = new Date(Date.now() - DAY).toISOString(), [[key, picture]] = [...bucket.objects] as [[string, never]];
  rows[0]!.expires_at = past; bucket.objects.delete(key); bucket.objects.set(`${past}/image/${old}`, picture);
  const stuck = (await order()).id;
  rows[1]!.created_at = new Date(Date.now() - 13 * MINUTE).toISOString();
  journal.length = 0;
  await schedule();
  assert.deepEqual(journal, ['give back TIMEOUT', 'credits_release_stale 15', 'DELETE image']);
  assert.deepEqual([rows.map(row => row.id), (await image(stuck)).failure], [[stuck], 'TIMEOUT']);
  assert.ok(![...bucket.objects.keys()].some(name => name.includes(old)));
});

test('local development keeps images in memory, makes them itself, and gives the credits of a mock back to a real ledger', async t => {
  const { env, journal, rows, started, request } = site(t);
  const ask = async (path: string, init?: RequestInit) => (await handleApi(request(path, { ...init, headers: { 'x-debug-mode': 'true' } }), env, { business: FURNIDRAW_BUSINESS, allowTest: true }))!;
  const { image: { id } } = await (await ask('', { method: 'POST', body: DESIGN })).json() as DesignImageOrdered;
  let file = await ask(`/${id}/file`);
  for (let tries = 0; file.status === 404 && tries < 100; tries++) { await new Promise(resolve => setTimeout(resolve, 5)); file = await ask(`/${id}/file`); }
  assert.equal(file.status, 200);
  assert.deepEqual([rows, started, journal], [[], [], ['credits_spend', 'credits_settle released {"reason":"mock"}']]);
});

test('the Worker\'s settings name the Workflow it exports and a bucket, each site its own', async t => {
  interface Site { readonly r2_buckets: { binding: string; bucket_name: string }[]; readonly workflows: { binding: string; name: string; class_name: string }[] }
  const config = JSON.parse(readFileSync('wrangler.jsonc', 'utf8').replace(/^\s*\/\/.*$/gm, '')) as Site & { readonly main: string; readonly env: { readonly dev: Site } };
  // Only Cloudflare's own runtime has this module.
  const hooks = registerHooks({
    resolve: (name, context, next) => name === 'cloudflare:workers' ? { url: 'cloudflare:workers', shortCircuit: true } : next(name, context),
    load: (url, context, next) => url === 'cloudflare:workers' ? { format: 'module', shortCircuit: true, source: 'export class WorkflowEntrypoint { constructor(ctx, env) { this.ctx = ctx; this.env = env; } }' } : next(url, context),
  });
  t.after(() => hooks.deregister());
  const main = await import('../../' + config.main) as { default: unknown } & Record<string, new (context: unknown, env: WorkerEnvironment) => { run(event: { payload: { id: string } }, step: WorkflowStep): Promise<void> }>;
  assert.equal(main.default, worker);
  const { env, order, image } = site(t);
  for (const { r2_buckets, workflows } of [config, config.env.dev]) {
    assert.deepEqual([r2_buckets.map(bucket => bucket.binding), workflows.map(workflow => workflow.binding)], [['DESIGN_IMAGES'], ['DESIGN_IMAGE_WORKFLOW']]);
    const { id } = await order();
    await new main[workflows[0]!.class_name]!({}, env).run({ payload: { id } }, steps().step);
    assert.equal((await image(id)).status, 'ready');
  }
  const names = [config, config.env.dev].flatMap(({ r2_buckets, workflows }) => [r2_buckets[0]!.bucket_name, workflows[0]!.name]);
  assert.equal(new Set(names).size, 4, 'the development site never touches the live one\'s images');
});
