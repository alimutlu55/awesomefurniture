import { PLATFORM_STUDIO } from '../helpers/platform-catalog';
import assert from 'node:assert/strict';
import test from 'node:test';
import { createDesignCommands } from '../../src/application/commands/design-commands';
import { createEditorState } from '../../src/application/projects/editor-state';
import { defaultMaterials, resolveMaterials } from '../../src/domain/materials/configured-materials';
import { FRONT_STYLES, frontStyle, frontsProblems, madeIn, madeStyle } from '../../src/domain/wardrobe/front-styles';
import { getDecor } from '../../src/domain/materials/decor-catalog';
import { resolveHandle } from '../../src/domain/wardrobe/handles';
import { finishForStyle, styleCard, styleChoice } from '../../src/presentation/editor/front-style-cards';

function wardrobe() {
  const state = createEditorState(PLATFORM_STUDIO);
  Object.assign(state, { w: 100, n: 1, doors: 'hinged', materials: defaultMaterials(), secs: [[]] });
  let steps = 0;
  const edit = createDesignCommands(PLATFORM_STUDIO, () => state, { checkpoint: () => { steps++; } }, { fittings: undefined, items: PLATFORM_STUDIO, limits: PLATFORM_STUDIO.limits });
  return { state, edit, steps: () => steps };
}

test('Shaker with the offered veneer applies to default oak fronts in one step and leaves the cabinet body alone', () => {
  const { state, edit, steps } = wardrobe();
  const body = resolveMaterials(state).carcassDecorId;
  assert.ok(edit.setFrontStyle('shaker', 'alpi-10-87-open-pore'));
  assert.equal(madeStyle(PLATFORM_STUDIO, state).key, 'shaker');
  assert.equal(resolveMaterials(state).carcassDecorId, body);
  assert.equal(resolveMaterials(state).linkedDecors, false);
  assert.equal(steps(), 1);
});

test('one Shaker door can take a matching finish without changing the other door', () => {
  const { state, edit, steps } = wardrobe();
  assert.ok(edit.setLeafStyle('0.0.0', 'shaker', 'alpi-10-87-open-pore'));
  const leaf = state.fronts!.leaves!['0.0.0']!;
  assert.equal(madeStyle(PLATFORM_STUDIO, state, leaf.decor, leaf.style).key, 'shaker');
  assert.equal(madeStyle(PLATFORM_STUDIO, state).key, 'slab');
  assert.equal(steps(), 1);
});
const boards = PLATFORM_STUDIO.offered('materials').map(entry => entry.item);
test('all solid front finishes keep their board or name a compatible replacement on the card', () => {
  for (const current of boards.filter(d => d.allowedZones.includes('fronts') && d.category !== 'glass_mirror')) {
    for (const style of FRONT_STYLES) {
      const match = finishForStyle(style, current, boards);
      assert.ok(match && madeIn(style, match) && match.category !== 'glass_mirror', current.name + ' ' + style.name);
      if (madeIn(style, current)) assert.equal(match.id, current.id);
      else {
        const card = styleCard(style, style.name, 'style-key', style.key, { boards, current, shapes: [] });
        assert.ok(card.includes('data-style-finish="' + match.id + '"'));
        assert.ok(card.includes('+ ' + match.name));
        assert.match(card, /aria-pressed="false"/);
      }
    }
  }
});

test('a size or finish the business cannot supply never offers an ineffective change', () => {
  const { edit, steps } = wardrobe(), current = getDecor(PLATFORM_STUDIO, 'egger-h1318-st10');
  const arched = frontStyle(PLATFORM_STUDIO, 'arched')!;
  assert.ok(styleChoice(arched, { current, boards: [current], shapes: [] }).blocked);
  assert.ok(styleChoice(arched, { current, boards, shapes: [{ width: 21, height: 100, rectangular: true }] }).blocked);
  assert.equal(edit.setFrontStyle('arched', current.id), false);
  assert.equal(edit.setLeafStyle('0.0.0', 'arched', current.id), false);
  assert.equal(steps(), 0);
});

test('glass and mirror stay valid when changed before or after a routed cabinet style', () => {
  for (const decor of ['agc-glass-planibel-grey-float', 'agc-glass-mirox-silver-mnge']) {
    const { state, edit, steps } = wardrobe();
    assert.ok(edit.setLeafDecor('0.0.0', decor, true));
    assert.ok(edit.setFrontStyle('fluted', 'egger-u963-st9'));
    assert.equal(madeStyle(PLATFORM_STUDIO, state).key, 'fluted');
    assert.equal(state.fronts!.leaves!['0.0.0']!.decor, decor);
    assert.deepEqual(frontsProblems(PLATFORM_STUDIO, state.fronts!, 1), []);
    assert.ok(edit.setLeafStyle('0.0.1', 'slim'));
    assert.ok(edit.setLeafDecor('0.0.1', decor, true));
    assert.deepEqual(frontsProblems(PLATFORM_STUDIO, state.fronts!, 1), []);
    assert.equal(steps(), 4);
    assert.ok(edit.setLeafStyle('0.0.1', null, null));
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
