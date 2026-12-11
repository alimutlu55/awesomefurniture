import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer, request as httpRequest } from 'node:http';
import type { AddressInfo } from 'node:net';
import { resolve } from 'node:path';
import { designImageMiddleware } from '../../scripts/design-image-dev';
import { handleApi, type ApiEnvironment } from '../../src/app/api-router';

const environment: ApiEnvironment = { CREDITS_MODE: 'test', AI_RATE_LIMITER: { async limit() { return { success: true }; } } };

/** Runs the dev server's `/api/*` middleware (B90) on a local port, with `next()` answering 418 so a test sees it. */
async function devApi(api: typeof handleApi) {
  const middleware = designImageMiddleware({ root: () => resolve('.'), environment: () => environment, api });
  const server = createServer((req, res) => {
    void middleware(req, res, () => { res.statusCode = 418; res.end('next'); });
  });
  await new Promise<void>(done => server.listen(0, '127.0.0.1', done));
  const { port } = server.address() as AddressInfo;
  const send = (host: string, path: string) => new Promise<{ status: number; text: string }>((done, fail) => {
    const req = httpRequest({ host: '127.0.0.1', port, path, headers: { Host: `${host}:${port}` } }, res => {
      let text = '';
      res.setEncoding('utf8');
      res.on('data', chunk => { text += chunk; });
      res.on('end', () => done({ status: res.statusCode ?? 0, text }));
    });
    req.on('error', fail);
    req.end();
  });
  return { send, close: () => new Promise<void>(done => server.close(() => done())) };
}

test('the dev server calls the API with the host\'s entry and catalog, as the Worker does, and only where the entry serves it', async () => {
  const calls: { entry: string; catalog: string }[] = [];
  const recording: typeof handleApi = async (request, env, options) => {
    calls.push({ entry: options.business.entry.id, catalog: options.business.catalog.business });
    return handleApi(request, env, options);
  };
  const { send, close } = await devApi(recording);
  try {
    // localhost is furnidraw's development host: /api/credits answers in test mode, with furnidraw's entry and catalog.
    const wallet = await send('localhost', '/api/credits');
    assert.equal(wallet.status, 200, wallet.text);
    assert.ok(Array.isArray((JSON.parse(wallet.text) as { packs: unknown[] }).packs));
    assert.deepEqual(calls, [{ entry: 'furnidraw', catalog: 'furnidraw' }]);

    // minimal does not agree account: its /api/* is 404 and the API is never called.
    const business = await send('minimal.localhost', '/api/credits');
    assert.deepEqual([business.status, business.text], [404, 'Not found']);
    // An unknown host answers 404 too.
    const unknown = await send('unknown.localhost', '/api/credits');
    assert.deepEqual([unknown.status, unknown.text], [404, 'Not found']);
    assert.equal(calls.length, 1, 'the API ran only for localhost');

    // Since B38 joinery agrees account: the API is called with joinery's entry and catalog, and refuses credits, which
    // stays a pilot limit (B61), with 403 feature-off.
    const joinery = await send('joinery.localhost', '/api/credits');
    assert.equal(joinery.status, 403, joinery.text);
    assert.deepEqual(JSON.parse(joinery.text), { error: 'feature-off', feature: 'credits' });
    assert.deepEqual(calls, [{ entry: 'furnidraw', catalog: 'furnidraw' }, { entry: 'joinery', catalog: 'joinery' }]);

    // A path outside /api/ goes to next().
    assert.deepEqual(await send('localhost', '/editor.html'), { status: 418, text: 'next' });
    assert.deepEqual(await send('joinery.localhost', '/'), { status: 418, text: 'next' });
    assert.equal(calls.length, 2);
  } finally {
    await close();
  }
});
