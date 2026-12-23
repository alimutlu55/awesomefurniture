import { PLATFORM_STUDIO } from '../helpers/platform-catalog';
import { test, type TestContext } from 'node:test';
import assert from 'node:assert/strict';
import { CreditError } from '../../src/account/application/credits/credit-service';
import { IMAGE_VIEWS } from '../../src/pictures/application/projects/design-image';
import { createEditorMapper } from '../../src/saving/application/editor-mapper';
import { createImageSpecifications } from '../../src/pictures/application/projects/image-design-specification';
import { buildFromSpec } from '../../src/spec/application/build-from-spec';
import type { ChargeHold } from '../../src/account/infrastructure/credits/image-charge';
import { handleFurnidrawImage } from './furnidraw-business';
import { PLATFORM_OFFER } from './platform-offer';

/**
 * What an image request asks of the limiter, the credits and the provider, in which order, and what becomes of the
 * credits on every way out: kept when the image arrives, given back on every other. Stand-ins write each call down.
 */
const built = buildFromSpec({ specVersion: 1, room: { width: 360, depth: 220, height: 260 }, wardrobes: [{ against: 1, width: 180, height: 220, depth: 60 }] }, 'project', { offer: PLATFORM_OFFER });
assert.ok(built.ok);
const DESIGN = { specification: createImageSpecifications({ studioCtx: PLATFORM_STUDIO }).imageDesignSpecification(createEditorMapper({ studioCtx: PLATFORM_STUDIO }).projectToScene(built.project)!),
  references: IMAGE_VIEWS.map(view => ({ view, mimeType: 'image/jpeg', data: '/9j/2Q==', width: 1024, height: 768, camera: { position: [0, 180, 600], target: [0, 110, 0], fov: 35 } })) };
const PICTURE = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jJxkAAAAASUVORK5CYII=';
const delivered = () => Response.json({ status: 'completed', usage: { total_input_tokens: 5000, total_output_tokens: 1700 },
  steps: [{ type: 'model_output', content: [{ type: 'image', mime_type: 'image/png', data: PICTURE }] }] });

interface Way {
  /** What happens in place of the call the journal names (`gemini`, `commit`, `begin` ...). */
  readonly at?: Readonly<Record<string, () => unknown>>;
  readonly mode?: ChargeHold['mode'];
  readonly body?: unknown;
  readonly signal?: AbortSignal;
  /** The local mock of an image, which reaches no provider. */
  readonly mock?: boolean;
}
async function ask(t: TestContext, { at = {}, mode = 'live', body = DESIGN, signal, mock = false }: Way = {}) {
  const journal: string[] = [], logs: Record<string, unknown>[] = [];
  for (const kind of ['info', 'error'] as const) t.mock.method(console, kind, (line: string) => { logs.push(JSON.parse(line) as Record<string, unknown>); });
  const step = async <T>(name: string, said: string, value: T): Promise<T> => { journal.push(said ? `${name} ${said}` : name); const other = at[name]; return other ? await other() as T : value; };
  const hold: ChargeHold = { mode, balance: 30, cost: 10, commit: usage => step('commit', JSON.stringify(usage), undefined), refund: reason => step('refund', reason, undefined) };
  const response = await handleFurnidrawImage(new Request('https://design.example/api/design-images', { method: 'POST', body: JSON.stringify(body), ...(signal ? { signal } : {}),
    headers: { 'Content-Type': 'application/json', Origin: 'https://design.example', 'CF-Connecting-IP': '192.0.2.7', ...(mock ? { 'X-Debug-Mode': 'true' } : {}) } }),
  { GEMINI_API_KEY: 'server-secret', AI_MOCK_DELAY_MS: 0, AI_RATE_LIMITER: { limit: ({ key }) => step('limit', key, { success: true }) } },
  () => step('gemini', '', delivered()), { authorize: () => step('authorize', '', 'person'), begin: () => step('begin', '', hold) }, { allowMock: mock });
  t.mock.reset();
  const answer = await response.json() as { credits?: object; image?: { data: string }; error?: { code: string; message: string } };
  return { status: response.status, answer, code: answer.error?.code, journal, logs, headers: response.headers };
}
const fails = (error: unknown) => () => { throw error; };
/** What goes before the credits are taken, on a request that is let in. */
const LET_IN = ['limit ip:192.0.2.7', 'authorize', 'limit user:person', 'begin'];

test('an image that arrives is paid for: the credits are kept with its usage, and the answer says what is left', async t => {
  const { status, answer, journal, logs } = await ask(t);
  assert.equal(status, 200);
  assert.deepEqual([answer.image?.data, answer.credits], [PICTURE, { balance: 30, cost: 10 }]);
  assert.deepEqual(journal, [...LET_IN, 'gemini', 'commit {"total_input_tokens":5000,"total_output_tokens":1700}']);
  const { latencyMs, ...said } = logs[0]!;
  assert.equal(typeof latencyMs, 'number');
  assert.deepEqual(said, { event: 'ai_image_delivered', model: 'gemini-nano-banana-2.1', style: null, category: null, total_input_tokens: 5000, total_output_tokens: 1700 });
});

test('a provider that fails, a person who leaves and one who waits too long give the credits back, each with why', async t => {
  const provider = await ask(t, { at: { gemini: () => Response.json({ error: { status: 'INTERNAL' } }, { status: 500 }) } });
  assert.deepEqual([provider.status, provider.code, provider.journal], [502, 'PROVIDER_ERROR', [...LET_IN, 'gemini', 'refund PROVIDER_ERROR']]);
  const network = await ask(t, { at: { gemini: fails(new Error('connect ECONNREFUSED 10.0.0.1')) } });
  assert.deepEqual([network.status, network.code, network.journal.at(-1)], [502, 'GENERATION_FAILED', 'refund failed']);
  assert.doesNotMatch(JSON.stringify([network.answer, network.logs]), /10\.0\.0\.1|server-secret/, 'neither the person nor the log is told more');
  assert.equal(network.logs[0]!.requestId, network.headers.get('X-Request-ID'));

  const leaving = new AbortController(), left = await ask(t, { signal: leaving.signal, at: { gemini: () => { leaving.abort(); throw leaving.signal.reason; } } });
  assert.deepEqual([left.status, left.code, left.journal.at(-1), left.logs], [499, 'CANCELLED', 'refund cancelled', []]);

  const clock = new AbortController();
  t.mock.method(AbortSignal, 'timeout', () => clock.signal);
  const late = await ask(t, { at: { gemini: () => { clock.abort(); throw clock.signal.reason; } } });
  assert.deepEqual([late.status, late.code, late.journal.at(-1), late.logs], [504, 'TIMEOUT', 'refund timeout', []]);
});

test('credits that cannot be settled: a keeping that fails is given back, and a giving back that fails says no more than any other fault', async t => {
  const unkept = await ask(t, { at: { commit: fails(new Error('ledger down')) } });
  assert.deepEqual([unkept.status, unkept.code, unkept.journal.slice(-2).map(line => line.split(' ')[0])], [502, 'GENERATION_FAILED', ['commit', 'refund']]);
  assert.equal(unkept.journal.at(-1), 'refund failed');
  const stuck = await ask(t, { at: { gemini: fails(new Error('no answer')), refund: fails(new Error('ledger down')) } });
  assert.deepEqual([stuck.status, stuck.code, stuck.journal.filter(line => line.startsWith('refund'))], [502, 'GENERATION_FAILED', ['refund failed']]);
});

test('nothing is taken for a request that is turned away, and who cannot pay is told what is missing', async t => {
  const invalid = await ask(t, { body: { specification: {}, references: [] } });
  assert.deepEqual([invalid.status, invalid.code, invalid.journal], [400, 'INVALID_DESIGN', LET_IN.slice(0, 3)]);
  const poor = await ask(t, { at: { begin: fails(new CreditError('INSUFFICIENT_CREDITS', 'You need 10 credits.', { cost: 10, balance: 4 })) } });
  assert.deepEqual([poor.status, poor.answer, poor.journal, poor.logs], [402, { error: { code: 'INSUFFICIENT_CREDITS', message: 'You need 10 credits.', cost: 10, balance: 4 } }, LET_IN, []]);
  const ledger = await ask(t, { at: { begin: fails(new Error('ledger down')) } });
  assert.deepEqual([ledger.status, ledger.code, ledger.journal], [502, 'GENERATION_FAILED', LET_IN]);
  const limiter = await ask(t, { at: { limit: fails(new Error('no limiter')) } });
  assert.deepEqual([limiter.status, limiter.code, limiter.journal], [502, 'GENERATION_FAILED', LET_IN.slice(0, 1)], 'with no limiter nobody is let in');
});

test('a mock is not an image anyone paid for: a live ledger gives the credits back, the test ledger keeps them', async t => {
  const live = await ask(t, { mock: true });
  assert.deepEqual([live.status, live.answer.credits, live.journal], [200, { balance: 30, cost: 10 }, [...LET_IN, 'refund mock']]);
  const local = await ask(t, { mock: true, mode: 'test' });
  assert.deepEqual([local.status, local.journal.at(-1)], [200, 'commit {"mock":1}']);
});
