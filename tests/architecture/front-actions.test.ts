import { PLATFORM_STUDIO } from '../helpers/platform-catalog';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Group } from 'three';
import { createFrontAnimation, registerFront } from '../../src/view-3d/presentation/front-animation';
import { leafAction, createFrontActions, openAction } from '../../src/editor/presentation/front-actions';
import { createFrontCommands } from '../../src/doors/application/commands/front-commands';
import { createFrontMotionState, doorFrontKey } from '../../src/view-3d/presentation/front-motion-state';
import { createEditorState } from '../../src/furniture/application/projects/editor-state';
import { studioContext } from '../../src/catalogue/domain/studio-context';
import { platformCatalog } from '../../src/setup/domain/platform-catalog';
import { nothingChosen, type EditorCabinet, type EditorScene } from '../../src/editing/application/projects/editor-scene';
import { createChanges } from '../../src/editing/application/changes';
import { selectionOf } from '../helpers/selection';
const { leafToolState, partCapabilitiesFor } = createFrontActions({ studioCtx: PLATFORM_STUDIO });
const platform = studioContext(platformCatalog());

test('a selected drawer requests only its own motion and uses the achieved position for its label', () => {
  const d0 = { k: 'drawer' as const, h: 22 }, d1 = { k: 'drawer' as const, h: 22 }, shelf = { k: 'shelf' as const, h: 30 };
  const state = { ...createEditorState(platform), doors: 'hinged' as const, secs: [[d0, d1, shelf], [], [], [], [], []] };
  const piece = { id: 1, state, chosen: { ...nothingChosen(), item: 0 } }, model = { scene: { wardrobes: [piece], activeWardrobe: 1 }, activeCabinet: () => piece } as never;
  const frontMotion = createFrontMotionState();
  const key = frontMotion.itemKey(1, d0), neighbor = frontMotion.itemKey(1, d1), door = doorFrontKey(1, '0.0.0');
  frontMotion.bind(new Map([[key, { geometry: 'drawer' }], [neighbor, { geometry: 'drawer' }], [door, { geometry: 'door' }]]));
  const tool = leafToolState({ selectionState: { leaf: null } as never, model, frontMotion });

  assert.equal(tool.label('open-drawer'), 'Open');
  assert.ok(openAction('open-drawer', { studioCtx: PLATFORM_STUDIO, model, frontMotion }));
  assert.deepEqual([...frontMotion.request()!], [[key, 1]]);
  assert.equal(tool.label('open-drawer'), 'Open');
  frontMotion.finish(frontMotion.request()!);
  assert.equal(tool.label('open-drawer'), 'Open');
  assert.ok(openAction('open-drawer', { studioCtx: PLATFORM_STUDIO, model, frontMotion }));
  frontMotion.update(key, .5);
  assert.equal(tool.label('open-drawer'), 'Close', 'a moving drawer offers Close once it leaves its shut position');
  frontMotion.finish(frontMotion.request()!);
  assert.equal(tool.label('open-drawer'), 'Close');
  assert.ok(openAction('open-drawer', { studioCtx: PLATFORM_STUDIO, model, frontMotion }));
  assert.deepEqual([...frontMotion.request()!], [[key, 0]]);
  assert.equal(tool.label('open-drawer'), 'Close');
  frontMotion.finish(frontMotion.request()!);
  assert.equal(tool.label('open-drawer'), 'Close', 'a drawer that cannot close still offers Close');
  piece.chosen.item = 2;
  const onShelf = partCapabilitiesFor('item', { selectionState: { leaf: null } as never, model }) as Record<string, unknown>;
  assert.equal(onShelf.open, undefined, 'a shelf has no Open');
  assert.equal(onShelf.material, undefined, 'nor a front of its own to finish');
  assert.equal(openAction('open-drawer', { studioCtx: PLATFORM_STUDIO, model, frontMotion }), false);
});

test('per-leaf contextual actions: Open/Close, Style, Handle and Material act only on the selected door leaf', () => {
  const d0 = { k: 'drawer' as const, h: 22 };
  const state = { ...createEditorState(platform), w: 120, h: 240, d: 60, n: 1, doors: 'hinged' as const, secs: [[d0], [], [], [], [], []] as never };
  const commands = createFrontCommands({ studioCtx: PLATFORM_STUDIO, getDesign: () => state, run: fn => fn(), step: fn => fn(), items: platform, limits: platform.limits });
  const selectionState = { focusOn: true, deep: true, leaf: { wardrobe: 1, bay: 0, key: '0.0.0' } } as never;
  const model = { scene: { wardrobes: [{ id: 1, state, chosen: nothingChosen() }], activeWardrobe: 1 }, activeCabinet: () => ({ state, chosen: nothingChosen() }) } as never;
  const frontMotion = createFrontMotionState(), door = doorFrontKey(1, '0.0.0'), drawer = frontMotion.itemKey(1, d0);
  frontMotion.bind(new Map([[door, { geometry: 'door' }], [drawer, { geometry: 'drawer' }]]));
  const tool = leafToolState({ selectionState, model, frontMotion });
  const click = () => leafAction('leaf-open', { selectionState, changes: createChanges(), model, commands, openControls: () => {}, $: () => null, frontMotion, studioCtx: platform });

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
  const state = { ...createEditorState(platform), doors: 'hinged' as const, secs: [[d0], [], [], [], [], []] };
  const model = { scene: { wardrobes: [{ id: 1, state, chosen: nothingChosen() }], activeWardrobe: 1 }, activeCabinet: () => ({ state, chosen: nothingChosen() }) } as never;
  const frontMotion = createFrontMotionState(), door = doorFrontKey(1, '0.0.0'), drawer = frontMotion.itemKey(1, d0), other = doorFrontKey(2, '0.0.0');
  frontMotion.bind(new Map([[door, { geometry: 'door', shutTravel: .001 }], [drawer, { geometry: 'drawer' }], [other, { geometry: 'door', shutTravel: .001 }]]));
  const tool = leafToolState({ selectionState: { leaf: null } as never, model, frontMotion });
  const saved = JSON.stringify(state);
  assert.equal((partCapabilitiesFor('wardrobe', { selectionState: { leaf: null } as never, model }) as { open: unknown }).open, true);
  assert.equal(tool.label('open-fronts'), 'Open');
  assert.equal(frontMotion.hasShutFronts(1), true, 'a shut door: what is behind it cannot be reached');
  assert.ok(openAction('open-fronts', { studioCtx: PLATFORM_STUDIO, model, frontMotion }));
  assert.deepEqual([...frontMotion.request()!].sort(), [[door, 1], [drawer, 1]].sort(), 'every front of this piece, no other piece\'s');
  for (const key of [door, drawer]) frontMotion.update(key, 1);
  frontMotion.finish(frontMotion.request()!);
  assert.equal(tool.label('open-fronts'), 'Close');
  assert.equal(frontMotion.hasShutFronts(1), false, 'open: the inside can be reached');
  assert.ok(openAction('open-fronts', { studioCtx: PLATFORM_STUDIO, model, frontMotion }));
  assert.deepEqual([...frontMotion.request()!].sort(), [[door, 0], [drawer, 0]].sort(), 'pressed again, they close');
  assert.equal(JSON.stringify(state), saved, 'the design is not changed');
});

test('a piece with nothing that opens (an oven alone) shows Open / close blocked, saying why', () => {
  const state = { ...createEditorState(platform), product: 'kitchen' as const, unit: 'base' as const, doors: 'none' as const, n: 1, w: 60, h: 87, d: 56,
    dividers: [], secs: [[{ k: 'oven' as const, h: 72 }], [], [], [], [], []] };
  const model = { scene: { wardrobes: [{ id: 1, state, chosen: nothingChosen() }], activeWardrobe: 1 }, activeCabinet: () => ({ state, chosen: nothingChosen() }) } as never;
  const frontMotion = createFrontMotionState();
  assert.deepEqual((partCapabilitiesFor('kitchen', { selectionState: { leaf: null } as never, model }) as { open: unknown }).open, { blocked: 'Nothing on it opens' });
  assert.equal(openAction('open-fronts', { studioCtx: PLATFORM_STUDIO, model, frontMotion }), false);
});

test('Add fitting opens the doors of its own piece only: drawers stay, doors already open stay open', () => {
  const frontMotion = createFrontMotionState(), drawer = frontMotion.itemKey(1, { k: 'drawer', h: 22 });
  let shown = true;
  const left = doorFrontKey(1, '0.0.0'), slide = doorFrontKey(1, 'sliding:0'), other = doorFrontKey(12, '0.0.0');
  assert.equal(frontMotion.openDoors(1, () => shown), false, 'a piece without doors: nothing to open');
  frontMotion.bind(new Map([left, slide, drawer, other].map(key => [key, { geometry: key }])));
  frontMotion.update(left, 1);
  assert.ok(frontMotion.openDoors(1, () => shown));
  assert.deepEqual([...frontMotion.request()!], [[left, 1], [slide, 1]]);
  for (const key of [left, slide]) frontMotion.update(key, 1);
  const hang = (geometry: string, keys = [left, slide, drawer]) => frontMotion.bind(new Map(keys.map(key => [key, { geometry }])));
  const added = doorFrontKey(1, '1.0.0');
  hang('a fitting added', [left, slide, drawer, added]);
  assert.deepEqual([left, slide, added].map(frontMotion.travel), [1, 1, 0], 'doors hung anew stay open');
  assert.equal(frontMotion.request()!.get(added), 1, 'a door the edit brings opens too');
  assert.ok(frontMotion.closeCabinet(1));
  for (const key of [left, slide]) frontMotion.update(key, 0);
  hang('closed by hand, then edited');
  assert.equal(frontMotion.request(), null, 'closed by hand, they stay closed');
  frontMotion.openDoors(1, () => shown);
  for (const key of [left, slide]) frontMotion.update(key, 1);
  shown = false;
  hang('edited with the panel gone');
  assert.deepEqual([frontMotion.travel(left), frontMotion.request()], [0, null], 'an edit shuts them, as before');
});

test('leaving the piece closes the doors Add fitting opened, not one opened by hand', () => {
  const frontMotion = createFrontMotionState(), still = () => true;
  const hand = doorFrontKey(1, '0.0.0'), lent = doorFrontKey(1, '0.0.1'), next = doorFrontKey(2, '0.0.0');
  const settle = () => { for (const [key, to] of frontMotion.request() ?? []) frontMotion.update(key, to); if (frontMotion.request()) frontMotion.finish(frontMotion.request()!); };
  frontMotion.bind(new Map([hand, lent, next].map(key => [key, { geometry: key }])));
  frontMotion.start([hand], 1); settle();
  frontMotion.openDoors(1, still); settle();
  frontMotion.leaveDoors(1);
  assert.equal(frontMotion.request(), null, 'still the chosen piece: nothing moves');
  frontMotion.leaveDoors(2);
  frontMotion.openDoors(2, still);
  assert.deepEqual([...frontMotion.request()!], [[lent, 0], [next, 1]], 'the next piece opens while the one left still closes');
  settle();
  assert.equal(frontMotion.travel(hand), 1);
  frontMotion.leaveDoors(null); settle();
  assert.deepEqual([lent, next].map(frontMotion.travel), [0, 0]);
  frontMotion.openDoors(2, still); settle();
  frontMotion.start([next], 0); settle(); frontMotion.start([next], 1); settle();
  frontMotion.leaveDoors(null);
  assert.equal(frontMotion.request(), null, 'opened again by hand: it stays open');
});

test('a door opens smoothly: from rest, with no leap in any frame, and settles open', () => {
  const pivot = new Group(), cabinet = new Group();
  cabinet.add(pivot);
  Object.assign(pivot.userData, { wardrobe: 1, leaf: '0.0.0' });
  const design = { ...createEditorState(platform), w: 60, h: 100, d: 60, n: 1, doors: 'none' as const };
  registerFront(pivot, cabinet, { kind: 'glide', by: 30 }, []);
  const frontMotion = createFrontMotionState(), animate = createFrontAnimation(PLATFORM_STUDIO, frontMotion), key = doorFrontKey(1, '0.0.0');
  const scene = { poseKey: '', pieces: [{ id: 1, x: 0, z: 0, angle: 0, design }] } as never, pivots = [pivot], at: number[] = [0];
  animate(pivots, scene, 0);
  frontMotion.openDoors(1, () => true);
  for (let frame = 0; frame < 50 && frontMotion.request(); frame++) { animate(pivots, scene, 1 / 50); at.push(frontMotion.travel(key)); }
  const steps = at.slice(1).map((t, i) => t - at[i]!);
  assert.equal(at.at(-1), 1);
  assert.ok(steps.every(step => step >= 0 && step < .04), 'no frame moves it more than twice the even pace');
  assert.ok(steps[0]! < .005 && steps.at(-1)! < .005, 'it starts and ends slowly');
});

test('a door taken off is let go before the bar is drawn again: it never speaks of a door that is gone', () => {
  const state = { ...createEditorState(platform), w: 60, h: 230, d: 60, n: 1, doors: 'hinged' as const, secs: [[], [], [], [], [], []] };
  const piece = { id: 1, state, chosen: nothingChosen() } as unknown as EditorCabinet, model = { scene: { wardrobes: [piece], activeWardrobe: 1 } as unknown as EditorScene, activeCabinet: () => piece };
  const changes = createChanges(), selectionState = selectionOf(model, { focusOn: true, deep: true, leaf: { wardrobe: 1, bay: 0, key: '0.0.0' } }, changes), heldWhenDrawn: unknown[] = [];
  changes.listen(() => heldWhenDrawn.push(selectionState.leaf));
  const commands = createFrontCommands({ studioCtx: PLATFORM_STUDIO, getDesign: () => state, run: fn => { fn(); changes.tell(); }, step: fn => { fn(); changes.tell(); }, items: platform, limits: platform.limits });
  const ports = { selectionState, changes, model, commands, openControls() {}, $: () => null, frontMotion: createFrontMotionState(), studioCtx: platform } as never;
  assert.ok(leafAction('leaf-remove', ports));
  assert.deepEqual([state.doors, heldWhenDrawn, selectionState.leaf], ['none', [null], null]);
});

test('Open doors becomes Close doors when all that can open is open, also with a front held shut by what stands before it', () => {
  const model = { scene: { wardrobes: [{ id: 1 }, { id: 2 }], activeWardrobe: 1 } } as never;
  const frontMotion = createFrontMotionState(), free = doorFrontKey(1, '0.0.0'), held = doorFrontKey(1, '1.0.0'), other = doorFrontKey(2, '0.0.0');
  const door = { geometry: 'door', shutTravel: .001 };
  frontMotion.bind(new Map([[free, door], [held, door], [other, door]]));
  const tool = leafToolState({ selectionState: { leaf: null } as never, model, frontMotion });
  const press = () => { assert.ok(openAction('open-all', { studioCtx: PLATFORM_STUDIO, model, frontMotion })); return [...new Set(frontMotion.request()!.values())]; };
  const settle = (to: number) => { for (const key of [free, other]) frontMotion.update(key, to); frontMotion.finish(frontMotion.request()!); };

  assert.equal(tool.label('open-all'), 'Open doors');
  assert.deepEqual(press(), [1]);
  settle(1);
  assert.equal(tool.label('open-all'), 'Close doors');
  assert.deepEqual(press(), [0], 'pressed again, it closes them');
  settle(0);
  assert.equal(tool.label('open-all'), 'Open doors');
  assert.deepEqual(press(), [1], 'and opens them once more');
  settle(1);
  frontMotion.start([other], 0); frontMotion.update(other, 0);
  assert.equal(tool.label('open-all'), 'Open doors', 'one closed by hand is left to open');
});
