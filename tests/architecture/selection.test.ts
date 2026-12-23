import test from 'node:test';
import assert from 'node:assert/strict';
import { createChanges } from '../../src/editing/application/changes';
import { boardHeld, chosenLeaf, createSelection } from '../../src/editing/application/selection';
import { nothingChosen, type EditorCabinet, type EditorScene } from '../../src/editing/application/projects/editor-scene';

/** Two pieces and a room with one wall: what a selection stands on. */
function editor() {
  const piece = (id: number) => ({ id, chosen: nothingChosen() }) as EditorCabinet;
  const scene = { wardrobes: [piece(1), piece(2)], activeWardrobe: 1 } as EditorScene, walls = new Set(['w1']), spare = piece(0);
  const model = { scene, activeCabinet: () => scene.wardrobes.find(w => w.id === scene.activeWardrobe) ?? spare, select: (id: number) => { scene.activeWardrobe = id; return true; } };
  const changes = createChanges(), selection = createSelection(model, changes, part => walls.has(part.id)), shown: unknown[] = [];
  const show = (what: () => unknown) => { changes.listen(() => shown.push(what())); };
  return { scene, walls, changes, selection, shown, show, piece: () => model.activeCabinet() };
}
const DOOR = { wardrobe: 1, bay: 1, key: '1.0.0' }, BOARD = { wardrobe: 1, bay: 1, item: 2, edge: 'top' } as const;

test('one change writes all that goes together, then tells once', () => {
  const e = editor();
  e.show(() => [e.scene.activeWardrobe, e.piece().chosen.bay, e.selection.focusOn, e.selection.deep]);
  e.selection.toFurniture({ piece: 2, inside: { bay: 1 }, deep: true });
  assert.deepEqual(e.shown, [[2, 1, true, true]]);
});

test('working on the furniture leaves the room, and what waited for a wall', () => {
  const e = editor();
  e.selection.change({ viewMode: 'studio', studioView: '2d', room: { kind: 'wall', id: 'w1' }, pendingStudioAction: 'door' });
  assert.deepEqual([e.selection.room?.id, e.selection.studioView, e.selection.pendingStudioAction], ['w1', '2d', 'door']);
  e.selection.toFurniture();
  assert.deepEqual([e.selection.viewMode, e.selection.studioView, e.selection.room, e.selection.pendingStudioAction, e.selection.focusOn], ['furniture', '3d', null, null, true]);
});

test('nobody else can write it, not even by Object.assign', () => {
  const { selection } = editor();
  assert.throws(() => Object.assign(selection, { deep: true }), TypeError);
  assert.equal(selection.deep, false);
});

test('a chosen door lets go of itself once anything else is chosen, for good', () => {
  const e = editor(), choose = () => { e.selection.toFurniture({ leaf: DOOR, deep: true, inside: { ...nothingChosen(), bay: 1 } }); };
  for (const [other, what] of [[{ inside: { bay: 0 } }, 'another bay'], [{ inside: { item: 0 } }, 'a fitting'], [{ inside: { divider: 0 } }, 'a board'],
    [{ deep: false }, 'the piece'], [{ focusOn: false }, 'nothing'], [{ piece: 2 }, 'another piece']] as const) {
    e.selection.change({ piece: 1 }); choose();
    assert.equal(e.selection.leaf, DOOR, 'chosen before ' + what);
    e.selection.change(other); e.selection.change({ piece: 1, focusOn: true, deep: true, inside: { ...nothingChosen(), bay: 1 } });
    assert.equal(e.selection.leaf, null, what);
  }
});

test('a chosen shelf board stays while its opening is the chosen fitting, and lets go for good', () => {
  const e = editor();
  e.selection.toFurniture({ board: BOARD, deep: true, inside: { bay: 1, item: 2 } });
  assert.equal(e.selection.board, BOARD);
  e.selection.change({ inside: { item: 1 } });
  e.selection.change({ inside: { item: 2 } });
  assert.equal(e.selection.board, null);
});

test('what an edit or an undo took away is let go before anyone shows it', () => {
  const e = editor();
  e.selection.change({ viewMode: 'studio', room: { kind: 'wall', id: 'w1' } });
  e.show(() => [e.selection.room, e.selection.shapeEditing]);
  e.walls.clear();
  e.changes.tell();
  assert.deepEqual(e.shown, [[null, false]]);
  e.selection.toFurniture({ shapeEditing: true });
  assert.equal(e.selection.shapeEditing, true);
  e.scene.wardrobes.length = 0;
  e.changes.tell();
  assert.deepEqual(e.shown.at(-1), [null, false]);
});

test('the chosen door and board are those of the piece they hang in', () => {
  const now = { focusOn: true, deep: true, leaf: DOOR, board: BOARD }, inside = { ...nothingChosen(), bay: 1 };
  assert.equal(chosenLeaf(now, 1, inside), '1.0.0');
  assert.equal(chosenLeaf(now, 2, inside), null);
  assert.equal(boardHeld(now, 1, { ...inside, item: 2 }), BOARD);
  assert.equal(boardHeld(now, 2, { ...inside, item: 2 }), null);
});

test('several things done together are told once, when the last is done, also if one breaks off', () => {
  const e = editor();
  e.show(() => e.piece().chosen.bay);
  const answer = e.changes.together(() => { e.selection.change({ inside: { bay: 1 } }); e.changes.together(() => { e.changes.tell(); }); assert.deepEqual(e.shown, []); return 'done'; });
  assert.deepEqual([answer, e.shown], ['done', [1]]);
  assert.throws(() => e.changes.together(() => { e.selection.change({ inside: { bay: 0 } }); throw new Error('broken'); }), /broken/);
  assert.deepEqual(e.shown, [1, 0]);
  assert.equal(e.changes.together(() => 'nothing told'), 'nothing told');
  assert.deepEqual(e.shown, [1, 0]);
});

test('what is changed by who is being told is told once more, when everyone has heard', () => {
  const e = editor(), heard: string[] = [];
  e.changes.listen(() => { heard.push('first'); if (e.selection.deep) e.selection.change({ deep: false }); });
  e.changes.listen(() => { heard.push('second ' + e.selection.deep); });
  e.selection.change({ deep: true });
  assert.deepEqual(heard, ['first', 'second false', 'first', 'second false']);
});
