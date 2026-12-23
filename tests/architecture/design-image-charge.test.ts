import { PLATFORM_STUDIO } from '../helpers/platform-catalog';
import { test, type TestContext } from 'node:test';
import assert from 'node:assert/strict';
import { CreditError } from '../../src/account/application/credits/credit-service';
import { IMAGE_VIEWS, type DesignImageOrdered, type DesignImageView } from '../../src/pictures/application/projects/design-image';
import { createEditorMapper } from '../../src/saving/application/editor-mapper';
import { createImageSpecifications } from '../../src/pictures/application/projects/image-design-specification';
import { buildFromSpec } from '../../src/spec/application/build-from-spec';
import { handleDesignImages } from '../../src/pictures/infrastructure/images/design-image-http';
import { imageDesk } from './furnidraw-business';
import { PLATFORM_OFFER } from './platform-offer';

/**
 * `/api/design-images`: what an order asks of the limiter, the credits and the provider, in which order; that the image is
 * made whether or not the person stays; and what becomes of the credits: kept for an image that is made, given back
 * once for one that is not. Stand-ins write each call down.
 */
const built = buildFromSpec({ specVersion: 1, room: { width: 360, depth: 220, height: 260 }, wardrobes: [{ against: 1, width: 180, height: 220, depth: 60 }] }, 'project', { offer: PLATFORM_OFFER });
assert.ok(built.ok);
const DESIGN = { specification: createImageSpecifications({ studioCtx: PLATFORM_STUDIO }).imageDesignSpecification(createEditorMapper({ studioCtx: PLATFORM_STUDIO }).projectToScene(built.project)!),
  references: IMAGE_VIEWS.map(view => ({ view, mimeType: 'image/jpeg', data: '/9j/2Q==', width: 1024, height: 768, camera: { position: [0, 180, 600], target: [0, 110, 0], fov: 35 } })) };
const PICTURE = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jJxkAAAAASUVORK5CYII=';
const delivered = () => Response.json({ status: 'completed', usage: { total_input_tokens: 5000, total_output_tokens: 1700 },
  steps: [{ type: 'model_output', content: [{ type: 'image', mime_type: 'image/png', data: PICTURE }] }] });
const PATH = 'https://design.example/api/design-images';

const HOLD = { spendId: 'hold', balance: 30, cost: 10, earlier: null };

/** What happens in place of the call the journal names (`gemini`, `keep`, `begin` ...). */
type At = Readonly<Record<string, () => unknown>>;
function service(t: TestContext, at: At = {}, mocked = false) {
  const journal: string[] = [], logs: Record<string, unknown>[] = [];
  for (const kind of ['info', 'error'] as const) t.mock.method(console, kind, (line: string) => { logs.push(JSON.parse(line) as Record<string, unknown>); });
  const step = async <T>(name: string, said: string, value: T): Promise<T> => { journal.push(said ? `${name} ${said}` : name); const other = at[name]; return other ? await other() as T : value; };
  const desk = imageDesk({ mocked, ...(at.start ? { start: () => step('start', '', undefined) } : {}), fetcher: () => step('gemini', '', delivered()),
    env: { GEMINI_API_KEY: 'server-secret', AI_MOCK_DELAY_MS: 0, AI_RATE_LIMITER: { limit: ({ key }) => step('limit', key, { success: true }) } },
    charge: { authorize: request => step('authorize', '', request.headers.get('x-person') ?? 'person'), begin: () => step('begin', '', HOLD),
      keep: (spendId, usage) => step('keep', `${spendId} ${JSON.stringify(usage)}`, undefined), giveBack: (spendId, reason) => step('give back', `${spendId} ${reason}`, undefined) } });
  const ask = (path = '', init: RequestInit = {}) => handleDesignImages(new Request(PATH + path, init), desk);
  const order = async (body: unknown = DESIGN, signal?: AbortSignal) => {
    const response = await ask('', { method: 'POST', body: JSON.stringify(body), ...(signal ? { signal } : {}),
      headers: { 'Content-Type': 'application/json', Origin: 'https://design.example', 'CF-Connecting-IP': '192.0.2.7' } });
    const answer = await response.json() as Partial<DesignImageOrdered> & { error?: { code: string; message: string } };
    return { status: response.status, headers: response.headers, answer, code: answer.error?.code, id: answer.image?.id ?? '' };
  };
  const image = async (id: string) => (await (await ask()).json() as { images: DesignImageView[] }).images.find(image => image.id === id)!;
  return { ask, order, image, journal, logs, settled: desk.settled };
}
const fails = (error: unknown) => () => { throw error; };
const settlements = (journal: readonly string[]) => journal.filter(line => /^(keep|give back)/.test(line));
/** What goes before the credits are taken, on an order that is let in. */
const LET_IN = ['limit ip:192.0.2.7', 'authorize', 'limit user:person', 'begin'];

test('an order is answered at once with what it cost; the image follows, is paid for, and waits 7 days', async t => {
  let arrive = () => {};
  const { ask, order, image, journal, logs, settled } = service(t, { gemini: () => new Promise(resolve => { arrive = () => resolve(delivered()); }) });
  const { status, answer, id } = await order();
  assert.equal(status, 202);
  assert.deepEqual([answer.image!.status, answer.image!.style, answer.image!.availableUntil, answer.credits], ['making', 'realistic', null, { balance: 30, cost: 10 }]);
  while (!journal.includes('gemini')) await new Promise(setImmediate);
  assert.equal((await ask(`/${id}/file`)).status, 404, 'there is no picture yet');
  arrive(); await settled();
  assert.deepEqual(journal.slice(0, 5), [...LET_IN, 'gemini']);
  assert.deepEqual(settlements(journal), ['keep hold {"total_input_tokens":5000,"total_output_tokens":1700}']);
  const ready = await image(id);
  assert.deepEqual([ready.status, ready.failure], ['ready', null]);
  assert.ok(Math.abs(Date.parse(ready.availableUntil!) - Date.now() - 7 * 86_400_000) < 60_000);
  const { latencyMs, ...said } = logs[0]!;
  assert.equal(typeof latencyMs, 'number');
  assert.deepEqual(said, { event: 'design_image_made', imageId: id, model: 'gemini-nano-banana-2.1', total_input_tokens: 5000, total_output_tokens: 1700 });
});

test('a person who leaves while it is made still gets the image, and pays for it', async t => {
  const leaving = new AbortController();
  const { ask, order, journal, settled } = service(t, { gemini: () => { leaving.abort(); return delivered(); } });
  const { id } = await order(DESIGN, leaving.signal);
  await settled();
  assert.match(journal.at(-1)!, /^keep hold/);
  const file = await ask(`/${id}/file`);
  assert.deepEqual([file.status, file.headers.get('Content-Type'), file.headers.get('Cache-Control')], [200, 'image/png', 'private, no-store']);
  assert.equal(Buffer.from(await file.arrayBuffer()).toString('base64'), PICTURE);
});

test('an order that cannot be started gives the credits back, and the person hears of the order, not of the ledger', async t => {
  const down = service(t, { start: fails(new Error('no runner')) });
  assert.deepEqual([(await down.order()).status, down.journal], [502, [...LET_IN, 'start', 'give back hold NOT_STARTED']]);
  // The ledger is down too: the schedule gives the credits back later.
  const both = service(t, { start: fails(Object.assign(new Error(), { name: 'NoRunner' })), 'give back': fails(new Error('ledger down')) });
  assert.equal((await both.order()).status, 502);
  assert.deepEqual(both.logs.map(({ event, error }) => [event, error]), [['design_image_request_failed', { type: 'NoRunner' }]]);
});

test('an order sent again, because its answer was lost, is answered with the image it started: one image, paid for once', async t => {
  let earlier: 'open' | 'settled' | null = null;
  const { order, journal, settled } = service(t, { begin: () => ({ ...HOLD, earlier }) });
  // The first request holds the credits, but has not written its image down yet: nobody can say what becomes of it.
  earlier = 'open';
  assert.deepEqual([(await order()).status, (await order()).code], [409, 'ORDER_PENDING']);
  earlier = null;
  const { id } = await order();
  earlier = 'open';
  const again = await order();
  assert.deepEqual([again.status, again.id, again.answer.credits], [202, id, { balance: 30, cost: 10 }]);
  await settled();
  earlier = 'settled';
  assert.deepEqual([(await order()).answer.image!.id, (await order()).answer.image!.status], [id, 'ready']);
  assert.equal(journal.filter(line => line === 'gemini').length, 1);
  assert.equal(settlements(journal).length, 1);
});

test('an order sent again that could not be started the first time is not started now: its credits went back', async t => {
  const { order, journal } = service(t, { begin: () => ({ ...HOLD, earlier: 'settled' }) });
  assert.deepEqual([(await order()).status, (await order()).code], [409, 'NOT_STARTED']);
  assert.deepEqual(journal, [...LET_IN, ...LET_IN]);
});

test('an image the provider does not make gives the credits back once, and says why in a code, never in the provider\'s words', async t => {
  const ways: [() => unknown, string][] = [
    [() => Response.json({ error: { status: 'INTERNAL' } }, { status: 500 }), 'PROVIDER_ERROR'],
    [fails(new Error('connect ECONNREFUSED 10.0.0.1')), 'GENERATION_FAILED'],
    [() => Response.json({ status: 'completed', steps: [] }), 'NO_IMAGE'],
  ];
  for (const [gemini, code] of ways) {
    const { order, image, journal, logs, settled } = service(t, { gemini });
    const { status, id } = await order();
    await settled();
    const failed = await image(id);
    assert.deepEqual([status, failed.status, failed.failure, failed.availableUntil], [202, 'failed', code, null]);
    assert.deepEqual(settlements(journal), [`give back hold ${code}`]);
    assert.doesNotMatch(JSON.stringify([failed, logs]), /10\.0\.0\.1|server-secret/);
    assert.deepEqual([logs[0]!.event, logs[0]!.imageId, logs[0]!.code], ['design_image_failed', id, code]);
    t.mock.reset();
  }
  const clock = new AbortController();
  const late = service(t, { gemini: () => { clock.abort(); throw clock.signal.reason; } });
  t.mock.method(AbortSignal, 'timeout', () => clock.signal);
  const { id } = await late.order(); await late.settled();
  assert.equal((await late.image(id)).failure, 'TIMEOUT');
  assert.deepEqual(settlements(late.journal), ['give back hold TIMEOUT']);
});

test('nothing is taken for an order that is turned away, and who cannot pay is told what is missing', async t => {
  const refused = async (at: At, body?: unknown) => { const { order, journal, logs } = service(t, at), answer = await order(body); t.mock.reset(); return { ...answer, journal, logs }; };
  const invalid = await refused({}, { specification: {}, references: [] });
  assert.deepEqual([invalid.status, invalid.code, invalid.journal], [400, 'INVALID_DESIGN', LET_IN.slice(0, 3)]);
  const poor = await refused({ begin: fails(new CreditError('INSUFFICIENT_CREDITS', 'You need 10 credits.', { cost: 10, balance: 4 })) });
  assert.deepEqual([poor.status, poor.answer, poor.journal, poor.logs], [402, { error: { code: 'INSUFFICIENT_CREDITS', message: 'You need 10 credits.', cost: 10, balance: 4 } }, LET_IN, []]);
  const ledger = await refused({ begin: fails(new Error('ledger at 10.0.0.1 is down')) });
  assert.deepEqual([ledger.status, ledger.code, ledger.journal], [502, 'GENERATION_FAILED', LET_IN]);
  assert.equal(ledger.logs[0]!.requestId, ledger.headers.get('X-Request-ID'));
  assert.doesNotMatch(JSON.stringify([ledger.answer, ledger.logs]), /10\.0\.0\.1/);
  const limiter = await refused({ limit: fails(new Error('no limiter')) });
  assert.deepEqual([limiter.status, limiter.code, limiter.journal], [502, 'GENERATION_FAILED', LET_IN.slice(0, 1)], 'with no limiter nobody is let in');
});

test('people list, open and delete their own images only, from the app\'s own pages', async t => {
  const { ask, order, settled } = service(t);
  const { id } = await order();
  await settled();
  const listed = async (person: string) => (await (await ask('', { headers: { 'x-person': person } })).json() as { images: DesignImageView[] }).images.map(image => image.id);
  assert.deepEqual([await listed('person'), await listed('someone-else')], [[id], []]);
  for (const [method, path] of [['GET', `/${id}/file`], ['DELETE', `/${id}`]] as const) {
    const other = await ask(path, { method, headers: { 'x-person': 'someone-else' } });
    assert.deepEqual([other.status, (await other.json() as { error: { code: string } }).error.code], [404, 'NOT_FOUND'], `${method} ${path}`);
  }
  assert.equal((await ask(`/${id}`, { method: 'DELETE', headers: { Origin: 'https://other.example' } })).status, 403);
  assert.equal((await ask(`/${id}`, { method: 'DELETE' })).status, 204);
  assert.deepEqual([await listed('person'), (await ask(`/${id}/file`)).status, (await ask(`/${id}`, { method: 'DELETE' })).status], [[], 404, 404]);
});

test('an address that is no image\'s is not looked up, and a wrong method is told the right ones', async t => {
  const { ask } = service(t);
  const id = 'a0000000-0000-4000-8000-000000000001';
  for (const path of ['/1', `/${id}/other`, `/${id}/file/more`, "/a' or 1=1"]) assert.equal((await ask(path)).status, 404, path);
  for (const [method, path, allow] of [['PUT', '', 'GET, POST'], ['GET', `/${id}`, 'DELETE'], ['DELETE', `/${id}/file`, 'GET']] as const) {
    const answer = await ask(path, { method });
    assert.deepEqual([answer.status, answer.headers.get('Allow')], [405, allow]);
  }
});

test('the mock of local development is the design\'s own front view and reaches no provider', async t => {
  const { ask, order, journal, settled } = service(t, {}, true);
  const { id } = await order({ ...DESIGN, references: DESIGN.references.map(image => ({ ...image, data: Buffer.from(image.view + '!').toString('base64') })).reverse() });
  await settled();
  assert.deepEqual(journal, [...LET_IN, 'keep hold {"mock":1}']);
  assert.equal(await (await ask(`/${id}/file`)).text(), 'front!');
});
