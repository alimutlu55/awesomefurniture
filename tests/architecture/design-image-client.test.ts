import { test, type TestContext } from 'node:test';
import assert from 'node:assert/strict';
import type { DesignImageRequest } from '../../src/pictures/application/projects/design-image';
import { createDesignImageRequests } from '../../src/pictures/presentation/design-image-client';
import { DesignImageUserError, designImageErrorMessage } from '../../src/pictures/presentation/design-image-errors';

/** What the browser asks the server about AI images, and what it makes of the answers. Asking again and again while an
 * image is made is the window's (your-images.test.ts). */
const ID = 'a0000000-0000-4000-8000-000000000001';
const DESIGN = { specification: {}, references: [] } as unknown as DesignImageRequest;
const UNAVAILABLE = 'Image generation is temporarily unavailable. Please try again later.';
const refusal = (status: number, code: string, more = {}) => Response.json({ error: { code, message: 'Set GEMINI_API_KEY on the server.', ...more } }, { status });

/** The requests of one page to a server that always gives this answer. */
function server(t: TestContext, answer: () => Response, signal = new AbortController().signal) {
  const asked: string[] = [], sent: Headers[] = [];
  let tokens = 0;
  t.mock.method(globalThis, 'fetch', async (path: string, init: RequestInit) => {
    asked.push(`${init.method} ${path}`); sent.push(new Headers(init.headers));
    init.signal?.throwIfAborted();
    return answer();
  });
  return { asked, sent, requests: createDesignImageRequests(async (more = {}) => ({ Authorization: `Bearer ${++tokens}`, ...more }), signal) };
}
const caught = (work: Promise<unknown>) => work.then(() => assert.fail('it was refused'), (error: unknown) => error);

test('an order is sent with its key, by which the server knows it when it is sent again', async t => {
  const ordered = { image: { id: ID }, credits: { balance: 30, cost: 10 } }, { asked, sent, requests } = server(t, () => Response.json(ordered, { status: 202 }));
  assert.deepEqual(await requests.order(DESIGN, 'order-1'), ordered);
  assert.deepEqual([asked, sent[0]!.get('Idempotency-Key')], [['POST /api/design-images'], 'order-1']);
});

test('each request goes to its own address, with a fresh token', async t => {
  const { asked, sent, requests } = server(t, () => Response.json({ images: [{ id: ID }] }));
  assert.deepEqual(await requests.list(), [{ id: ID }]);
  assert.equal(await (await requests.picture(ID)).text(), '{"images":[{"id":"' + ID + '"}]}');
  await requests.remove(ID);
  assert.deepEqual(asked, ['GET /api/design-images', `GET /api/design-images/${ID}/file`, `DELETE /api/design-images/${ID}`]);
  assert.deepEqual(sent.map(headers => headers.get('Authorization')), ['Bearer 1', 'Bearer 2', 'Bearer 3']);
});

test('what can be asked again, a busy server or one that is away, is told from what is refused', async t => {
  for (const answer of [() => refusal(429, 'RATE_LIMITED'), () => new Response('<h1>502</h1>', { status: 502 }), () => { throw new TypeError('Failed to fetch'); }]) {
    assert.ok(!(await caught(server(t, answer).requests.list()) instanceof DesignImageUserError));
  }
  const ended = await caught(server(t, () => refusal(401, 'SIGN_IN_REQUIRED')).requests.list());
  assert.ok(ended instanceof DesignImageUserError);
  assert.equal(designImageErrorMessage(ended), 'Your session has ended. Reload the page and try again.');
});

test('a page that is left ends its requests', async t => {
  await assert.rejects(server(t, () => Response.json({}), AbortSignal.abort()).requests.list(), { name: 'AbortError' });
});

test('a refused order says why in the page\'s own words, never the server\'s, and what is missing of the credits', async t => {
  const refused = async (answer: () => Response) => await caught(server(t, answer).requests.order(DESIGN, 'order-1')) as DesignImageUserError;
  for (const code of ['NOT_CONFIGURED', 'PROVIDER_CONFIGURATION', 'PROVIDER_LIMIT', 'UNKNOWN_INTERNAL_FAILURE', 'constructor']) {
    const no = await refused(() => refusal(503, code));
    assert.deepEqual([no instanceof DesignImageUserError, designImageErrorMessage(no)], [true, UNAVAILABLE]);
  }
  const blocked = await refused(() => new Response('<h1>403</h1>', { status: 403 }));
  assert.deepEqual([blocked instanceof DesignImageUserError, designImageErrorMessage(blocked)], [true, UNAVAILABLE]);
  // Cloudflare's own page for a server in trouble does not say what became of the order.
  const trouble = await refused(() => new Response('<h1>502</h1>', { status: 502 }));
  assert.deepEqual([trouble instanceof DesignImageUserError, designImageErrorMessage(trouble)], [false, UNAVAILABLE]);
  assert.equal(designImageErrorMessage(await refused(() => refusal(429, 'RATE_LIMITED'))), 'Please wait a minute before creating another image.');
  assert.deepEqual((await refused(() => refusal(402, 'INSUFFICIENT_CREDITS', { cost: 10, balance: 4 }))).credits, { cost: 10, balance: 4 });
});
