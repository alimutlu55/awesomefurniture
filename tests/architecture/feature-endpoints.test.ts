import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import worker, { type WorkerEnvironment } from '../../src/app/worker';
import { handleApi } from '../../src/app/api-router';
import { UNOWNED_ENDPOINTS, unownedEndpoint } from '../../src/app/api-features';
import type { BusinessEntry } from '../../src/application/business/business-directory';
import { requestBusiness } from '../../src/infrastructure/business/entry-catalog';
import { createCreditRuntime } from '../../src/infrastructure/credits/credit-environment';
import { featureForEndpoint } from '../../src/domain/features/feature-registry';
import { sourceFiles } from '../../scripts/architecture/source.mjs';
import { FURNIDRAW_BUSINESS } from './furnidraw-business';

const fixture = (name: string) => readFileSync(resolve('tests/fixtures/businesses', name), 'utf8');
const fixtureAgreement = (id: string) => (JSON.parse(fixture('directory.json')) as { businesses: { id: string; agreement: string[] }[] })
  .businesses.find(record => record.id === id)!.agreement;

/** joinery agrees account and credits; its profile switches ai-images and drawings off for clients. */
const joinery = { id: 'joinery', profile: fixture('joinery.json'),
  agreement: [...fixtureAgreement('joinery'), 'account', 'credits', 'drawings', 'ai-images'] };
/** minimal agrees account but not credits, so no paid feature is on. */
const minimal = { id: 'minimal', profile: fixture('minimal.json'), agreement: [...fixtureAgreement('minimal'), 'account'] };
const RECORDS = [joinery, minimal];

const entryOf = ({ id, profile, agreement }: typeof joinery): BusinessEntry =>
  ({ id, profile, agreement: agreement as BusinessEntry['agreement'], assets: '/business-assets/', studio: { name: id } });

function fixtureEnv(): WorkerEnvironment {
  const files = new Map<string, string>([['/_businesses/index.json', JSON.stringify({ businesses: RECORDS.map(record => ({
    id: record.id, status: 'active', name: record.id, agreement: record.agreement, profile: `${record.id}/profile.json`,
    assets: `${record.id}/assets/`, hosts: [] })) })]]);
  for (const record of RECORDS) files.set(`/_businesses/${record.id}/profile.json`, record.profile);
  return {
    BUSINESS_BASE_DOMAIN: 'studio.test',
    // Every server dependency is configured, so only the feature check stands between a request and them.
    GEMINI_API_KEY: 'gemini-test-key', SUPABASE_URL: 'https://supabase.test', SUPABASE_SECRET_KEY: 'sb_secret_test',
    STRIPE_SECRET_KEY: 'sk_test_x', STRIPE_WEBHOOK_SECRET: 'whsec_x',
    API_RATE_LIMITER: { limit: async () => ({ success: true }) },
    AI_RATE_LIMITER: { limit: async () => ({ success: true }) },
    ASSETS: { async fetch(request: Request) {
      const file = files.get(new URL(request.url).pathname);
      return file === undefined ? new Response('Not found', { status: 404 }) : new Response(file);
    } },
  };
}

/** Every outbound request (Supabase auth and ledger, Gemini, Stripe) goes to `recording`, so the server's clients, which
 * may keep the `fetch` they were made with, are counted too. */
let recording: string[] = [];
const realFetch = globalThis.fetch;
async function outbound<T>(run: () => Promise<T>): Promise<{ result: T; calls: string[] }> {
  const calls: string[] = recording = [];
  return { result: await run(), calls };
}

const ORDER = '0f6e2c1a-8b9d-4c3e-9a7f-2d5b6c8e1f40';
const segment = (value: object) => Buffer.from(JSON.stringify(value)).toString('base64url');
/** A token shaped like a Supabase access token (an HS256 JWT), so verifying it asks Auth. */
const TOKEN = `${segment({ alg: 'HS256', typ: 'JWT' })}.${segment({ sub: 'someone', role: 'authenticated', exp: 4102444800 })}.c2lnbmF0dXJl`;
const send = (env: WorkerEnvironment, host: string, path: string, init: { method?: string; body?: unknown } = {}) =>
  worker.fetch(new Request(`https://${host}${path}`, {
    method: init.method ?? 'GET',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${TOKEN}`, origin: `https://${host}` },
    ...(init.body === undefined ? {} : { body: JSON.stringify(init.body) }),
  }), env);

test('a feature\'s endpoint is refused with 403 when the business has it off, whatever the page sends, before auth, the ledger or Gemini', async t => {
  globalThis.fetch = (async (input: RequestInfo | URL) => {
    recording.push(String(input instanceof Request ? input.url : input));
    return Response.json({ message: 'stubbed' }, { status: 401 });
  }) as typeof fetch;
  t.after(() => { globalThis.fetch = realFetch; });
  const env = fixtureEnv();
  const refused: [string, string, string, { method?: string; body?: unknown }][] = [
    ['joinery.studio.test', 'ai-images', '/api/design-images', { method: 'POST', body: { specification: {}, references: [] } }],
    ['joinery.studio.test', 'drawings', '/api/credits/spend', { method: 'POST', body: { feature: 'technical-drawings', key: 'k', scope: 's' } }],
    ['joinery.studio.test', 'ai-images', '/api/credits/spend', { method: 'POST', body: { feature: 'ai-image', key: 'k' } }],
    ['minimal.studio.test', 'ai-images', '/api/design-images', { method: 'POST', body: { specification: {}, references: [] } }],
    ['minimal.studio.test', 'credits', '/api/credits/checkout', { method: 'POST', body: { pack: 'starter', returnTo: '/editor.html' } }],
    ['minimal.studio.test', 'credits', '/api/credits/spend', { method: 'POST', body: { feature: 'technical-drawings', key: 'k' } }],
    ['minimal.studio.test', 'credits', `/api/credits/orders/${ORDER}`, {}],
    ['minimal.studio.test', 'credits', '/api/credits', {}],
  ];
  for (const [host, feature, path, init] of refused) {
    const { result: response, calls } = await outbound(() => send(env, host, path, init));
    assert.equal(response.status, 403, `${host}${path}`);
    assert.deepEqual(await response.json(), { error: 'feature-off', feature }, `${host}${path}`);
    assert.deepEqual(calls, [], `${host}${path} never reaches auth, the ledger or Gemini`);
  }
  // What joinery has on passes the check and reaches auth (stubbed here to refuse the token).
  for (const [path, init] of [['/api/credits', {}], [`/api/credits/orders/${ORDER}`, {}],
    ['/api/credits/checkout', { method: 'POST', body: { pack: 'starter' } }]] as const) {
    const { result: response, calls } = await outbound(() => send(env, 'joinery.studio.test', path, init));
    assert.notEqual(response.status, 403, path);
    assert.ok(calls.some(url => url.startsWith('https://supabase.test/auth/')), `${path} reaches auth`);
  }
});

test('the webhook is served on an entry with credits off: an order paid before is credited', async () => {
  const env = { CREDITS_MODE: 'test', AI_RATE_LIMITER: { async limit() { return { success: true }; } } };
  const origin = 'http://localhost:5173';
  const offBusiness = requestBusiness(entryOf(minimal));
  assert.equal(offBusiness.catalog.features.get('credits').agreed, false);
  const api = (business: typeof offBusiness, path: string, init: RequestInit = {}) =>
    handleApi(new Request(origin + path, init), env, { business, allowTest: true }).then(response => response!);
  const started = await (await api(FURNIDRAW_BUSINESS, '/api/credits/checkout', { method: 'POST',
    headers: { 'content-type': 'application/json' }, body: JSON.stringify({ pack: 'starter', returnTo: '/editor.html' }) })).json() as { orderId: string };
  const runtime = createCreditRuntime(env, origin, { allowTest: true })!;
  const order = (await runtime.test!.order(started.orderId))!;
  assert.equal((await api(offBusiness, `/api/credits/orders/${started.orderId}`)).status, 403, 'the business has since switched credits off');
  const event = JSON.stringify({ id: 'evt_after_switch_off', outcome: 'paid', order: { id: order.id, amount: order.amount, currency: order.currency } });
  const webhook = await api(offBusiness, '/api/payments/test/webhook', { method: 'POST', body: event,
    headers: { 'x-test-signature': runtime.test!.secret } });
  assert.equal(webhook.status, 200);
  assert.deepEqual(await webhook.json(), { received: true, result: 'applied' });
  assert.equal((await runtime.test!.order(order.id))!.status, 'paid');
});

/** Every route `handleApi` answers, with a method it answers to. */
const ROUTES: readonly (readonly [string, string])[] = [
  ['POST', '/api/account/merge'], ['POST', '/api/analytics'], ['POST', '/api/design-images'], ['GET', '/api/credits'],
  ['POST', '/api/credits/checkout'], ['GET', `/api/credits/orders/${ORDER}`], ['POST', '/api/credits/spend'],
  ['GET', '/api/payments/test/checkout'], ['POST', '/api/payments/test/complete'], ['POST', '/api/payments/stripe/webhook'],
  ['POST', '/api/payments/test/webhook'],
];

test('every route the API answers belongs to exactly one feature or is listed as unowned', async () => {
  for (const [, path] of [...ROUTES, ['POST', '/api/security/csp-report'] as const]) {
    const owned = featureForEndpoint(path) !== undefined, unowned = unownedEndpoint(path);
    assert.ok(owned !== unowned, `${path}: ${owned ? 'owned and unowned' : 'neither owned nor unowned'}`);
  }
  assert.equal(featureForEndpoint(`/api/credits/orders/${ORDER}`)?.key, 'credits', 'a listed path owns the paths under it');
  assert.equal(featureForEndpoint('/api/account/merge')?.key, 'account');
  assert.equal(featureForEndpoint('/api/creditsx'), undefined, 'a prefix owns only what follows it after a slash');
  assert.equal(UNOWNED_ENDPOINTS.length, 2);

  // Each listed route is one the API answers (not its "unknown endpoint").
  const env = { CREDITS_MODE: 'test', AI_RATE_LIMITER: { async limit() { return { success: true }; } } };
  for (const [method, path] of ROUTES) {
    const body = path === '/api/payments/test/complete' ? new URLSearchParams({ order: ORDER, outcome: 'cancel' }) : null;
    const response = (await handleApi(new Request('http://localhost:5173' + path, { method, body }), env,
      { business: FURNIDRAW_BUSINESS, allowTest: true }))!;
    const text = await response.text();
    assert.doesNotMatch(text, /Unknown (API|credits) endpoint/, `${method} ${path} is answered`);
  }

  // Every API path the server code names is one of these routes, or a prefix the router matches on.
  const known = new Set([...ROUTES.map(([, path]) => path), '/api/security/csp-report', '/api/credits/orders']);
  for (const file of sourceFiles('src')) {
    if (!/^src\/(app|infrastructure\/(credits|account|analytics|gemini|http))\//.test(file)) continue;
    for (const [literal] of readFileSync(file, 'utf8').matchAll(/(?<=['"`])\/api\/[A-Za-z0-9/_.-]*(?=['"`])/g)) {
      if (literal.endsWith('/') || literal === '/api/credits') continue;
      assert.ok(known.has(literal), `${file} names ${literal}, which the route walk does not know`);
    }
  }
});
