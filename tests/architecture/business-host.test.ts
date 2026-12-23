import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { buildBusinessDirectory } from '../../scripts/business-directory';
import { hostEntry, isBusinessRecordId, isHostName, isHostSuffix, type HostTable } from '../../src/setup/domain/business/business-host';
import {
  BUSINESS_ASSETS_PREFIX,
  businessAssetRelativePath,
  createFileBusinessDirectory,
} from '../../src/setup/infrastructure/business/file-business-directory';

/** A host table as the built index gives it: furnidraw's own hosts, the development mapping, and label records. */
const TABLE: HostTable = {
  records: [
    { id: 'furnidraw', hosts: ['furnidraw.com', 'www.furnidraw.com'] },
    { id: 'joinery', hosts: [] },
    { id: 'kitchen-studio' },
    { id: 'a', hosts: [] },
    { id: 'b1-2c', hosts: [] },
  ],
  development: { entry: 'furnidraw', hosts: ['localhost', '127.0.0.1', '[::1]'], hostSuffixes: ['.workers.dev'] },
};

test('hostEntry names the entry of a record\'s own host, a development host and a label host (B89)', () => {
  const base = 'studio.furnidraw.com';

  // A record's own hosts, and the development hosts mapped to furnidraw.
  for (const host of [
    'furnidraw.com',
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
    assert.deepEqual(hostEntry(host, TABLE, base), { kind: 'entry', id: 'furnidraw' }, `expected furnidraw for ${host}`);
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
    assert.deepEqual(hostEntry(host, TABLE, base), { kind: 'entry', id }, `expected entry ${id} for ${host}`);
  }

  // A record's other hosts name its first, its canonical address, which the Worker redirects to (www to bare).
  for (const host of ['www.furnidraw.com', 'WWW.furnidraw.com:443']) {
    assert.deepEqual(hostEntry(host, TABLE, base), { kind: 'entry', id: 'furnidraw', canonicalHost: 'furnidraw.com' }, host);
  }

  // Without baseDomain, only .localhost label hosts match.
  assert.deepEqual(hostEntry('joinery.localhost:5173', TABLE, ''), { kind: 'entry', id: 'joinery' });
  assert.deepEqual(hostEntry('joinery.studio.furnidraw.com', TABLE, ''), { kind: 'unknown' });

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
    '.workers.dev',
    'example.com',
    'unknown.localhost',
    'bad--id.localhost',
    '-leading.localhost',
    'trailing-.localhost',
    'has_underscore.localhost',
    `${'a'.repeat(41)}.localhost`,
    'joinery.localhost:notaport',
  ]) {
    assert.deepEqual(hostEntry(host, TABLE, base), { kind: 'unknown' }, `expected unknown for ${host}`);
  }
});

test('hostEntry checks a record\'s own host, then development, then a label; a source without development serves none (B89)', () => {
  // A record's own host wins over a development suffix.
  const owned: HostTable = { ...TABLE, records: [...TABLE.records, { id: 'preview', hosts: ['preview.workers.dev'] }] };
  assert.deepEqual(hostEntry('preview.workers.dev', owned), { kind: 'entry', id: 'preview' });
  assert.deepEqual(hostEntry('other.workers.dev', owned), { kind: 'entry', id: 'furnidraw' });
  // Without a development mapping no development host is served.
  const production: HostTable = { records: TABLE.records };
  for (const host of ['localhost', '127.0.0.1', '[::1]', 'preview.furnidraw.workers.dev']) {
    assert.deepEqual(hostEntry(host, production), { kind: 'unknown' }, host);
  }
  assert.deepEqual(hostEntry('furnidraw.com', production), { kind: 'entry', id: 'furnidraw' });
  assert.deepEqual(hostEntry('joinery.localhost', production), { kind: 'entry', id: 'joinery' });
  // A record with hosts is never served on its label, whatever its id.
  const labelled: HostTable = { records: [{ id: 'joinery', hosts: ['joinery.example'] }] };
  assert.deepEqual(hostEntry('joinery.localhost', labelled), { kind: 'unknown' });
  assert.deepEqual(hostEntry('joinery.studio.example', labelled, 'studio.example'), { kind: 'unknown' });
  assert.deepEqual(hostEntry('JOINERY.example:8443', labelled), { kind: 'entry', id: 'joinery' });
});

test('isHostName and isHostSuffix take exact lowercase hosts only (B89)', () => {
  for (const host of ['furnidraw.com', 'www.furnidraw.com', 'localhost', '127.0.0.1', '[::1]', 'a-b.c']) {
    assert.equal(isHostName(host), true, host);
  }
  for (const host of ['', 'Furnidraw.com', 'furnidraw.com:443', 'https://furnidraw.com', '*.furnidraw.com', 'furnidraw.com.', '-a.com', 'a..b', 'a/b', '[::1]:80', 7]) {
    assert.equal(isHostName(host), false, String(host));
  }
  assert.equal(isHostSuffix('.workers.dev'), true);
  for (const suffix of ['workers.dev', '.', '..workers.dev', '*.workers.dev', '.Workers.dev']) assert.equal(isHostSuffix(suffix), false, suffix);
});

test('a record id is the pattern alone: furnidraw is a record, served on its hosts and never on a label (B86, B89)', () => {
  for (const id of ['furnidraw', 'joinery', 'kitchen-studio', 'a', 'b1-2c', 'a'.repeat(40)]) {
    assert.equal(isBusinessRecordId(id), true, `expected a valid record id: ${id}`);
  }
  for (const id of ['', 'Furnidraw', 'bad--id', '-leading', 'trailing-', 'has_underscore', 'a.b', 'a'.repeat(41)]) {
    assert.equal(isBusinessRecordId(id), false, `expected an invalid record id: ${id}`);
  }
  assert.deepEqual(hostEntry('furnidraw.localhost', TABLE), { kind: 'unknown' });
  assert.deepEqual(hostEntry('furnidraw.studio.furnidraw.com', TABLE, 'studio.furnidraw.com'), { kind: 'unknown' });
});

test('createFileBusinessDirectory answers every host from the built index (B89)', async () => {
  const out = mkdtempSync(join(tmpdir(), 'furnidraw-host-test-'));
  try {
    await buildBusinessDirectory({ sourceDirs: [resolve('businesses'), resolve('tests/fixtures/businesses')], outputDir: out });
    const root = join(out, '_businesses');
    const reads: string[] = [];
    const directory = createFileBusinessDirectory({
      read: async relativePath => {
        reads.push(relativePath);
        try { return await readFile(resolve(root, relativePath), 'utf8'); } catch { return null; }
      },
      baseDomain: 'studio.furnidraw.com',
    });

    for (const host of ['furnidraw.com', 'www.furnidraw.com', 'localhost:5173', 'preview.furnidraw.workers.dev']) {
      const answer = await directory.byHost(host);
      assert.equal(answer.kind, 'entry', host);
      if (answer.kind === 'entry') {
        assert.equal(answer.entry.id, 'furnidraw', host);
        assert.ok(answer.entry.agreement.includes('marketing-site'));
        assert.equal(answer.entry.profile, readFileSync(resolve('businesses/furnidraw/profile.json'), 'utf8'));
        assert.equal(answer.canonicalHost, host === 'www.furnidraw.com' ? 'furnidraw.com' : undefined, host);
      }
    }

    const joinery = await directory.byHost('joinery.localhost:5173');
    assert.equal(joinery.kind, 'entry');
    if (joinery.kind === 'entry') {
      assert.equal(joinery.entry.id, 'joinery');
      assert.equal(joinery.entry.assets, BUSINESS_ASSETS_PREFIX);
      assert.ok(joinery.entry.agreement.includes('studio'));
      assert.ok(!joinery.entry.agreement.includes('credits'));
      // Since B38 a pilot record may agree accounts and sharing; joinery does.
      assert.ok(joinery.entry.agreement.includes('account'));
      assert.ok(joinery.entry.agreement.includes('sharing'));
      assert.equal(joinery.entry.profile, readFileSync(resolve('tests/fixtures/businesses/joinery.json'), 'utf8'));
    }

    const byBase = await directory.byHost('kitchen-studio.studio.furnidraw.com');
    assert.equal(byBase.kind === 'entry' && byBase.entry.id, 'kitchen-studio');

    assert.deepEqual(await directory.byHost('closed.localhost:4173'), { kind: 'unavailable', name: 'Closed Workshop' });
    assert.deepEqual(await directory.byHost('unknown.localhost:5173'), { kind: 'unknown' });
    assert.deepEqual(await directory.byHost('furnidraw.localhost:5173'), { kind: 'unknown' });
    assert.deepEqual(await directory.byHost('furnidraw.studio.furnidraw.com'), { kind: 'unknown' });
    assert.deepEqual(await directory.byHost('a.joinery.localhost:5173'), { kind: 'unknown' });

    // The index and each profile are read once by one directory.
    assert.deepEqual(reads.filter(path => path === 'index.json'), ['index.json']);
    assert.deepEqual(reads.filter(path => path === 'furnidraw/profile.json'), ['furnidraw/profile.json']);
  } finally {
    rmSync(out, { recursive: true, force: true });
  }
});

test('a missing or unreadable index answers unknown for every host, furnidraw.com included (B89, fail closed)', async () => {
  for (const raw of [null, '{ not json', '{"records":[]}', 'null']) {
    const directory = createFileBusinessDirectory({ read: async () => raw });
    for (const host of ['furnidraw.com', 'www.furnidraw.com', 'localhost', 'joinery.localhost']) {
      assert.deepEqual(await directory.byHost(host), { kind: 'unknown' }, `${String(raw)}: ${host}`);
    }
  }
  // A read that throws is not remembered: the next request tries again.
  let calls = 0;
  const flaky = createFileBusinessDirectory({
    read: async path => {
      calls++;
      if (calls === 1) throw new Error('network');
      return path === 'index.json' ? JSON.stringify({ businesses: [{ id: 'site', status: 'active', name: 'Site', agreement: [], profile: 'site/profile.json', assets: 'site/assets/', hosts: ['site.example'] }] }) : '{}';
    },
  });
  await assert.rejects(() => flaky.byHost('site.example'), /network/);
  assert.equal((await flaky.byHost('site.example')).kind, 'entry');
});

test('only a good read is remembered: a missing index or profile is read again on the next request (B89)', async () => {
  const index = JSON.stringify({ businesses: [{ id: 'site', status: 'active', name: 'Site', agreement: [], profile: 'site/profile.json', assets: 'site/assets/', hosts: ['furnidraw.com'] }] });
  const profile = JSON.stringify({ schemaVersion: 1, studio: { name: 'Site' } });
  // The first read of index.json fails (a transient ASSETS error reads as null), the second gives the index.
  const reads: string[] = [];
  const directory = createFileBusinessDirectory({
    read: async path => {
      reads.push(path);
      if (path === 'index.json') return reads.filter(p => p === path).length === 1 ? null : index;
      return profile;
    },
  });
  assert.deepEqual(await directory.byHost('furnidraw.com'), { kind: 'unknown' });
  const second = await directory.byHost('furnidraw.com');
  assert.equal(second.kind === 'entry' && second.entry.id, 'site');
  assert.equal((await directory.byHost('furnidraw.com')).kind, 'entry');
  assert.deepEqual(reads, ['index.json', 'index.json', 'site/profile.json'], 'the index and profile are read once they are good, not again');

  // The same for a profile: the first read fails, the second gives it, a third request reads nothing.
  const profileReads: string[] = [];
  const flakyProfile = createFileBusinessDirectory({
    read: async path => {
      profileReads.push(path);
      if (path === 'index.json') return index;
      return profileReads.filter(p => p === path).length === 1 ? null : profile;
    },
  });
  assert.deepEqual(await flakyProfile.byHost('furnidraw.com'), { kind: 'unknown' });
  const entry = await flakyProfile.byHost('furnidraw.com');
  assert.equal(entry.kind === 'entry' && entry.entry.profile, profile);
  assert.equal((await flakyProfile.byHost('furnidraw.com')).kind, 'entry');
  assert.deepEqual(profileReads, ['index.json', 'site/profile.json', 'site/profile.json']);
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
