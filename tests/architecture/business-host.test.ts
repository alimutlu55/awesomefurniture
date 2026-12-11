import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { businessHost, isBusinessRecordId } from '../../src/domain/business/business-host';
import {
  BUSINESS_ASSETS_PREFIX,
  businessAssetRelativePath,
  createFileBusinessDirectory,
} from '../../src/infrastructure/business/file-business-directory';

test('businessHost classifies platform, business and unknown hosts', () => {
  const base = 'studio.furnidraw.com';

  for (const host of [
    'furnidraw.com',
    'www.furnidraw.com',
    'FURNIDRAW.COM:443',
    'preview.furnidraw.workers.dev',
    'abc-123.account.workers.dev:8787',
    'localhost',
    'localhost:5173',
    '127.0.0.1',
    '127.0.0.1:4173',
    '[::1]',
    '[::1]:5173',
  ]) {
    assert.deepEqual(businessHost(host, base), { kind: 'platform' }, `expected platform for ${host}`);
  }

  for (const [host, id] of [
    ['joinery.localhost', 'joinery'],
    ['joinery.localhost:5173', 'joinery'],
    ['Kitchen-Studio.LOCALHOST:4173', 'kitchen-studio'],
    ['joinery.studio.furnidraw.com', 'joinery'],
    ['joinery.studio.furnidraw.com:443', 'joinery'],
    ['a.studio.furnidraw.com', 'a'],
    ['b1-2c.localhost', 'b1-2c'],
  ] as const) {
    assert.deepEqual(businessHost(host, base), { kind: 'business', id }, `expected business ${id} for ${host}`);
  }

  // Without baseDomain, only .localhost business hosts match.
  assert.deepEqual(businessHost('joinery.localhost:5173', ''), { kind: 'business', id: 'joinery' });
  assert.deepEqual(businessHost('joinery.studio.furnidraw.com', ''), { kind: 'unknown' });

  for (const host of [
    '',
    '   ',
    'furnidraw.localhost',
    'furnidraw.localhost:5173',
    'furnidraw.studio.furnidraw.com',
    'a.joinery.localhost',
    'a.joinery.studio.furnidraw.com',
    'studio.furnidraw.com',
    'workers.dev',
    'example.com',
    'bad--id.localhost',
    '-leading.localhost',
    'trailing-.localhost',
    'has_underscore.localhost',
    `${'a'.repeat(41)}.localhost`,
    'joinery.localhost:notaport',
  ]) {
    assert.deepEqual(businessHost(host, base), { kind: 'unknown' }, `expected unknown for ${host}`);
  }
});

test('a record id is the pattern alone: furnidraw is a record, never a host label (B86)', () => {
  for (const id of ['furnidraw', 'joinery', 'kitchen-studio', 'a', 'b1-2c', 'a'.repeat(40)]) {
    assert.equal(isBusinessRecordId(id), true, `expected a valid record id: ${id}`);
  }
  for (const id of ['', 'Furnidraw', 'bad--id', '-leading', 'trailing-', 'has_underscore', 'a.b', 'a'.repeat(41)]) {
    assert.equal(isBusinessRecordId(id), false, `expected an invalid record id: ${id}`);
  }
  assert.deepEqual(businessHost('furnidraw.localhost'), { kind: 'unknown' });
  assert.deepEqual(businessHost('furnidraw.studio.furnidraw.com', 'studio.furnidraw.com'), { kind: 'unknown' });
});

test('createFileBusinessDirectory resolves active, suspended, platform and unknown hosts from the fixture folder', async () => {
  const fixtureRoot = resolve('tests/fixtures/businesses');
  const read = async (relativePath: string): Promise<string | null> => {
    try {
      return await readFile(resolve(fixtureRoot, relativePath), 'utf8');
    } catch {
      return null;
    }
  };
  const directory = createFileBusinessDirectory({
    read,
    baseDomain: 'studio.furnidraw.com',
    indexFile: 'directory.json',
  });

  assert.deepEqual(await directory.byHost('furnidraw.com'), { kind: 'platform' });
  assert.deepEqual(await directory.byHost('localhost:5173'), { kind: 'platform' });

  const joinery = await directory.byHost('joinery.localhost:5173');
  assert.equal(joinery.kind, 'business');
  if (joinery.kind === 'business') {
    assert.equal(joinery.business.id, 'joinery');
    assert.equal(joinery.business.assets, BUSINESS_ASSETS_PREFIX);
    assert.ok(joinery.business.agreement.includes('studio'));
    assert.ok(!joinery.business.agreement.includes('credits'));
    assert.ok(!joinery.business.agreement.includes('account'));
    assert.ok(!joinery.business.agreement.includes('sharing'));
    assert.equal(joinery.business.profile, await readFile(resolve(fixtureRoot, 'joinery.json'), 'utf8'));
  }

  const byBase = await directory.byHost('kitchen-studio.studio.furnidraw.com');
  assert.equal(byBase.kind, 'business');
  if (byBase.kind === 'business') {
    assert.equal(byBase.business.id, 'kitchen-studio');
  }

  const closed = await directory.byHost('closed.localhost:4173');
  assert.deepEqual(closed, { kind: 'unavailable', name: 'Closed Workshop' });

  assert.deepEqual(await directory.byHost('unknown.localhost:5173'), { kind: 'unknown' });
  assert.deepEqual(await directory.byHost('furnidraw.localhost:5173'), { kind: 'unknown' });
  assert.deepEqual(await directory.byHost('a.joinery.localhost:5173'), { kind: 'unknown' });
});

test('businessAssetRelativePath accepts safe relative asset paths and rejects traversal or bad encoding', () => {
  assert.equal(businessAssetRelativePath('/business-assets/studio/logo.png'), 'studio/logo.png');
  assert.equal(businessAssetRelativePath('/business-assets/textures/oak.webp'), 'textures/oak.webp');
  assert.equal(businessAssetRelativePath('/business-assets/'), null);
  assert.equal(businessAssetRelativePath('/other/studio/logo.png'), null);
  assert.equal(businessAssetRelativePath('/business-assets/../other/logo.png'), null);
  assert.equal(businessAssetRelativePath('/business-assets/%2e%2e/other/logo.png'), null);
  assert.equal(businessAssetRelativePath('/business-assets/a//b.png'), null);
  assert.equal(businessAssetRelativePath('/business-assets/a\\b.png'), null);
  assert.equal(businessAssetRelativePath('/business-assets/%E0%A4%A'), null);
});
