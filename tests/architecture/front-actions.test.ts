import '../helpers/install-platform';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { leafAction, leafToolState, openAction, partCapabilitiesFor } from '../../src/presentation/editor/front-actions';
import { createFrontCommands } from '../../src/application/commands/front-commands';
import { createFrontMotionState, doorFrontKey } from '../../src/presentation/viewport/front-motion-state';
import { createEditorState } from '../../src/application/projects/editor-state';
import { catalogPort } from '../../src/domain/catalog/catalog-port';
import { platformCatalog } from '../../src/domain/catalog/platform-catalog';
const platform = catalogPort(platformCatalog());

test('a selected drawer requests only its own motion and uses the achieved position for its label', () => {
  const d0 = { k: 'drawer' as const, h: 22 }, d1 = { k: 'drawer' as const, h: 22 }, shelf = { k: 'shelf' as const, h: 30 };
  const state = { ...createEditorState(platform), doors: 'hinged' as const, sel: 0, item: 0, secs: [[d0, d1, shelf], [], [], [], [], []] };
  const model = { scene: { wardrobes: [{ id: 1, state }], activeWardrobe: 1 }, activeCabinet: () => ({ state }) } as never;
  const frontMotion = createFrontMotionState();
  const key = frontMotion.itemKey(1, d0), neighbor = frontMotion.itemKey(1, d1), door = doorFrontKey(1, '0.0.0');
  frontMotion.bind(new Map([[key, { geometry: 'drawer' }], [neighbor, { geometry: 'drawer' }], [door, { geometry: 'door' }]]));
  const tool = leafToolState({ selectionState: { leaf: null } as never, model, widths: () => [80], frontMotion });

  assert.equal(tool.label('open-drawer'), 'Open');
  assert.ok(openAction('open-drawer', { model, frontMotion }));
  assert.deepEqual([...frontMotion.request()!], [[key, 1]]);
  assert.equal(tool.label('open-drawer'), 'Open');
  frontMotion.finish(frontMotion.request()!);
  assert.equal(tool.label('open-drawer'), 'Open');
  assert.ok(openAction('open-drawer', { model, frontMotion }));
  frontMotion.update(key, .5);
  assert.equal(tool.label('open-drawer'), 'Close', 'a moving drawer offers Close once it leaves its shut position');
  frontMotion.finish(frontMotion.request()!);
  assert.equal(tool.label('open-drawer'), 'Close');
  assert.ok(openAction('open-drawer', { model, frontMotion }));
  assert.deepEqual([...frontMotion.request()!], [[key, 0]]);
  assert.equal(tool.label('open-drawer'), 'Close');
  frontMotion.finish(frontMotion.request()!);
  assert.equal(tool.label('open-drawer'), 'Close', 'a drawer that cannot close still offers Close');
  state.item = 2;
  const onShelf = partCapabilitiesFor('item', { selectionState: { leaf: null } as never, model }) as Record<string, unknown>;
  assert.equal(onShelf.open, undefined, 'a shelf has no Open');
  assert.equal(onShelf.material, undefined, 'nor a front of its own to finish');
  assert.equal(openAction('open-drawer', { model, frontMotion }), false);
});

test('per-leaf contextual actions: Open/Close, Style, Handle and Material act only on the selected door leaf', () => {
  const d0 = { k: 'drawer' as const, h: 22 };
  const state = { ...createEditorState(platform), w: 120, h: 240, d: 60, n: 1, doors: 'hinged' as const, open: false, secs: [[d0], [], [], [], [], []] as never };
  const commands = createFrontCommands({ getDesign: () => state, widths: () => [116.4], run: fn => fn(), items: platform, limits: platform.limits });
  const selectionState = { focusOn: true, deep: true, leaf: { wardrobe: 1, bay: 0, key: '0.0.0' } } as never;
  const model = { scene: { wardrobes: [{ id: 1, state }], activeWardrobe: 1 }, activeCabinet: () => ({ state }) } as never;
  const frontMotion = createFrontMotionState(), door = doorFrontKey(1, '0.0.0'), drawer = frontMotion.itemKey(1, d0);
  frontMotion.bind(new Map([[door, { geometry: 'door' }], [drawer, { geometry: 'drawer' }]]));
  const tool = leafToolState({ selectionState, model, widths: () => [116.4], frontMotion });
  const click = () => leafAction('leaf-open', { selectionState, model, commands, openControls: () => {}, $: () => null, frontMotion, catalog: platform });

  assert.equal(tool.label('leaf-open'), 'Open');
  assert.ok(click());
  assert.deepEqual([...frontMotion.request()!], [[door, 1]]);
  assert.equal(tool.label('leaf-open'), 'Open');
  frontMotion.finish(frontMotion.request()!);
  assert.equal(tool.label('leaf-open'), 'Open', 'a door blocked at rest still offers Open');
  assert.ok(click());
  frontMotion.update(door, 1);
  frontMotion.finish(frontMotion.request()!);
  assert.equal(tool.label('leaf-open'), 'Close');
  frontMotion.update(drawer, 1);
  assert.ok(click());
  assert.deepEqual([...frontMotion.request()!], [[door, 0]]);
  assert.equal(frontMotion.travel(drawer), 1);

  // Per-leaf style, handle, and material write only to that leaf key.
  assert.ok(commands.setLeafStyle('0.0.0', 'shaker'));
  assert.ok(commands.setLeafHandle('0.0.0', { kind: 'knob', finish: 'matte_black' }));
  assert.ok(commands.setLeafDecor('0.0.0', 'agc-glass-planibel-grey-float'));
  assert.equal(state.fronts?.leaves?.['0.0.0']?.style, 'shaker');
  assert.equal(state.fronts?.leaves?.['0.0.0']?.handle?.kind, 'knob');
  assert.equal(state.fronts?.leaves?.['0.0.0']?.decor, 'agc-glass-planibel-grey-float');
  assert.equal(state.fronts?.leaves?.['0.0.1'], undefined, 'other leaf is untouched');
});

test('Open / close on a piece opens every front it has, then closes them; not an undo step, nothing saved', () => {
  const d0 = { k: 'drawer' as const, h: 22 };
  const state = { ...createEditorState(platform), doors: 'hinged' as const, sel: 0, item: -1, secs: [[d0], [], [], [], [], []] };
  const model = { scene: { wardrobes: [{ id: 1, state }], activeWardrobe: 1 }, activeCabinet: () => ({ state }) } as never;
  const frontMotion = createFrontMotionState(), door = doorFrontKey(1, '0.0.0'), drawer = frontMotion.itemKey(1, d0), other = doorFrontKey(2, '0.0.0');
  frontMotion.bind(new Map([[door, { geometry: 'door', shutTravel: .001 }], [drawer, { geometry: 'drawer' }], [other, { geometry: 'door', shutTravel: .001 }]]));
  const tool = leafToolState({ selectionState: { leaf: null } as never, model, widths: () => [80], frontMotion });
  const saved = JSON.stringify(state);
  assert.equal((partCapabilitiesFor('wardrobe', { selectionState: { leaf: null } as never, model }) as { open: unknown }).open, true);
  assert.equal(tool.label('open-fronts'), 'Open');
  assert.equal(frontMotion.hasShutFronts(1), true, 'a shut door: what is behind it cannot be reached');
  assert.ok(openAction('open-fronts', { model, frontMotion }));
  assert.deepEqual([...frontMotion.request()!].sort(), [[door, 1], [drawer, 1]].sort(), 'every front of this piece, no other piece\'s');
  for (const key of [door, drawer]) frontMotion.update(key, 1);
  frontMotion.finish(frontMotion.request()!);
  assert.equal(tool.label('open-fronts'), 'Close');
  assert.equal(frontMotion.hasShutFronts(1), false, 'open: the inside can be reached');
  assert.ok(openAction('open-fronts', { model, frontMotion }));
  assert.deepEqual([...frontMotion.request()!].sort(), [[door, 0], [drawer, 0]].sort(), 'pressed again, they close');
  assert.equal(JSON.stringify(state), saved, 'the design is not changed');
});

test('a piece with nothing that opens (an oven alone) shows Open / close blocked, saying why', () => {
  const state = { ...createEditorState(platform), product: 'kitchen' as const, unit: 'base' as const, doors: 'none' as const, n: 1, w: 60, h: 87, d: 56,
    sel: 0, item: -1, dividers: [], secs: [[{ k: 'oven' as const, h: 72 }], [], [], [], [], []] };
  const model = { scene: { wardrobes: [{ id: 1, state }], activeWardrobe: 1 }, activeCabinet: () => ({ state }) } as never;
  const frontMotion = createFrontMotionState();
  assert.deepEqual((partCapabilitiesFor('kitchen', { selectionState: { leaf: null } as never, model }) as { open: unknown }).open, { blocked: 'Nothing on it opens' });
  assert.equal(openAction('open-fronts', { model, frontMotion }), false);
});
