import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import test from 'node:test';
import { installCatalog, installedCatalogSource } from '../../src/domain/catalog/active-catalog';
import { withRegistryItems } from '../../src/domain/catalog/registry-items';
import { COLLECTIONS } from '../../src/domain/catalog/collections';
import { findHinge } from '../../src/domain/wardrobe/hinges';
import { fixtureBusiness, resolvedSummary } from './resolve-scope';

/**
 * B87: `resolveCatalog` never reads the installed catalog. It runs inside `withRegistryItems`, whose `whileResolving`
 * makes every lookup answer the registries' own items for the resolve only, then restores the installed items, also when
 * the run throws. Own file: it installs joinery for the whole process; the reference results come from a child process
 * with nothing installed.
 */
const OWN_HINGE = 'b:joinery:blum-110';
const RESOLVED = ['minimal', 'kitchen-studio'] as const;

function summariesWithNothingInstalled(): Record<string, unknown> {
  const code = `
    import { fixtureBusiness, resolvedSummary } from './tests/architecture/resolve-scope.ts';
    import { siteEntry } from './scripts/lib/site-entry.ts';
    import { installedCatalogSource } from './src/domain/catalog/active-catalog.ts';
    const out = Object.fromEntries(${JSON.stringify(RESOLVED)}.map(id => [id, resolvedSummary(fixtureBusiness(id))]));
    out.furnidraw = resolvedSummary((await siteEntry()).source);
    out.installed = installedCatalogSource() !== undefined;
    process.stdout.write(JSON.stringify(out));
  `;
  const run = spawnSync(process.execPath, ['--import', 'tsx', '--input-type=module', '-e', code], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  assert.equal(run.status, 0, run.stderr);
  return JSON.parse(run.stdout);
}

test('with joinery installed, other profiles resolve as with nothing installed, and lookups read joinery again after', async () => {
  const reference = summariesWithNothingInstalled();
  assert.equal(reference.installed, false);
  installCatalog(fixtureBusiness('joinery'));
  assert.equal(findHinge(OWN_HINGE)?.key, OWN_HINGE);
  const { siteEntry } = await import('../../scripts/lib/site-entry');
  const here: Record<string, unknown> = Object.fromEntries(RESOLVED.map(id => [id, resolvedSummary(fixtureBusiness(id))]));
  here.furnidraw = resolvedSummary((await siteEntry()).source);
  for (const id of [...RESOLVED, 'furnidraw']) {
    assert.ok(!('problems' in (here[id] as object)), `${id} resolves`);
    assert.deepEqual(JSON.parse(JSON.stringify(here[id])), reference[id], `${id} resolves alike whatever is installed`);
  }
  // After each resolve the lookups read the installed catalog again: joinery's own hinge.
  assert.equal(findHinge(OWN_HINGE)?.key, OWN_HINGE);
  assert.equal(installedCatalogSource()?.business, 'joinery');
});

test('a resolve scope that throws restores the installed items', () => {
  installCatalog(fixtureBusiness('joinery'));
  let inside: unknown = 'not run';
  assert.throws(() => withRegistryItems('scope-test', COLLECTIONS, () => {
    // Inside the scope the lookups answer the registries' items: joinery's own hinge is not one of them.
    inside = findHinge(OWN_HINGE);
    throw new Error('the run failed');
  }), /the run failed/);
  assert.equal(inside, undefined);
  assert.equal(findHinge(OWN_HINGE)?.key, OWN_HINGE);
  // Nested scopes restore the outer one.
  withRegistryItems('outer', COLLECTIONS, () => {
    assert.throws(() => withRegistryItems('inner', COLLECTIONS, () => { throw new Error('inner'); }), /inner/);
    assert.equal(findHinge(OWN_HINGE), undefined, 'back in the outer scope');
    assert.equal(findHinge('standard')?.key, 'standard');
  });
  assert.equal(findHinge(OWN_HINGE)?.key, OWN_HINGE);
});
