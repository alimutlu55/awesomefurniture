import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import test from 'node:test';
import { catalogFromSource } from '../../src/setup/domain/catalog-source';
import { studioContext } from '../../src/catalogue/domain/studio-context';
import { findHinge } from '../../src/furniture/domain/wardrobe/hinge-rules';
import { fixtureBusiness, resolvedSummary } from './resolve-scope';

/**
 * B87: `resolveCatalog` reads only the registries' own items, passed to it (`withRegistryItems`): nothing a runtime resolved
 * before changes what a profile resolves to. The reference results come from a child process that resolved nothing else.
 */
const OWN_HINGE = 'b:joinery:blum-110';
const RESOLVED = ['minimal', 'kitchen-studio'] as const;

function summariesInAFreshProcess(): Record<string, unknown> {
  const code = `
    import { fixtureBusiness, resolvedSummary } from './tests/architecture/resolve-scope.ts';
    import { siteEntry } from './scripts/lib/site-entry.ts';
    const out = Object.fromEntries(${JSON.stringify(RESOLVED)}.map(id => [id, resolvedSummary(fixtureBusiness(id))]));
    out.furnidraw = resolvedSummary((await siteEntry()).source);
    process.stdout.write(JSON.stringify(out));
  `;
  const run = spawnSync(process.execPath, ['--import', 'tsx', '--input-type=module', '-e', code], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  assert.equal(run.status, 0, run.stderr);
  return JSON.parse(run.stdout);
}

test('after joinery is resolved, other profiles resolve as in a fresh process, and joinery keeps its own items', async () => {
  const reference = summariesInAFreshProcess();
  const joinery = studioContext(catalogFromSource(fixtureBusiness('joinery')));
  assert.equal(findHinge(joinery, OWN_HINGE)?.key, OWN_HINGE);
  const { siteEntry } = await import('../../scripts/lib/site-entry');
  const here: Record<string, unknown> = Object.fromEntries(RESOLVED.map(id => [id, resolvedSummary(fixtureBusiness(id))]));
  here.furnidraw = resolvedSummary((await siteEntry()).source);
  for (const id of [...RESOLVED, 'furnidraw']) {
    assert.ok(!('problems' in (here[id] as object)), `${id} resolves`);
    assert.deepEqual(JSON.parse(JSON.stringify(here[id])), reference[id], `${id} resolves alike whatever was resolved before`);
  }
  assert.equal(findHinge(joinery, OWN_HINGE)?.key, OWN_HINGE);
});
