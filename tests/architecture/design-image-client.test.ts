import { test, type TestContext } from 'node:test';
import assert from 'node:assert/strict';
import type { DesignImageRequest, DesignImageView } from '../../src/pictures/application/projects/design-image';
import { finishedDesignImage, orderDesignImage } from '../../src/pictures/presentation/design-image-client';
import { DesignImageUserError, designImageErrorMessage } from '../../src/pictures/presentation/design-image-errors';

/** The browser's side of an AI image: it orders one, asks now and then how it is doing, and fetches the picture. */
const ID = 'a0000000-0000-4000-8000-000000000001';
const DESIGN = { specification: {}, references: [] } as unknown as DesignImageRequest;
const view = (status: DesignImageView['status'], failure: string | null = null): DesignImageView =>
  ({ id: ID, style: 'realistic', status, failure, createdAt: '2026-12-23T12:00:00.000Z', availableUntil: status === 'ready' ? '2026-12-30T12:00:00.000Z' : null });
const picture = () => new Response('picture', { headers: { 'Content-Type': 'image/jpeg' } });
const refusal = (status: number, code: string, more = {}) => Response.json({ error: { code, message: 'Set GEMINI_API_KEY on the server.', ...more } }, { status });

/** The server, answering each request with the next of `answers`; `waited` counts the pauses between them. */
function server(t: TestContext, ...answers: (() => Response)[]) {
  const asked: string[] = [], headers: Headers[] = [];
  t.mock.method(globalThis, 'fetch', async (path: string, init: RequestInit) => {
    asked.push(`${init.method ?? 'GET'} ${path}`); headers.push(new Headers(init.headers));
    init.signal?.throwIfAborted();
    return (answers.length > 1 ? answers.shift()! : answers[0]!)();
  });
  t.mock.timers.enable({ apis: ['setTimeout'] });
  /** Lets time pass, 4 seconds at a time, until the work is done; answers how long that took. */
  const passing = async <T>(work: Promise<T>) => {
    let done = false, seconds = 0;
    const settled = work.then(value => { done = true; return { value }; }, (error: unknown) => { done = true; return { error }; });
    for (;;) {
      for (let turn = 0; turn < 20; turn++) await new Promise(setImmediate);
      if (done) return { ...await settled as { value?: T; error?: unknown }, seconds };
      t.mock.timers.tick(4000); seconds += 4;
    }
  };
  return { asked, headers, passing };
}
let tokens = 0;
const auth = async (extra: Record<string, string> = {}) => ({ Authorization: `Bearer ${++tokens}`, ...extra });
const never = new AbortController().signal;

test('an order is sent with a key of its own, so a repeated request is never charged twice', async t => {
  const { asked, headers } = server(t, () => Response.json({ image: view('making'), credits: { balance: 30, cost: 10 } }, { status: 202 }));
  const ordered = await orderDesignImage(DESIGN, never, auth);
  assert.deepEqual([ordered.image.id, ordered.credits], [ID, { balance: 30, cost: 10 }]);
  await orderDesignImage(DESIGN, never, auth);
  assert.deepEqual(asked, ['POST /api/design-images', 'POST /api/design-images']);
  const [first, second] = headers.map(sent => sent.get('Idempotency-Key'));
  assert.ok(first && second && first !== second);
});

test('it asks every four seconds until the image is ready, with a fresh token each time, and takes the picture as it comes', async t => {
  const { asked, headers, passing } = server(t, ...[view('making'), view('making'), view('ready')].map(image => () => Response.json({ image })), picture);
  const { value, seconds } = await passing(finishedDesignImage(ID, never, auth));
  assert.deepEqual([value!.type, await value!.text(), seconds], ['image/jpeg', 'picture', 8]);
  assert.deepEqual(asked, [...Array<string>(3).fill(`GET /api/design-images/${ID}`), `GET /api/design-images/${ID}/file`]);
  assert.equal(new Set(headers.map(sent => sent.get('Authorization'))).size, 4);
});

test('a lost connection, a busy server or too many requests only delay it', async t => {
  const offline = () => { throw new TypeError('Failed to fetch'); };
  const { value, seconds } = await (() => { const { passing } = server(t, offline, () => refusal(429, 'RATE_LIMITED'), () => new Response('<h1>502</h1>', { status: 502 }), () => Response.json({ image: view('ready') }), offline, picture);
    return passing(finishedDesignImage(ID, never, auth)); })();
  assert.deepEqual([await value!.text(), seconds], ['picture', 16]);
});

test('an image that failed, or that is not there, ends the waiting with the page\'s own words', async t => {
  for (const [answer, code, message] of [
    [() => Response.json({ image: view('failed', 'NO_IMAGE') }), 'NO_IMAGE', 'We couldn’t create your image. Please try again.'],
    [() => refusal(404, 'NOT_FOUND'), 'NOT_FOUND', 'Image generation is temporarily unavailable. Please try again later.'],
    [() => refusal(401, 'SIGN_IN_REQUIRED'), 'SIGN_IN_REQUIRED', 'Your session has ended. Reload the page and try again.'],
  ] as const) {
    const { passing } = server(t, answer);
    const { error, seconds } = await passing(finishedDesignImage(ID, never, auth));
    assert.ok(error instanceof DesignImageUserError);
    assert.deepEqual([error.code, designImageErrorMessage(error), seconds], [code, message, 0]);
    t.mock.restoreAll(); t.mock.timers.reset();
  }
});

test('who stops waiting is not asked for again, in the middle of a pause too', async t => {
  const leaving = new AbortController(), { asked } = server(t, () => Response.json({ image: view('making') }));
  const waiting = finishedDesignImage(ID, leaving.signal, auth);
  for (let turn = 0; turn < 20; turn++) await new Promise(setImmediate);
  leaving.abort();
  await assert.rejects(waiting, { name: 'AbortError' });
  t.mock.timers.tick(60_000);
  await new Promise(setImmediate);
  assert.equal(asked.length, 1);
});

test('a refused order says why in the page\'s own words, never the server\'s, and what is missing of the credits', async t => {
  const refused = async (answer: () => Response) => {
    server(t, answer);
    const error = await orderDesignImage(DESIGN, never, auth).then(() => assert.fail('it was refused'), (e: unknown) => e as DesignImageUserError);
    t.mock.restoreAll(); t.mock.timers.reset();
    return error;
  };
  for (const code of ['NOT_CONFIGURED', 'PROVIDER_CONFIGURATION', 'PROVIDER_LIMIT', 'UNKNOWN_INTERNAL_FAILURE', 'constructor']) {
    assert.equal(designImageErrorMessage(await refused(() => refusal(503, code))), 'Image generation is temporarily unavailable. Please try again later.');
  }
  assert.equal(designImageErrorMessage(await refused(() => new Response('not JSON', { status: 500 }))), 'Image generation is temporarily unavailable. Please try again later.');
  assert.deepEqual((await refused(() => refusal(402, 'INSUFFICIENT_CREDITS', { cost: 10, balance: 4 }))).credits, { cost: 10, balance: 4 });
});
