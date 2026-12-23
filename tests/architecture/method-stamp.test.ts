import { PLATFORM_STUDIO, withStamp } from '../helpers/platform-catalog';
import test from 'node:test';
import assert from 'node:assert/strict';
import { defineMethod, defineMethodFamily, methodRegistry } from '../../src/catalogue/domain/construction/method-registry';
import { gateByMethods } from '../../src/furniture/domain/construction/method-parameters';
import { withMethod } from '../../src/furniture/domain/construction/piece-methods';
import { defineParameter, parameterRegistry } from '../../src/furniture/domain/construction/parameter-registry';
import { PARAMETERS } from '../../src/furniture/domain/construction/parameters';
import { pieceConstructionFor } from '../../src/setup/domain/construction/piece-construction';
import { resolveCatalog, type Catalog } from '../../src/setup/domain/resolve-catalog';
import { stampNewPiece } from '../../src/furniture/domain/catalog/stamp';
import { createInitialDesign } from '../../src/furniture/domain/wardrobe/default-design';
import { createKitchenDesign } from '../../src/furniture/domain/kitchen/kitchen-design';
import type { EditorDesign } from '../../src/design/domain/wardrobe/editor-design';
import { completeProfile } from '../helpers/complete-profile';

type Raised = EditorDesign & { raiseHeightMm?: number };
const raiseHeight = defineParameter({
  key: 'raiseHeight', unit: 'mm', platform: { min: 20, max: 80, step: 1 }, levels: ['business', 'piece'], group: 'backs',
  label: 'Raise height', help: 'How far a raised base lifts the piece off the floor.',
  saved: (d) => (d as Raised).raiseHeightMm,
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
  assert.equal(gateByMethods(PARAMETERS, methodRegistry([], [])), PARAMETERS, 'with no method, the list comes back as it was');
  assert.equal(gateByMethods(PARAMETERS).find(parameter => parameter.key === 'plinthHeight'), PARAMETERS.find(parameter => parameter.key === 'plinthHeight'),
    'a parameter no platform method declares is not gated');
  const gated = gateByMethods([...PARAMETERS, raiseHeight], methods);
  assert.equal(gated.find(parameter => parameter.key === 'plinthHeight'), PARAMETERS.find(parameter => parameter.key === 'plinthHeight'));
  assert.notEqual(gated.at(-1), raiseHeight);
});

test('method stamp · a method\'s parameter applies only while it is the piece\'s', () => {
  const wardrobe = createInitialDesign();
  const construction = pieceConstructionFor(parameters.PARAMETERS, parameters.param);
  assert.equal(parameters.applies(PLATFORM_STUDIO, wardrobe, 'raiseHeight'), false, 'the default method is flat');
  assert.equal('raiseHeight' in construction(PLATFORM_STUDIO, wardrobe), false);
  const raised = withMethod(wardrobe, 'test-base', 'raised');
  assert.equal(parameters.applies(PLATFORM_STUDIO, raised, 'raiseHeight'), true);
  assert.equal(construction(PLATFORM_STUDIO, raised).raiseHeight, 40);
  assert.equal(parameters.applies(PLATFORM_STUDIO, withMethod(raised, 'test-base', 'flat'), 'raiseHeight'), false);
  assert.equal(parameters.applies(PLATFORM_STUDIO, createKitchenDesign(PLATFORM_STUDIO, 'base'), 'raiseHeight'), false, 'the family does not apply to kitchen units');
});

test('method stamp · the business default method is stamped, then its own parameter', () => {
  const profile = completeProfile({
    methods: { 'test-base': { defaults: { wardrobe: 'raised' } } },
    parameters: { raiseHeight: { defaults: { wardrobe: 60 } } },
  }, registries);
  const result = resolveCatalog(profile, { business: 'raised', registries });
  assert.ok(result.ok, JSON.stringify(!result.ok && result.problems));
  const { design, skipped } = stampNewPiece(withStamp(PLATFORM_STUDIO, result.catalog as unknown as Catalog), createInitialDesign());
  assert.deepEqual(skipped, []);
  assert.deepEqual(design.construction?.methods, { 'test-base': 'raised' });
  assert.equal((design as Raised).raiseHeightMm, 60, 'stamped after its method');
  const kitchen = stampNewPiece(withStamp(PLATFORM_STUDIO, result.catalog as unknown as Catalog), createKitchenDesign(PLATFORM_STUDIO, 'base')).design;
  assert.equal(kitchen.construction?.methods, undefined, 'no method for a kind the family does not apply to');
});

test('method stamp · a method the piece already reads is never written, nor a parameter of a method the piece does not have', () => {
  const profile = completeProfile({ parameters: { raiseHeight: { defaults: { wardrobe: 60 } } } }, registries);
  const result = resolveCatalog(profile, { business: 'flat', registries });
  assert.ok(result.ok, JSON.stringify(!result.ok && result.problems));
  const { design } = stampNewPiece(withStamp(PLATFORM_STUDIO, result.catalog as unknown as Catalog), createInitialDesign());
  assert.equal(design.construction?.methods, undefined);
  assert.equal((design as Raised).raiseHeightMm, undefined);
  assert.deepEqual(resolveCatalog(completeProfile({ parameters: { raiseHeight: { defaults: { kitchen: 60 } } } }, registries), { business: 'flat', registries }),
    { ok: false, problems: [{ path: 'parameters.raiseHeight.defaults.kitchen', message: 'this parameter does not apply to this kind' }] });
});
