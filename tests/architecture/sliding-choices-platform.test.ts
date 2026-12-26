import { PLATFORM_STUDIO } from '../helpers/platform-catalog';
import assert from 'node:assert/strict';
import test from 'node:test';
import { createEditorState } from '../../src/furniture/application/projects/editor-state';
import { studioContext } from '../../src/catalogue/domain/studio-context';
import { platformCatalog } from '../../src/setup/domain/platform-catalog';
import { glassDecors } from '../../src/catalogue/domain/materials/decor-library';
import { slidingStart } from '../../src/furniture/domain/wardrobe/sliding-doors';
import { createSlidingDoorsChoices } from '../../src/doors/presentation/sliding-doors-choices';
const { slidingChoices, canStartSliding } = createSlidingDoorsChoices({ studioCtx: PLATFORM_STUDIO });

/** B83 on the public app: the sliding panel offers what it offered before the choices became collections. */
const port = studioContext(platformCatalog());
const piece = () => {
  const state = createEditorState(port);
  Object.assign(state, { w: 240, h: 240, d: 64, doors: 'hinged', fronts: { ...state.fronts, sliding: {} } });
  return state;
};

test('platform · both builds, the four layouts and the four systems are offered; a piece starts sliding as today', () => {
  assert.deepEqual(port.offered('sliding-leaf-builds').map(e => e.id), ['board', 'aluminium']);
  assert.deepEqual(port.offered('panel-layouts').map(e => e.id), ['one', 'two', 'three', 'five']);
  assert.deepEqual(port.offered('sliding-systems').map(e => e.id), ['double-track', 'triple-track', 'top-hung-double', 'top-hung-triple']);
  assert.deepEqual(slidingStart(port.offered('sliding-leaf-builds').map(e => e.id), port.offered('sliding-systems').map(e => e.item)), {});
});

test('platform · the panel shows the same cards, in the same order, with the same names', () => {
  const choices = slidingChoices(piece());
  assert.equal(choices.offered, true);
  assert.deepEqual(choices.builds.map(c => c.name), ['Plain', 'Aluminium frame']);
  assert.deepEqual(choices.layouts.map(c => c.name), ['One', 'Two', 'Three', 'Five']);
  assert.deepEqual(choices.carriages.map(c => c.name), ['Bottom-running', 'Top-hung']);
  assert.deepEqual(choices.glasses.map(c => c.key), glassDecors.map(g => g.id), 'the same glasses, in the same order');
  assert.deepEqual(choices.glasses.map(c => c.name), glassDecors.map(g => g.name.replace(/ Glass$/, '')));
  assert.ok([...choices.builds, ...choices.carriages, ...choices.glasses].every(c => !c.kept));
  assert.equal(choices.threeTracks, true, 'a 240 cm front takes three leaves, and the bottom-running gear comes in three tracks');
});

test('Sliding is offered only when the starting gear fits and the drawers can pass', () => {
  const open = { ...piece(), w: 110, h: 210, n: 1, wt: [1], fronts: {}, secs: [[]] };
  assert.ok(canStartSliding(open));
  assert.equal(canStartSliding({ ...open, w: 55 }), false);
  assert.equal(canStartSliding({ ...open, secs: [[{ k: 'drawer', h: 22 }]] }), false);
});

test('a wardrobe too shallow for sliding doors says the depth that takes them, and takes them at that depth', () => {
  const { slidingStartOf } = createSlidingDoorsChoices({ studioCtx: PLATFORM_STUDIO });
  const shallow = { ...piece(), d: 60, fronts: {}, secs: [[{ k: 'short', h: 105, y: 0 }], [], [], []] } as unknown as ReturnType<typeof piece>;
  const { offered, depth } = slidingStartOf(shallow);
  assert.equal(offered, true, 'the choice stays to see');
  assert.ok(depth && depth > 60, String(depth));
  assert.deepEqual(slidingStartOf({ ...shallow, d: depth }), { offered: true });
  assert.equal(canStartSliding(shallow), false);
});

test('under a sloped top the Sliding card says in a few words what it needs', () => {
  const { slidingStartOf } = createSlidingDoorsChoices({ studioCtx: PLATFORM_STUDIO });
  const sloped = { ...createEditorState(PLATFORM_STUDIO), w: 200, h: 230, d: 70, shape: { template: 'sloped' as const, top: [{ x: 0, y: 150 }, { x: 200, y: 230 }] } };
  assert.deepEqual(slidingStartOf(sloped), { offered: true, needs: 'Needs a flat top' });
});
