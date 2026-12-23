import { test } from 'node:test';
import assert from 'node:assert/strict';
import worker, { type WorkerEnvironment } from '../../src/app/worker';
import type { BusinessEntry } from '../../src/setup/application/business/business-directory';
import { entryCatalog } from '../../src/setup/infrastructure/business/entry-catalog';
import { FURNIDRAW_BUSINESS } from './furnidraw-business';

const entry = (over: Partial<BusinessEntry> = {}): BusinessEntry => ({ ...FURNIDRAW_BUSINESS.entry, ...over });

test('an entry\'s catalog is resolved once per id and profile text, and again for a new profile or agreement', () => {
  const first = entryCatalog(entry());
  assert.equal(first.business, 'furnidraw');
  assert.equal(entryCatalog(entry()), first, 'the same entry reuses its catalog');
  assert.equal(entryCatalog(entry({ profile: FURNIDRAW_BUSINESS.entry.profile })), first, 'equal text, equal catalog');
  const respaced = entryCatalog(entry({ profile: JSON.stringify(JSON.parse(FURNIDRAW_BUSINESS.entry.profile)) }));
  assert.notEqual(respaced, first, 'a new deploy\'s profile text is resolved again');
  const narrowed = entryCatalog(entry({ profile: JSON.stringify(JSON.parse(FURNIDRAW_BUSINESS.entry.profile)),
    agreement: FURNIDRAW_BUSINESS.entry.agreement.filter(key => key !== 'ai-images') }));
  assert.notEqual(narrowed, respaced, 'a new agreement is resolved again');
  assert.equal(narrowed.features.get('ai-images').agreed, false);
});

test('a profile that does not resolve throws after logging the business id, and is never remembered', () => {
  const lines: string[] = [];
  const error = console.error;
  console.error = (line: string) => { lines.push(line); };
  try {
    assert.throws(() => entryCatalog(entry({ id: 'broken', profile: '{"schemaVersion":1,"nope":true}' })), /broken/);
    assert.throws(() => entryCatalog(entry({ id: 'broken', profile: '{' })), /broken/);
  } finally {
    console.error = error;
  }
  assert.deepEqual(lines.map(line => JSON.parse(line) as { event: string; business: string }).map(l => [l.event, l.business]),
    [['business_catalog_failed', 'broken'], ['business_catalog_failed', 'broken']]);
});

test('the Worker answers an API request on an entry whose profile does not resolve with 500 and its request id; its pages still serve', async () => {
  const index = { businesses: [{ id: 'broken', status: 'active', name: 'Broken', agreement: ['account'], profile: 'broken/profile.json',
    assets: 'broken/assets/', hosts: [] }] };
  const files: Record<string, string> = {
    '/_businesses/index.json': JSON.stringify(index),
    '/_businesses/broken/profile.json': '{"schemaVersion":1,"studio":{"name":"Broken"},"nope":true}',
  };
  const env: WorkerEnvironment = {
    BUSINESS_BASE_DOMAIN: 'studio.test',
    API_RATE_LIMITER: { limit: async () => ({ success: true }) },
    MCP_RATE_LIMITER: { limit: async () => ({ success: true }) },
    AI_RATE_LIMITER: { limit: async () => ({ success: true }) },
    ASSETS: { async fetch(request: Request) {
      const file = files[new URL(request.url).pathname];
      return file === undefined ? new Response('Not found', { status: 404 }) : new Response(file);
    } },
  };
  const logged: string[] = [];
  const error = console.error;
  console.error = (line: string) => { logged.push(line); };
  try {
    const response = await worker.fetch(new Request('https://broken.studio.test/api/credits'), env);
    assert.equal(response.status, 500);
    const body = await response.json() as { error: { code: string; reason: string } };
    assert.equal(body.error.code, 'SERVER_ERROR');
    assert.equal(body.error.reason, response.headers.get('X-Request-ID'));
    assert.equal((await worker.fetch(new Request('https://broken.studio.test/robots.txt'), env)).status, 200,
      'only an API request resolves the catalog');
  } finally {
    console.error = error;
  }
  assert.ok(logged.some(line => JSON.parse(line).event === 'business_catalog_failed' && JSON.parse(line).business === 'broken'));
});
