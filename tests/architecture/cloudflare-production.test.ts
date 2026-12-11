import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import configureVite from '../../vite.config';
import { buildBusinessDirectory, includeFixtureBusinesses } from '../../scripts/business-directory';

test('Cloudflare production builds select the production database without changing development or explicit overrides', async () => {
  assert.equal(typeof configureVite, 'function');
  if (typeof configureVite !== 'function') return;
  const directory = mkdtempSync(join(tmpdir(), 'furnidraw-production-'));
  const previousDirectory = process.cwd();
  const names = ['WORKERS_CI_BRANCH', 'VITE_SUPABASE_URL', 'VITE_SUPABASE_PUBLISHABLE_KEY'] as const;
  const previous = names.map(name => process.env[name]);
  try {
    process.chdir(directory);
    for (const name of names) delete process.env[name];
    process.env.WORKERS_CI_BRANCH = 'main';
    const production = await configureVite({ command: 'build', mode: 'production' });
    assert.equal(production.define?.['import.meta.env.VITE_SUPABASE_URL'], JSON.stringify('https://yqeimymddjhqeghgpjcl.supabase.co'));
    assert.match(production.define?.['import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY'] ?? '', /sb_publishable_/);

    for (const branch of ['develop', 'feature/example', undefined]) {
      if (branch) process.env.WORKERS_CI_BRANCH = branch;
      else delete process.env.WORKERS_CI_BRANCH;
      const development = await configureVite({ command: 'build', mode: 'production' });
      assert.equal(development.define?.['import.meta.env.VITE_SUPABASE_URL'], undefined);
    }

    process.env.WORKERS_CI_BRANCH = 'main';
    process.env.VITE_SUPABASE_URL = 'https://override.supabase.co';
    process.env.VITE_SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_override';
    const overridden = await configureVite({ command: 'build', mode: 'production' });
    assert.equal(overridden.define?.['import.meta.env.VITE_SUPABASE_URL'], undefined, 'explicit Vite environment values retain precedence');
  } finally {
    process.chdir(previousDirectory);
    names.forEach((name, index) => {
      if (previous[index] === undefined) delete process.env[name];
      else process.env[name] = previous[index];
    });
    rmSync(directory, { recursive: true, force: true });
  }
});

test('a main build carries furnidraw\'s record only while non-main builds also include the fixture businesses (B86)', async () => {
  assert.equal(includeFixtureBusinesses('main'), false);
  assert.equal(includeFixtureBusinesses('develop'), true);
  assert.equal(includeFixtureBusinesses('claude/biz-B35-studio-by-address'), true);
  assert.equal(includeFixtureBusinesses(undefined), true);

  for (const [branch, ids] of [
    ['main', ['furnidraw']],
    ['develop', ['furnidraw', 'joinery', 'kitchen-studio', 'minimal', 'closed']],
  ] as const) {
    const out = mkdtempSync(join(tmpdir(), 'furnidraw-main-biz-'));
    try {
      const sourceDirs = [resolve('businesses')];
      if (includeFixtureBusinesses(branch)) sourceDirs.push(resolve('tests/fixtures/businesses'));
      await buildBusinessDirectory({ sourceDirs, outputDir: out, production: branch === 'main' });
      const emitted = JSON.parse(readFileSync(join(out, '_businesses/index.json'), 'utf8'));
      assert.deepEqual(emitted.businesses.map((b: { id: string }) => b.id), ids, branch);
      if (branch === 'main') {
        assert.deepEqual(emitted, {
          businesses: [{
            id: 'furnidraw',
            status: 'active',
            name: 'FurniDraw',
            agreement: JSON.parse(readFileSync(resolve('businesses/directory.json'), 'utf8')).businesses[0].agreement,
            profile: 'furnidraw/profile.json',
            assets: 'furnidraw/assets/',
            studio: { name: 'FurniDraw' },
            hosts: ['furnidraw.com', 'www.furnidraw.com'],
          }],
          development: { entry: 'furnidraw', hosts: ['localhost', '127.0.0.1', '[::1]'], hostSuffixes: ['.workers.dev'] },
        });
      }
    } finally {
      rmSync(out, { recursive: true, force: true });
    }
  }
});
