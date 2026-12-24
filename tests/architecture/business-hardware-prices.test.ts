// What a business pays for its own hardware: an optional price on any own product (a runner, a hinge, a handle, a rail),
// counted in the estimate in place of the usual price of that kind of hardware.
import { startingScene } from '../../src/editing/application/projects/editor-scene';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createSceneCommands } from '../../src/layout/application/commands/scene-commands';
import { catalogFromSource } from '../../src/setup/domain/catalog-source';
import { studioContext, type StudioContext } from '../../src/catalogue/domain/studio-context';
import { buildModel } from '../../src/build/domain/build-model';
import { hardwareEur } from '../../src/catalogue/domain/engine/catalog/price-list';
import { quote } from '../../src/build/domain/cost/quote';
import { BUILDER_PROFILES } from '../../src/build/domain/cost/builder-profiles';
import { buildProductTree } from '../../src/documents/domain/factory/product-tree';
import { compileJobHardware } from '../../src/documents/domain/factory/job-hardware';
import { presetChoice } from '../../src/furniture/domain/piece-presets';
import { HARDWARE } from '../../src/catalogue/domain/hardware/hardware-registry';
import { withHardwareVariant } from '../../src/catalogue/domain/hardware/piece-variants';
import { deserializeBusinessProfile } from '../../src/setup/infrastructure/serialization/business-profile-codec';
import { alone } from './rule-fixtures';

type Profile = { collections: Record<string, { own?: { id: string; name: string; code: string; supplier: string; priceEur?: number }[] }> };
const FILE = readFileSync(new URL('../fixtures/businesses/joinery.json', import.meta.url), 'utf8');
/** The joinery test studio, with these prices on the first own product of these collections (null: none), a plain one put
 * in where it has none. */
function studio(prices: Record<string, number | null> = {}): StudioContext {
  const profile = JSON.parse(FILE) as Profile;
  for (const [collection, price] of Object.entries(prices)) {
    const own = (profile.collections[collection]!.own ??= [{ id: 'plain', name: 'Plain', code: 'P-1', supplier: 'Test maker' }])[0]!;
    if (price === null) delete own.priceEur; else own.priceEur = price;
  }
  const source = { business: 'joinery', profile: deserializeBusinessProfile(JSON.stringify(profile)), assets: '/businesses/joinery/' };
  return studioContext(catalogFromSource(source), source);
}

test('any own product may state its price, and one that does not costs what its kind of hardware does', () => {
  const ctx = studio({ 'drawer-runners': 21.5, hinges: 4.25, handles: 12, 'wardrobe-rails': 9.9, legs: 3 }), plain = studio({ 'drawer-runners': null, 'wardrobe-rails': null });
  for (const [kind, id, price] of [['runner', 'test-runner', 21.5], ['hinge', 'blum-110', 4.25], ['handle', 'oak-bar', 12], ['rail', 'plain', 9.9], ['leg', 'sockel-120', 3]] as const) {
    assert.equal(hardwareEur(ctx, kind, undefined, `b:joinery:${id}`), price, kind);
    assert.equal(hardwareEur(plain, kind, undefined, `b:joinery:${id}`), hardwareEur(plain, kind), `${kind}: no price of its own`);
  }
  // A product of the app costs what its kind does, unless it states its own: a leg in sight, whose shapes cost differently, a hidden runner, and waste bins, each set at its own price.
  for (const entry of HARDWARE) for (const v of entry.variants ?? []) assert.equal(hardwareEur(ctx, entry.key, 1000, v.key), v.priceEur ?? hardwareEur(ctx, entry.key, 1000), `${entry.key} ${v.key}: as before`);
  assert.deepEqual([...new Set(HARDWARE.filter(entry => entry.variants?.some(v => v.priceEur !== undefined)).map(entry => entry.key))], ['runner', 'wasteBins', 'furnitureLeg']);
});

test('a chest on the business\'s own runner is estimated with that runner\'s price, by its name; on the app\'s, as before', () => {
  const ctx = studio({ 'drawer-runners': 21.5 }), scene = startingScene();
  const chest = structuredClone(createSceneCommands(() => scene, { studioCtx: ctx, report: () => {} }).addCabinet(false, 'regular', undefined, presetChoice(ctx, 'chest'))!.state);
  const lines = (design: typeof chest) => {
    const q = quote(ctx, buildModel(ctx, alone(design)), BUILDER_PROFILES[0]!, 'eur');
    return { total: q.total, runners: q.lines.filter(l => l.group === 'hardware' && /runner/i.test(l.label)) };
  };
  const app = lines(chest), own = lines(withHardwareVariant(ctx, chest, 'runner', 'b:joinery:test-runner'));
  assert.deepEqual(app.runners.map(l => [l.label, l.size, l.unitPrice]), [['Drawer runners, bottom-mounted', '400', hardwareEur(ctx, 'runner')]]);
  assert.deepEqual(own.runners.map(l => [l.label, l.size, l.qty, l.unitPrice, l.total]), [['Test runner · TEST-R30', '410', app.runners[0]!.qty, 21.5, app.runners[0]!.qty * 21.5]]);
});

test('the factory\'s purchasing list names a business\'s own runner', () => {
  const ctx = studio(), scene = startingScene();
  const chest = structuredClone(createSceneCommands(() => scene, { studioCtx: ctx, report: () => {} }).addCabinet(false, 'regular', undefined, presetChoice(ctx, 'chest'))!.state);
  const model = buildModel(ctx, alone(withHardwareVariant(ctx, chest, 'runner', 'b:joinery:test-runner')));
  const names = compileJobHardware(ctx, model, buildProductTree(ctx, model)).purchasing.filter(l => l.key === 'runner').map(l => [l.name, l.size, l.unit]);
  assert.deepEqual(names, [['Test runner · TEST-R30', '410', 'pair']]);
});
