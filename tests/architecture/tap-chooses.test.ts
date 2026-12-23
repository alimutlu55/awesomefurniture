// What a tap on the picture chooses, by what it meets and what was chosen before: a part of the room, a door, the whole piece,
// a space in it, a fitting, a divider or a shelf board; and what a tap beside everything lets go of. What the pointer rests on
// changes the hand's shape and nothing else. The piece is a real one; its front is a centimetre a pixel.
import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { createEditorModel } from '../../src/ideas/application/projects/session-start';
import { createWardrobeGeometry } from '../../src/furniture/domain/geometry/wardrobe-geometry.js';
import { createSceneSelection } from '../../src/editor/presentation/scene-selection.js';
import { createSelectionState } from '../../src/editing/presentation/selection-state.js';
import { PLATFORM_STUDIO } from '../helpers/platform-catalog';
import { chooseInside } from '../../src/editing/application/projects/editor-scene';

/** What the pointer meets: things of the furniture and of the room, with how far off they are. */
interface Under {
  opening?: { piece?: number; bay?: number; far?: number };
  fitting?: { piece?: number; bay?: number; item?: number; divider?: number; far?: number; pulledOut?: number; board?: { bay: number; item: number; edge: 'top' | 'bottom' } };
  wall?: number; frame?: number; door?: { piece?: number; bay: number };
  at?: { x: number; y: number }; time?: number; touch?: boolean;
}
type View = 'studio' | 'furniture';

/** Two wardrobes, the first with a drawer, folded clothes and a divider in its first section; `chosen`: the first is. */
function editor(chosen: boolean, { view = 'studio-3d' as View | 'studio-3d', panelOpen = false, room = true, takesWalls = true } = {}) {
  const model = createEditorModel(PLATFORM_STUDIO), one = model.activeCabinet(), state = one.state, told: string[] = [];
  Object.assign(state, { w: 200, h: 200, n: 2, secs: [[{ k: 'drawer', h: 22 }, { k: 'folded', h: 28 }], [], [], [], [], []], dividers: [{ i: 0, orientation: 'horizontal', y: 120, x0: 0, x1: 90 }] });
  model.choose({ bay: 1 });
  model.scene.wardrobes.push({ ...structuredClone(one), id: 2, x: 300 });
  const selection = createSelectionState(), geometry = createWardrobeGeometry(PLATFORM_STUDIO, () => state);
  Object.assign(selection, { focusOn: chosen, viewMode: view === 'studio-3d' ? 'both' : view, pendingStudioAction: 'window' });
  let under: Under = {};
  const shown = { times: 0 };
  const groups = [new THREE.Group(), new THREE.Group()];
  groups[1]!.position.x = 300; for (const group of groups) group.updateMatrixWorld(true);
  const thing = (data: object, distance: number, piece = 1) => {
    const object = new THREE.Object3D();
    Object.assign(object.userData, data); groups[piece - 1]!.add(object);
    return { distance, object, point: under.at && new THREE.Vector3(under.at.x + (piece === 2 ? 300 : 0), under.at.y, 0) };
  };
  const render = { allHits: ['openings'], allItemHits: ['fittings'], ihits: [] as { userData: { o?: { visible: boolean; userData: { s?: boolean } } } }[], hits: [], wardrobeGroups: groups,
    outs: [0, 1].map(() => ({ visible: true, userData: { label: { dataset: {} as Record<string, string> } } })) };
  const cast = (_e: unknown, among: unknown) => {
    const { opening, fitting, wall } = under;
    if (among === render.allHits) return opening && thing({ wardrobe: opening.piece ?? 1, i: opening.bay ?? 0 }, opening.far ?? 100, opening.piece);
    if (among === render.allItemHits) return fitting && { board: fitting.board,
      ...thing({ wardrobe: fitting.piece ?? 1, i: fitting.bay ?? 0, j: fitting.item ?? 0, divider: fitting.divider, pulloutTravel: fitting.pulledOut }, fitting.far ?? 100, fitting.piece) };
    if (among === render.ihits) return fitting && { object: render.ihits[0] };
    return wall === undefined ? undefined : { distance: wall, object: 'wall' };
  };
  const reset = () => { chooseInside(one, { item: -1, divider: -1, space: null }); selection.deep = selection.pillOn = false; };
  const inside = () => selection.deep || one.chosen.item >= 0 || one.chosen.divider >= 0;
  const resources = { cv: { style: { cursor: '' } } };
  const { pick, hover } = createSceneSelection({
    studioCtx: PLATFORM_STUDIO, model, renderState: render, selectionState: selection, resources, camera: { camRelease() {}, frameScene: () => told.push('everything shown') },
    dom: { $: () => ({ matches: () => panelOpen, querySelector: () => null }) },
    picking: { cast, frontPoint: () => under.at ?? null, hitAt: () => under.opening?.bay ?? -1, pieceAt: () => under.frame,
      leafAt: () => under.door && { wardrobe: under.door.piece ?? 1, bay: under.door.bay, key: 'leaf' } },
    inspector: { inside, update() { shown.times++; }, hidePop() {}, showPop: (_e: unknown, panel: string) => told.push('panel ' + panel), clearFocus: () => { reset(); selection.focusOn = false; },
      selectCabinet: (id: number, refresh = true) => { reset(); selection.focusOn = true; model.select(id); if (refresh) shown.times++; },
      selectSpaceAt: (bay: number, at: THREE.Vector3) => { model.choose({ space: { i: bay, x: Math.round(at.x), y: Math.round(at.y) } }); } },
    room: room ? { pickables: () => [], pick: () => { if (takesWalls) selection.room = { kind: 'wall', id: 'w1' }; return takesWalls; } } : undefined,
  } as unknown as Parameters<typeof createSceneSelection>[0]);
  /** What is chosen after a tap there, in words. */
  const tap = (now: Under) => {
    under = now; told.length = 0;
    pick({ clientX: now.at?.x ?? 0, clientY: now.at?.y ?? 0, timeStamp: now.time ?? 0, pointerType: now.touch ? 'touch' : 'mouse' } as never);
    const piece = model.activeCabinet(), { bay, item, divider, space } = piece.chosen;
    const what = selection.room ? 'the wall' : !selection.focusOn ? 'nothing' : [piece.id === 1 ? 'the piece' : 'the other piece', ...selection.leaf ? ['door of bay ' + bay] : selection.board ? [`${selection.board.edge} board of ${item}`]
      : divider >= 0 ? ['divider ' + divider] : item >= 0 ? ['fitting ' + item] : selection.deep ? ['bay ' + bay] : [], ...space ? [`at ${space.x},${space.y}`] : []].join(', ');
    return [what, ...told].join('; ');
  };
  const rest = (now: Under) => { under = now; hover({} as never); return resources.cv.style.cursor; };
  return { tap, rest, shown, model, state, selection, geometry, render };
}

test('with nothing chosen a tap chooses the piece, and the space tapped for what is added next', () => {
  const one = editor(false);
  assert.equal(one.tap({ opening: { bay: 1 }, at: { x: 40, y: 90 } }), 'the piece, at 40,90');
  assert.equal(one.shown.times, 1, 'brought up to date once');
  assert.equal(editor(false).tap({ opening: {}, fitting: {} }), 'the piece');
  const other = editor(true);
  assert.equal(other.tap({ opening: { piece: 2, bay: 1 }, fitting: { piece: 2 }, at: { x: 40, y: 90 } }), 'the other piece, at 40,90');
  assert.equal(other.model.activeCabinet().chosen.bay, 1);
});
test('in the chosen piece it chooses the space, a fitting, a divider or a door', () => {
  const e = editor(true);
  assert.equal(e.tap({ opening: { bay: 0 }, at: { x: -40, y: 90 } }), 'the piece, bay 0, at -40,90');
  assert.equal(e.selection.pillOn, true);
  assert.equal(e.tap({ opening: {}, fitting: { item: 1 } }), 'the piece, fitting 1, at -40,90', 'the space is remembered');
  assert.equal(e.selection.pillOn, false);
  assert.equal(e.tap({ opening: {}, fitting: { divider: 0 } }), 'the piece, divider 0, at -40,90');
  assert.equal(e.tap({ opening: { bay: 1 } }), 'the piece, bay 1');
  assert.equal(e.tap({ opening: {}, door: { bay: 1 } }), 'the piece, door of bay 1');
  assert.equal(e.selection.pillOn, true);
  assert.equal(e.tap({ opening: {}, door: { piece: 2, bay: 1 } }), 'the piece, bay 0', 'not a door of another piece');
  assert.equal(e.tap({ opening: {}, fitting: { divider: 0 } }), 'the piece, divider 0');
  assert.equal(e.selection.pillOn, false, 'the add button of the bay goes');
  e.state.secs[1]!.push({ k: 'drawer', h: 22 } as never);
  assert.equal(e.tap({ opening: { bay: 1 }, fitting: { bay: 1 } }), 'the piece, fitting 0');
  assert.equal(e.model.activeCabinet().chosen.bay, 1, 'in its own bay');
  assert.equal(editor(false).tap({ opening: {}, door: { bay: 1 } }), 'the piece', 'nor of one that is not chosen yet');
});
test('an open panel shows what is chosen now', () => {
  const e = editor(true, { panelOpen: true });
  assert.equal(e.tap({ opening: {}, fitting: { item: 1 } }), 'the piece, fitting 1; panel #pop3');
  assert.equal(e.tap({ opening: {}, fitting: { divider: 0 } }), 'the piece, divider 0; panel #pop4');
});
test('on the board an opening brings it chooses the board, with its opening', () => {
  const e = editor(true), folded = e.geometry.itemGeom(0, 1)!;
  assert.equal(e.tap({ opening: {}, fitting: { item: 1 }, at: { x: (folded.x0 + folded.x1) / 2 - 100, y: folded.y1 } }), 'the piece, top board of 1');
  assert.deepEqual(e.selection.board, { wardrobe: 1, bay: 0, item: 1, edge: 'top' });
  assert.equal(e.tap({ opening: {}, fitting: { item: 0, board: { bay: 0, item: 1, edge: 'bottom' } } }), 'the piece, bottom board of 1', 'the one it was met on goes first');
  assert.equal(e.tap({ opening: {}, fitting: { item: 0 } }), 'the piece, fitting 0');
});
test('what stands behind the space tapped is not chosen; a drawer pulled out in front of it is', () => {
  const behind = { opening: { bay: 0, far: 100 }, fitting: { item: 0, far: 130 } };
  assert.equal(editor(true).tap(behind), 'the piece, bay 0');
  assert.equal(editor(true).tap({ opening: { bay: 1, far: 100 }, fitting: { bay: 0, item: 0, far: 60, pulledOut: 40 } }), 'the piece, fitting 0');
  assert.equal(editor(true).tap({ opening: { bay: 1, far: 100 }, fitting: { bay: 0, item: 0, far: 60 } }), 'the piece, bay 1', 'one that is not pulled out');
  assert.equal(editor(true).tap({ opening: { bay: 1, far: 100 }, fitting: { bay: 0, item: 0, far: 100.05, pulledOut: 1 } }), 'the piece, fitting 0', 'as good as level with it');
  assert.equal(editor(true).tap({ fitting: { bay: 0, item: 0, pulledOut: 40 } }), 'the piece, fitting 0', 'also beside the piece');
  assert.equal(editor(true).tap({ fitting: { bay: 0, item: 0 } }), 'nothing');
});
test('the frame of a piece chooses it whole, also from a fitting in it', () => {
  const e = editor(true);
  e.tap({ opening: {}, fitting: { item: 1 } });
  assert.equal(e.tap({ frame: 1 }), 'the piece');
  assert.equal(e.tap({ frame: 2 }), 'the other piece');
});

test('a wall is chosen where no furniture is before it, and lets go as something else is tapped', () => {
  const e = editor(true);
  assert.equal(e.tap({ wall: 80, opening: { far: 100 } }), 'the wall');
  assert.equal(e.tap({ wall: 120, opening: { far: 100 } }), 'the piece, bay 0');
  assert.equal(e.tap({ wall: 120 }), 'the wall');
  assert.equal(e.tap({}), 'nothing');
  assert.equal(editor(true, { takesWalls: false }).tap({ wall: 80, opening: {} }), 'the piece, bay 0', 'one the room does not take');
  assert.equal(editor(true, { room: false }).tap({ wall: 80, opening: {} }), 'the piece, bay 0');
});
test('Room takes only what is the room’s, Furniture only the furniture', () => {
  assert.equal(editor(true, { view: 'studio' }).tap({ opening: {}, fitting: {}, door: { bay: 1 }, frame: 1 }), 'nothing');
  assert.equal(editor(true, { view: 'studio' }).tap({ wall: 200, opening: { far: 100 } }), 'the wall');
  assert.equal(editor(true, { view: 'furniture' }).tap({ wall: 80 }), 'nothing');
});
test('beside everything a tap lets go, and a second one soon after and close by shows everything', () => {
  const e = editor(true), at = (x: number, time: number) => e.tap({ at: { x, y: 0 }, time });
  assert.equal(at(10, 1000), 'nothing');
  assert.equal(e.selection.pendingStudioAction, null, 'what waited for a wall waits no more');
  assert.deepEqual([at(40, 1390), at(40, 1500), at(40, 1950), at(90, 2000), at(90, 2399)], ['nothing; everything shown', 'nothing', 'nothing', 'nothing', 'nothing; everything shown']);
  for (const other of [{ opening: {} }, { frame: 1 }, { opening: {}, door: { bay: 0 } }] as Under[]) {
    const f = editor(true), beside = { at: { x: 0, y: 0 } };
    f.tap({ ...beside, time: 5000 }); f.selection.focusOn = true; f.tap({ ...other, time: 5100 });
    assert.equal(f.tap({ ...beside, time: 5200 }), 'nothing', 'not after a tap on ' + Object.keys(other).join());
  }
});

test('the pointer shows a hand over what a tap would choose, and the space it would', () => {
  const e = editor(true);
  assert.deepEqual([e.rest({}), e.rest({ opening: { bay: 1 } }), e.rest({ wall: 50 })], ['grab', 'pointer', 'pointer']);
  assert.equal(editor(true, { view: 'furniture' }).rest({ wall: 50 }), 'grab');
  assert.deepEqual([editor(true, { view: 'studio' }).rest({ opening: {} }), editor(true, { view: 'studio' }).rest({ wall: 50 })], ['grab', 'pointer']);
  e.selection.deep = true;
  const drawing = { visible: false, userData: {} as { s?: boolean } }, chosen = { visible: false, userData: { s: true } };
  e.render.ihits.push({ userData: { o: drawing } }, { userData: { o: chosen } }, { userData: {} });
  e.rest({ opening: { bay: 0 } });
  assert.deepEqual([e.render.outs.map(o => o.visible), e.render.outs.map(o => o.userData.label.dataset.active), drawing.visible, chosen.visible], [[true, false], ['true', 'false'], false, true]);
  assert.equal(e.rest({ opening: { bay: 0 }, fitting: {} }), 'pointer');
  assert.deepEqual([e.render.outs.map(o => o.visible), drawing.visible], [[false, false], true]);
});
