import { PLATFORM_STUDIO } from '../helpers/platform-catalog';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { buildFromSpec } from '../../src/spec/application/build-from-spec';
import { specOffer } from '../../src/spec/application/spec-offer';
import type { BusinessProfile } from '../../src/setup/domain/business-profile';
import { resolveCatalog } from '../../src/setup/domain/resolve-catalog';
import type { DesignSpec } from '../../src/spec/domain/design-spec';
import type { SlidingFronts } from '../../src/furniture/domain/wardrobe/front-styles';
import { slidingSetup } from '../../src/furniture/domain/wardrobe/sliding-doors';
import { deserializeBusinessProfile } from '../../src/setup/infrastructure/serialization/business-profile-codec';
import { changeCollections } from '../helpers/complete-profile';
import { type CollectionChoice } from '../../src/setup/domain/resolve-collection';

/** B83: a design spec's sliding doors keep to what the business offers, as the sliding commands do: a leaf build or gear it
 * does not offer is refused at its path, naming what it offers, and `{}` starts on what it offers (slidingStart). */
const minimal = () => structuredClone(deserializeBusinessProfile(readFileSync(new URL('../fixtures/businesses/minimal.json', import.meta.url), 'utf8'))) as
  BusinessProfile & { collections: Record<string, unknown> };
const offerOf = (collections: Record<string, CollectionChoice>) => {
  const profile = changeCollections(minimal(), collections);
  const resolved = resolveCatalog(profile, { business: 'minimal' });
  if (resolved.ok === false) throw new Error(resolved.problems.map(p => `${p.path}: ${p.message}`).join(', '));
  return specOffer(resolved.catalog);
};
const BOARD_ONLY = offerOf({ 'sliding-leaf-builds': { allow: ['board'] } });
const TOP_HUNG = offerOf({ 'sliding-systems': { allow: ['top-hung-double'] } });
const spec = (sliding: SlidingFronts) => ({ specVersion: 1, wardrobes: [{ width: 200, height: 220, depth: 60, doors: 'hinged', fronts: { sliding } }] }) as unknown as DesignSpec;
const build = (sliding: SlidingFronts, offer: ReturnType<typeof specOffer>) => buildFromSpec(spec(sliding), 'sliding', { offer });

test('an aluminium build the business does not offer is refused at .fronts.sliding.build, naming board', () => {
  const result = build({ build: 'aluminium' }, BOARD_ONLY);
  assert.equal(result.ok, false);
  assert.deepEqual(result.ok ? [] : result.problems, [{ path: 'wardrobes[0].fronts.sliding.build', message: 'Aluminium frame is not offered here: use board.' }]);
  assert.ok(build({ build: 'board' }, BOARD_ONLY).ok);
});

test('a carriage or track count whose system is not offered is refused at .fronts.sliding.carriage', () => {
  for (const sliding of [{ carriage: 'bottom' }, { leaves: 3, tracks: 3 }] as const) {
    const result = build(sliding, TOP_HUNG);
    assert.equal(result.ok, false, JSON.stringify(sliding));
    const problems = result.ok ? [] : result.problems;
    assert.equal(problems[0]?.path, 'wardrobes[0].fronts.sliding.carriage', JSON.stringify(sliding));
    assert.match(problems[0]!.message, / is not offered here: use top-hung-double\.$/);
  }
});

test('{} starts on what the business offers: top-hung where it offers only top-hung gear', () => {
  const result = build({}, TOP_HUNG);
  assert.ok(result.ok, JSON.stringify(result));
  const piece = result.project.wardrobes[0]!;
  assert.equal(piece.fronts?.sliding?.carriage, 'top');
  assert.equal(slidingSetup(PLATFORM_STUDIO, piece as never).system.key, 'top-hung-double');
  const board = build({}, BOARD_ONLY);
  assert.ok(board.ok);
  assert.deepEqual(board.project.wardrobes[0]!.fronts?.sliding, {}, 'the platform start: board leaves, bottom-running');
});

test('a business that offers no sliding system offers no sliding doors to a spec', () => {
  const result = build({}, offerOf({ 'sliding-systems': { allow: [] } }));
  assert.deepEqual(result.ok ? [] : result.problems, [{ path: 'wardrobes[0].fronts.sliding', message: 'Sliding doors are not offered here.' }]);
});
