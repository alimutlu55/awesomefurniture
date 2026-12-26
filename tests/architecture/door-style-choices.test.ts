import { FRONT_STYLES, madeIn } from '../../src/catalogue/domain/wardrobe/front-style-items';
import { PLATFORM_STUDIO } from '../helpers/platform-catalog';
import assert from 'node:assert/strict';
import test from 'node:test';
import { createDesignCommands } from '../../src/planner/application/commands/design-commands';
import { createKitchenDesign } from '../../src/furniture/domain/kitchen/kitchen-design';
import { createEditorState } from '../../src/furniture/application/projects/editor-state';
import { defaultMaterials, resolveMaterials } from '../../src/catalogue/domain/materials/configured-materials';
import { frontStyle, frontsProblems, madeStyle } from '../../src/furniture/domain/wardrobe/front-styles';
import { getDecor } from '../../src/catalogue/domain/materials/decor-catalog';
import { resolveHandle } from '../../src/catalogue/domain/wardrobe/handles';
import { styleBlock, styleCard } from '../../src/furniture/presentation/front-style-cards';
import { worked } from '../helpers/worked';

function wardrobe() {
  const state = createEditorState(PLATFORM_STUDIO);
  Object.assign(state, { w: 100, n: 1, doors: 'hinged', materials: defaultMaterials(), secs: [[]] });
  let steps = 0;
  const edit = createDesignCommands(PLATFORM_STUDIO, worked(() => state), { checkpoint: () => { steps++; } }, { fittings: undefined, items: PLATFORM_STUDIO, limits: PLATFORM_STUDIO.limits });
  return { state, edit, steps: () => steps };
}

test('new doors inherit the last finish chosen on an open wardrobe', () => {
  for (const add of ['hinged', 'bay', 'draw', 'sliding']) {
    const { state, edit } = wardrobe();
    Object.assign(state, { doors: 'none', w: 116 });
    assert.ok(edit.setOwnDecor('carcass', 'egger-w1100-st9'));
    assert.ok(edit.setOwnDecor('carcass', 'egger-u963-st9'));
    if (add === 'hinged') edit.setDoors('hinged');
    if (add === 'bay') edit.layOutDoors('bay');
    if (add === 'draw') edit.putDoorOn('0.0');
    if (add === 'sliding') assert.ok(edit.setSlidingDoors({ leaves: 2 }));
    assert.equal(state.doors, 'hinged', add);
    assert.equal(resolveMaterials(state).frontDecorId, 'egger-u963-st9', add);
  }
});

test('kitchen doors take the open cabinet finish, while existing fronts stay independent', () => {
  const { state, edit, steps } = wardrobe();
  Object.assign(state, createKitchenDesign(PLATFORM_STUDIO, 'base', undefined, true));
  assert.ok(edit.setOwnDecor('carcass', 'egger-h3734-st9'));
  assert.equal(steps(), 1);
  edit.setDoors('hinged');
  assert.equal(resolveMaterials(state).frontDecorId, 'egger-h3734-st9');
  assert.ok(edit.setOwnDecor('carcass', 'egger-u963-st9'));
  assert.equal(resolveMaterials(state).frontDecorId, 'egger-h3734-st9');
});

test('a deliberately different front finish survives removing and adding doors', () => {
  const { state, edit } = wardrobe();
  assert.ok(edit.setOwnDecor('fronts', 'egger-h3734-st9'));
  edit.setDoors('none');
  assert.ok(edit.setOwnDecor('carcass', 'egger-u963-st9'));
  edit.setDoors('hinged');
  assert.equal(resolveMaterials(state).frontDecorId, 'egger-h3734-st9');
});

test('a style card cannot silently replace the selected board', () => {
  const current = getDecor(PLATFORM_STUDIO, 'egger-h1318-st10'), style = frontStyle(PLATFORM_STUDIO, 'arched')!;
  const card = styleCard(style, style.name, 'style-key', undefined, { current, shapes: [] });
  assert.doesNotMatch(card, /data-style-finish/);
  assert.match(card, /disabled/);
  assert.match(card, /Needs another finish|Needs matte colour or real wood|Needs a plain or wood finish/);
});

test('whole cabinet and individual door styles keep the selected finishes and their links', () => {
  const { state, edit, steps } = wardrobe();
  const original = structuredClone(state.materials);
  assert.ok(edit.setFrontStyle('slim'));
  assert.equal(madeStyle(PLATFORM_STUDIO, state).key, 'slim');
  assert.deepEqual(state.materials, original);
  assert.ok(edit.setLeafDecor('0.0.0', 'egger-u963-st9', true));
  assert.ok(edit.setLeafStyle('0.0.0', 'shaker'));
  const leaf = state.fronts!.leaves!['0.0.0']!;
  assert.equal(leaf.decor, 'egger-u963-st9');
  assert.equal(madeStyle(PLATFORM_STUDIO, state, leaf.decor, leaf.style).key, 'shaker');
  assert.ok(edit.setLeafStyle('0.0.0', null));
  assert.deepEqual(state.fronts!.leaves!['0.0.0'], { decor: 'egger-u963-st9' });
  assert.deepEqual(state.materials, original);
  assert.equal(steps(), 4);
});

test('resetting one style keeps its own board valid when the cabinet style needs a different finish', () => {
  const { state, edit } = wardrobe();
  assert.ok(edit.setOwnDecor('fronts', 'egger-u963-st9'));
  assert.ok(edit.setFrontStyle('fluted'));
  assert.ok(edit.setLeafDecor('0.0.0', 'egger-h3734-st9', true));
  assert.ok(edit.setLeafStyle('0.0.0', 'slim'));
  assert.ok(edit.setLeafStyle('0.0.0', null));
  assert.equal(state.fronts!.leaves!['0.0.0']!.decor, 'egger-h3734-st9');
  assert.deepEqual(frontsProblems(PLATFORM_STUDIO, state.fronts!, 1), []);
});

test('the card for every solid finish offers only styles made in that finish', () => {
  const boards = PLATFORM_STUDIO.offered('materials').map(entry => entry.item);
  for (const current of boards.filter(d => d.allowedZones.includes('fronts') && d.category !== 'glass_mirror')) {
    for (const style of FRONT_STYLES) {
      const card = styleCard(style, style.name, 'style-key', style.key, { current, shapes: [] });
      assert.doesNotMatch(card, /data-style-finish/);
      assert.equal(card.includes(' disabled'), !madeIn(style, current), current.name + ' ' + style.name);
      assert.equal(card.includes('aria-pressed="true"'), madeIn(style, current));
      assert.equal(styleBlock(style, { current, shapes: [] })?.by, madeIn(style, current) ? undefined : 'finish');
    }
  }
  assert.deepEqual(styleBlock(frontStyle(PLATFORM_STUDIO, 'arched')!, { current: getDecor(PLATFORM_STUDIO, 'egger-u963-st9'),
    shapes: [{ width: 21, height: 100, rectangular: true }] }), { by: 'shape', reason: 'Doesn’t fit' });
});

test('glass and mirror stay valid when changed before or after a routed cabinet style', () => {
  for (const decor of ['agc-glass-planibel-grey-float', 'agc-glass-mirox-silver-mnge']) {
    const { state, edit, steps } = wardrobe();
    assert.ok(edit.setLeafDecor('0.0.0', decor, true));
    assert.ok(edit.setOwnDecor('fronts', 'egger-u963-st9'));
    assert.ok(edit.setFrontStyle('fluted'));
    assert.equal(madeStyle(PLATFORM_STUDIO, state).key, 'fluted');
    assert.equal(state.fronts!.leaves!['0.0.0']!.decor, decor);
    assert.deepEqual(frontsProblems(PLATFORM_STUDIO, state.fronts!, 1), []);
    assert.ok(edit.setLeafStyle('0.0.1', 'slim'));
    assert.ok(edit.setLeafDecor('0.0.1', decor, true));
    assert.deepEqual(frontsProblems(PLATFORM_STUDIO, state.fronts!, 1), []);
    assert.equal(steps(), 5);
    assert.ok(edit.setLeafDecor('0.0.1', null, true));
    assert.ok(edit.setLeafStyle('0.0.1', null));
    assert.deepEqual(state.fronts!.leaves!['0.0.1'], {});
  }
});

test('choosing a metal pull from push to open changes the finish, kind and size together', () => {
  const { state, edit, steps } = wardrobe();
  assert.ok(edit.setHandleFinish('handleless_tip_on'));
  assert.ok(edit.setHandle('bridge', 192, 'dark_bronze'));
  const h = resolveHandle(PLATFORM_STUDIO, state.materials);
  assert.deepEqual([h.kind.key, h.size, h.finish, h.none], ['bridge', 192, 'dark_bronze', false]);
  assert.equal(steps(), 2);
});

test('a pull-down rail put in by hand goes in, and the wardrobe takes them from then on', () => {
  const { state, edit } = wardrobe();
  Object.assign(state, { h: 240, d: 64, secs: [[]] });
  assert.equal(!!state.profile.allowLift, false);
  edit.addMod0('lift');
  assert.deepEqual(state.secs[0]!.map(it => it.k), ['lift']);
  assert.equal(state.profile.allowLift, true);
});
