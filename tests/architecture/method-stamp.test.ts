import test from 'node:test';
import assert from 'node:assert/strict';
import { defineMethod, defineMethodFamily, methodRegistry } from '../../src/domain/construction/method-registry';
import { gateByMethods } from '../../src/domain/construction/method-parameters';
import { withMethod } from '../../src/domain/construction/piece-methods';
import { defineParameter, parameterRegistry } from '../../src/domain/construction/parameter-registry';
import { PARAMETERS } from '../../src/domain/construction/parameters';
import { pieceConstructionFor } from '../../src/domain/construction/piece-construction';
import { resolveCatalog, type Catalog } from '../../src/domain/catalog/resolve-catalog';
import { platformCatalog } from '../../src/domain/catalog/platform-catalog';
import { catalogPort } from '../../src/domain/catalog/catalog-port';
import { stampNewPiece } from '../../src/domain/catalog/stamp';
import { createInitialDesign } from '../../src/domain/wardrobe/default-design';
import { createKitchenDesign } from '../../src/domain/kitchen/kitchen-design';
import type { EditorDesign } from '../../src/domain/wardrobe/editor-design';

type Raised = EditorDesign & { raiseHeightMm?: number };
const raiseHeight = defineParameter({
  key: 'raiseHeight', unit: 'mm', platform: { min: 20, max: 80, step: 1 }, levels: ['business', 'piece'], group: 'backs',
  label: 'Raise height', help: 'How far a raised base lifts the piece off the floor.',
  saved: d => (d as Raised).raiseHeightMm,
  fallback: () => 40,
  assign: (d, raiseHeightMm) => ({ ...d, raiseHeightMm }) as Raised,
  appliesTo: () => true,
});
const methods = methodRegistry([
  defineMethodFamily({ key: 'test-base', label: 'Test base', appliesTo: module => module.autoDesign, default: 'flat' }),
], [
  defineMethod({ family: 'test-base', key: 'flat', label: 'Flat', model3d: 'test-flat' }),
  defineMethod({ family: 'test-base', key: 'raised', label: 'Raised', model3d: 'test-raised', parameters: ['raiseHeight'] }),
]);
const parameters = parameterRegistry(gateByMethods([...PARAMETERS, raiseHeight] as const, methods));
const registries = { parameters: parameters.PARAMETERS, methods };

test('method stamp · nothing is gated when no method declares a parameter', () => {
  assert.equal(gateByMethods(PARAMETERS), PARAMETERS, 'the platform list comes back as it was');
  const gated = gateByMethods([...PARAMETERS, raiseHeight], methods);
  assert.equal(gated.find(parameter => parameter.key === 'plinthHeight'), PARAMETERS.find(parameter => parameter.key === 'plinthHeight'));
  assert.notEqual(gated.at(-1), raiseHeight);
});

test('method stamp · a method\'s parameter applies only while it is the piece\'s', () => {
  const wardrobe = createInitialDesign();
  const construction = pieceConstructionFor(parameters.PARAMETERS, parameters.param);
  assert.equal(parameters.applies(wardrobe, 'raiseHeight'), false, 'the default method is flat');
  assert.equal('raiseHeight' in construction(wardrobe), false);
  const raised = withMethod(wardrobe, 'test-base', 'raised');
  assert.equal(parameters.applies(raised, 'raiseHeight'), true);
  assert.equal(construction(raised).raiseHeight, 40);
  assert.equal(parameters.applies(withMethod(raised, 'test-base', 'flat'), 'raiseHeight'), false);
  assert.equal(parameters.applies(createKitchenDesign('base'), 'raiseHeight'), false, 'the family does not apply to kitchen units');
});

test('method stamp · the business default method is stamped, then its own parameter', () => {
  const profile = {
    schemaVersion: 1,
    methods: { 'test-base': { defaults: { wardrobe: 'raised' } } },
    parameters: { raiseHeight: { defaults: { wardrobe: 60 } } },
  } as const;
  const result = resolveCatalog(profile, { business: 'raised', registries });
  assert.ok(result.ok, JSON.stringify(!result.ok && result.problems));
  const { design, skipped } = stampNewPiece(createInitialDesign(), result.catalog as unknown as Catalog);
  assert.deepEqual(skipped, []);
  assert.deepEqual(design.construction?.methods, { 'test-base': 'raised' });
  assert.equal((design as Raised).raiseHeightMm, 60, 'stamped after its method');
  const kitchen = stampNewPiece(createKitchenDesign('base'), result.catalog as unknown as Catalog).design;
  assert.equal(kitchen.construction?.methods, undefined, 'no method for a kind the family does not apply to');
});

test('method stamp · a platform default is never stamped, nor a parameter of a method the piece does not have', () => {
  const profile = { schemaVersion: 1, parameters: { raiseHeight: { defaults: { wardrobe: 60 } } } } as const;
  const result = resolveCatalog(profile, { business: 'flat', registries });
  assert.ok(result.ok, JSON.stringify(!result.ok && result.problems));
  const { design } = stampNewPiece(createInitialDesign(), result.catalog as unknown as Catalog);
  assert.equal(design.construction?.methods, undefined);
  assert.equal((design as Raised).raiseHeightMm, undefined);
  assert.deepEqual(resolveCatalog({ schemaVersion: 1, parameters: { raiseHeight: { defaults: { kitchen: 60 } } } }, { business: 'flat', registries }),
    { ok: false, problems: [{ path: 'parameters.raiseHeight.defaults.kitchen', message: 'this parameter does not apply to this kind' }] });
});

test('method stamp · the public app stamps no method', () => {
  const port = catalogPort(platformCatalog());
  for (const fresh of [createInitialDesign(), createKitchenDesign('base')]) {
    const { design } = stampNewPiece(fresh, port.stamp);
    assert.equal(design.construction?.methods, undefined);
  }
});
