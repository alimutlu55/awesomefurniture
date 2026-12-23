// Who takes a press on the picture, what each move of the pointer then does, and what letting go does: the view, a tool that is
// on, a part of the room, or the chosen piece, divider, board or fitting. The tools are told in words; what a gesture itself
// does to the design is asked where that gesture is (cabinet-drag, item-preview, room-handle-drags).
import assert from 'node:assert/strict';
import test from 'node:test';
import { createEditorModel } from '../../src/ideas/application/projects/session-start';
import { createWardrobeGeometry } from '../../src/furniture/domain/geometry/wardrobe-geometry.js';
import * as canvas from '../../src/editor/presentation/bindings/canvas.js';
import type { BindCanvasPointerdownPorts, BindCanvasPointermovePorts, BindCanvasPointerupPorts } from '../../src/editor/presentation/bindings/canvas.ports';
import { createInteractionState } from '../../src/editing/presentation/interaction-state.js';
import { PLATFORM_STUDIO } from '../helpers/platform-catalog';
import { createChanges } from '../../src/editing/application/changes';
import { selectionOf } from '../helpers/selection';

/** What the gestures note of themselves, as far as it is read here. */
type Gestures = Omit<ReturnType<typeof createInteractionState>, 'drag' | 'wardrobeGesture'> & { drag: { started: boolean } | null; wardrobeGesture: { moved: boolean; follows: boolean } | null };
type Under = 'nothing' | 'the piece' | 'its frame' | 'another piece' | 'the fitting' | 'another fitting' | 'the divider' | 'a wall' | 'a fitting far behind';
type Chosen = 'nothing' | 'the piece' | 'its bay' | 'the fitting' | 'the divider' | 'the board';
interface Pointer { button?: number; id?: number; touch?: boolean; shiftKey?: boolean }
interface Tools { make?: boolean; picking?: boolean; fronts?: boolean; measuring?: 'a surface' | 'nothing'; behindDoor?: boolean; noHandles?: boolean; shaping?: boolean; tapsPiece?: boolean; placesDoor?: boolean }

/** The picture with a wardrobe on it: a drawer (0), folded clothes on a board (1), and a divider. The pointer is over `under`; the
 * front of the piece is a centimetre a pixel, its middle at x 0. */
function picture(chosen: Chosen, under: Under, tools: Tools = {}) {
  const model = createEditorModel(PLATFORM_STUDIO), piece = model.activeCabinet(), { state } = piece, told: string[] = [];
  Object.assign(state, { w: 100, h: 200, n: 1, secs: [[{ k: 'drawer', h: 22 }, { k: 'folded', h: 28 }], [], [], [], [], []], dividers: [{ i: 0, orientation: 'horizontal', y: 120, x0: 0, x1: 96.4 }] });
  const geometry = createWardrobeGeometry(PLATFORM_STUDIO, () => state);
  const tell = (what: string) => () => { told.push(what); };
  const interaction = createInteractionState() as Gestures, changes = createChanges();
  const selection = selectionOf(model, { focusOn: chosen !== 'nothing', deep: chosen !== 'nothing' && chosen !== 'the piece', shapeEditing: !!tools.shaping,
    inside: { divider: chosen === 'the divider' ? 0 : -1, item: chosen === 'the fitting' ? 0 : chosen === 'the board' ? 1 : -1 },
    board: chosen === 'the board' ? { wardrobe: 1, bay: 0, item: 1, edge: 'top' } : null }, changes);
  const thing = (data: object, distance = 100) => ({ distance, object: { userData: data, visible: true } });
  const j = chosen === 'the board' ? 1 : 0;
  const opening = under === 'nothing' || under === 'its frame' || under === 'a wall' ? undefined : thing({ wardrobe: under === 'another piece' ? 2 : 1, i: 0 });
  const fitting = under === 'the fitting' ? thing({ wardrobe: 1, i: 0, j }) : under === 'another fitting' ? thing({ wardrobe: 1, i: 0, j: 7 })
    : under === 'the divider' ? thing({ wardrobe: 1, i: 0, divider: 0 }) : under === 'a fitting far behind' ? thing({ wardrobe: 1, i: 0, j }, 130) : undefined;
  const allHits = ['openings'], ihits = ['fittings'], captured = new Set<number>(), listening: Record<string, (event: object) => void> = {};
  const cv = { style: { cursor: '' }, focus: tell('focused'), setPointerCapture: (id: number) => captured.add(id), hasPointerCapture: (id: number) => captured.has(id), releasePointerCapture: (id: number) => captured.delete(id) };
  const held = { room: false, moved: false, measure: false, pull: false }, camera = { az: 1, el: 1, vs: 3, vz: 4, vsT: 0, vzT: 0 };
  const panel = { shown: true, settled: false }, place = (e: { clientX: number; clientY: number }) => `${e.clientX},${e.clientY}`;
  let hold: (() => void) | undefined;
  const ports = {
    studioCtx: PLATFORM_STUDIO, model, geometry, interactionState: interaction, selectionState: selection, changes, cameraState: camera, resources: { cv },
    renderState: { allHits, ihits, buildStamp: 1, itemEdgeHandles: tools.noHandles ? [] : [{ dataset: { edge: 'bottom' } }, { dataset: { edge: 'top' } }] },
    dom: { $: () => ({ classList: { contains: () => panel.shown } }) },
    lifetime: { listen: (_on: unknown, type: string, run: (event: object) => void) => { listening[type] = run; } },
    camera: { camRelease: () => {}, panBy: (x: number, y: number) => told.push(`view shifted ${x},${y}`) },
    rendering: { clearSettling: () => { panel.settled = true; } }, shell: { toast: (message: string) => told.push(message) },
    inspector: { inside: () => selection.deep || piece.chosen.item >= 0 || piece.chosen.divider >= 0, hidePop: () => { if (panel.shown) told.push('panel closed'); panel.shown = false; } },
    picking: { cast: (_e: unknown, among: unknown) => among === allHits ? opening : among === ihits ? fitting : undefined, frontPoint: (e: { clientX: number; clientY: number }) => ({ x: e.clientX, y: e.clientY }),
      frontBlocks: () => !!tools.behindDoor, pieceAt: () => under === 'its frame' ? 1 : undefined },
    touch: { release: () => {}, stopFollowing: () => {}, turn: (x: number, y: number) => told.push(`view turned by finger ${x},${y}`), 
      pinch: (a: object[], b: object[]) => told.push(`pinched from ${a.length} to ${b.length}`), followEdge: () => told.push('view may follow') },
    interactions: {
      cancelMovement: () => { interaction.drag = interaction.moveMode = null; }, pick: tell('picked'), hover: tell('hovered'),
      previewAt: (e: { clientX: number; clientY: number }) => { told.push('fitting shown at ' + place(e)); }, commitItemMove: () => told.push('fitting put there'),
      beginDividerDrag: (_e: unknown, index: number) => { interaction.dividerGesture = { index } as never; told.push('divider ' + index + ' held'); }, moveDividerDrag: tell('divider moved'),
      finishDividerDrag: (cancel = false) => { captured.clear(); interaction.dividerGesture = null; told.push(cancel ? 'divider put back' : 'divider let go'); },
      beginWardrobeDrag: (_e: unknown, axis: string) => { interaction.wardrobeGesture = { moved: false, follows: false }; told.push('piece held on the ' + axis); },
      moveWardrobeFromPointer: () => { interaction.wardrobeGesture!.moved = true; told.push('piece moved'); },
      finishWardrobeDrag: (cancel = false) => { interaction.wardrobeGesture = null; told.push(cancel ? 'piece put back' : 'piece let go'); },
      rotateFromPointer: tell('piece turned'), finishRotation: () => { interaction.rotationGesture = null; told.push('turn done'); },
      beginItemEdgeResize: (_e: unknown, edge: string, handle: { dataset: { edge: string } }) => told.push(`${edge} edge held by the ${handle.dataset.edge} handle`),
    },
    room: { dragging: () => held.room, grab: (_e: unknown, before: unknown) => { held.room = under === 'a wall' && !before; held.moved = false; if (held.room) told.push('wall held'); return held.room; },
      move: () => { held.moved = true; told.push('wall moved'); },
      end: (cancel = false) => { captured.clear(); held.room = false; told.push(cancel ? 'wall put back' : 'wall let go'); return held.moved; } },
    kitchenArray: { active: () => held.pull, move: tell('copies pulled'),
      end: (cancel = false) => { held.pull = false; told.push(cancel ? 'copies put back' : 'copies kept'); },
      holdStart: (_x: number, _y: number, start: () => void) => { hold = start; }, holdMoved: () => { hold = undefined; }, holdCancel: () => { hold = undefined; } },
    measure: tools.measuring && {
      grab: () => { held.measure = tools.measuring === 'a surface'; if (held.measure) told.push('measure begun'); return held.measure; },
      dragging: () => held.measure, move: tell('measure drawn'), end: () => { held.measure = false; told.push('measure kept'); }, cancel: () => { if (held.measure) told.push('measure dropped'); held.measure = false; } },
    make: { active: !!tools.make, pick: tell('part of Make picked') }, picker: { active: () => !!tools.picking, tap: () => { if (tools.tapsPiece) told.push('piece ticked'); return !!tools.tapsPiece; } },
    doors: { active: () => !!tools.fronts, hover: tell('front pointed at'), tap: () => { if (tools.placesDoor) told.push('front chosen'); return !!tools.placesDoor; } },
  } as unknown as BindCanvasPointerdownPorts & BindCanvasPointermovePorts & BindCanvasPointerupPorts;
  canvas.bindCanvasPointerdown(ports); canvas.bindCanvasPointermove(ports); canvas.bindCanvasPointerup(ports);
  /** What an event does, in words. */
  const does = (type: string, x: number, y: number, { id = 1, touch = false, button = 0, ...held }: Pointer = {}) => {
    told.length = 0;
    const at = { clientX: x, clientY: y, pointerId: id, pointerType: touch ? 'touch' : 'mouse', button, ...held };
    listening[type]!({ ...at, preventDefault: () => told.push('kept from the page') });
    return told.filter(what => what !== 'focused').join(', ') || 'nothing';
  };
  return { does, press: (x = 0, y = 0, how?: Pointer) => does('pointerdown', x, y, how), move: (x: number, y: number, how?: Pointer) => does('pointermove', x, y, how),
    release: (x: number, y: number, how?: Pointer) => does('pointerup', x, y, how),
    /** The pointer has been still for a moment: a kitchen unit pulls out copies. */
    waits: () => { hold?.(); held.pull = !!hold; }, interaction, camera, panel, captured, told, model, selection };
}

/** What a press does with this chosen, under the pointer. */
const PRESS: [Chosen, Under, string, Tools?][] = [
  ['nothing', 'nothing', 'nothing'], ['nothing', 'the piece', 'nothing'], ['nothing', 'the fitting', 'nothing'],
  ['nothing', 'a wall', 'wall held'], ['the piece', 'a wall', 'wall held'],
  ['the piece', 'the piece', 'piece held on the floor'], ['the piece', 'the fitting', 'piece held on the floor'], ['the piece', 'its frame', 'piece held on the floor'],
  ['the piece', 'another piece', 'nothing'], ['the piece', 'nothing', 'nothing'],
  ['its bay', 'the piece', 'nothing'], ['its bay', 'the fitting', 'nothing'], ['its bay', 'its frame', 'nothing'],
  ['the divider', 'the divider', 'divider 0 held'], ['the divider', 'the divider', 'nothing', { behindDoor: true }], ['the divider', 'the fitting', 'nothing'],
  ['the fitting', 'the fitting', 'fitting held'], ['the fitting', 'the fitting', 'nothing', { behindDoor: true }], ['the fitting', 'another fitting', 'nothing'],
  ['the fitting', 'a fitting far behind', 'nothing'], ['the fitting', 'the divider', 'nothing'],
  // The board stands at 60 cm: pressed there it is dragged as the edge it lies on, elsewhere the room under it is.
  ['the board', 'the fitting', 'top edge held by the top handle'], ['the board', 'the fitting', 'fitting held', { noHandles: true }],
  // While a tool is on, nothing is dragged.
  ['the piece', 'the piece', 'nothing', { make: true }], ['the piece', 'the piece', 'nothing', { picking: true }], ['the fitting', 'the fitting', 'nothing', { fronts: true }],
  ['the piece', 'the piece', 'nothing', { shaping: true }],
  ['nothing', 'a wall', 'nothing', { make: true }], ['the piece', 'the piece', 'measure begun', { measuring: 'a surface' }], ['the piece', 'the piece', 'piece held on the floor', { measuring: 'nothing' }],
];
for (const [chosen, under, does, tools] of PRESS) test(`a press on ${under} with ${chosen} chosen${tools ? ' (' + JSON.stringify(tools).replace(/["{}]/g, '') + ')' : ''}: ${does}`, () => {
  const p = picture(chosen, under, tools), geometry = createWardrobeGeometry(PLATFORM_STUDIO, () => p.model.activeCabinet().state), board = geometry.itemGeom(0, 1)!;
  const did = p.press(0, chosen === 'the board' ? board.y1 : 10);
  assert.equal(p.interaction.drag ? 'fitting held' : did, does);
  assert.equal(p.captured.size, did.includes('edge held') ? 0 : 1, 'a handle takes the pointer over, everything else leaves it with the picture');
});

test('a chosen fitting is held where it was taken, and follows once the pointer has gone six pixels', () => {
  const p = picture('the fitting', 'the fitting'), { x0, x1, y0, y1, w, h } = createWardrobeGeometry(PLATFORM_STUDIO, () => p.model.activeCabinet().state).itemGeom(0, 0)!;
  p.press(12, 20);
  assert.deepEqual(p.interaction.drag, { from: { i: 0, j: 0 }, offsetX: 12 - ((x0 + x1) / 2 - 50), offsetY: 20 - (y0 + y1) / 2, cx: (x0 + x1) / 2 - 50, cy: (y0 + y1) / 2, hw: w / 2, hh: h / 2, settling: false, started: false, id: 1 });
  assert.equal(p.move(17, 20), 'nothing');
  assert.equal(p.move(18, 20), 'panel closed, fitting shown at 18,20');
  assert.deepEqual([p.interaction.drag!.started, p.interaction.panelWasOpen, p.camera.vsT, p.camera.vzT, p.panel.settled], [true, true, 3, 4, true]);
  assert.equal(p.move(12, 20), 'fitting shown at 12,20', 'also back where it was');
  p.interaction.previewPlan = { valid: true } as never;
  assert.equal(p.release(12, 21), 'fitting shown at 12,21, fitting put there, hovered');
  assert.equal(p.interaction.drag, null);
});
test('a fitting let go where it cannot stand says why', () => {
  const p = picture('the fitting', 'the fitting');
  for (const [plan, says] of [[{ valid: false, reason: 'No room here.' }, 'No room here.'], [null, 'Move cancelled.']] as const) {
    p.press(0, 10); p.move(0, 30);
    p.interaction.previewPlan = plan as never;
    assert.equal(p.release(0, 30), `fitting shown at 0,30, ${says}, hovered`);
  }
});
test('while a fitting is carried by taps, every move shows it, and a tap puts it there or says why not', () => {
  const p = picture('the fitting', 'nothing'), carry = () => { p.interaction.moveMode = 'swap' as never; };
  carry();
  assert.equal(p.move(3, 3), 'fitting shown at 3,3');
  p.press(3, 3);
  assert.equal(p.move(40, 3), 'fitting shown at 40,3');
  p.release(40, 3); p.press(4, 4);
  p.interaction.previewPlan = null as never;
  assert.equal(p.release(4, 4), 'fitting shown at 4,4, Choose a destination., hovered');
  p.press(4, 4);
  p.interaction.previewPlan = { valid: true } as never;
  assert.equal(p.release(4, 4), 'fitting shown at 4,4, fitting put there, hovered');
  assert.equal(p.interaction.moveMode, null);
});

test('each gesture under way takes every move, and ends as the pointer is let go', () => {
  let p = picture('the divider', 'the divider');
  p.press();
  assert.deepEqual([p.move(9, 9), p.release(9, 9)], ['divider moved', 'divider let go']);
  p = picture('the piece', 'the piece');
  p.press();
  assert.deepEqual([p.move(9, 9), p.release(9, 9)], ['piece moved', 'piece let go']);
  p.press();
  assert.equal(p.release(1, 1), 'piece let go, picked', 'a tap on the chosen piece chooses what is under it');
  p = picture('nothing', 'a wall');
  p.press();
  assert.deepEqual([p.move(9, 9), p.release(9, 9)], ['wall moved', 'wall let go']);
  p.press();
  assert.equal(p.release(1, 1), 'wall let go, picked', 'so does a tap on the chosen wall');
  p = picture('nothing', 'nothing', { measuring: 'a surface' });
  p.press();
  assert.deepEqual([p.move(9, 9), p.release(9, 9)], ['measure drawn', 'measure kept']);
});
test('a kitchen unit held still pulls out copies instead of moving; once it moves, it moves', () => {
  const p = picture('the piece', 'the piece');
  p.press();
  p.waits();
  assert.equal(p.told.at(-1), 'piece put back');
  assert.deepEqual([p.move(9, 9), p.release(9, 9)], ['copies pulled', 'copies kept']);
  p.press(); p.move(9, 9);
  p.waits();
  assert.equal(p.move(12, 12), 'piece moved');
});
test('a finger that moves the piece near the edge lets the view follow while the piece does', () => {
  const p = picture('the piece', 'the piece');
  p.press(0, 0, { touch: true });
  assert.equal(p.move(20, 0, { touch: true }), 'piece moved');
  p.interaction.wardrobeGesture!.follows = true;
  assert.equal(p.move(30, 0, { touch: true }), 'piece moved, view may follow');
  assert.equal(p.move(31, 0), 'piece moved', 'with a mouse it stays');
});

test('a drag beside everything turns the view: a mouse by its angles, a finger round what it sees, with Shift or another button it shifts', () => {
  const p = picture('nothing', 'nothing');
  p.press();
  assert.equal(p.move(4, 0), 'nothing', 'a tap may tremble');
  assert.equal(p.move(24, 10), 'panel closed');
  assert.deepEqual([p.camera.az, p.camera.el], [1 - 20 * .007, 1 + 10 * .007]);
  p.move(24, 900);
  assert.equal(p.camera.el, 1.35, 'never from above the top');
  p.move(24, -900);
  assert.equal(p.camera.el, 0, 'nor from under the floor');
  assert.equal(p.move(30, -900, { shiftKey: true }), 'view shifted 6,0');
  assert.equal(p.release(30, -900), 'hovered', 'a drag picks nothing');
  p.press(0, 0, { touch: true });
  assert.equal(p.move(9, 0, { touch: true }), 'nothing', 'a finger trembles more');
  assert.equal(p.move(19, 3, { touch: true }), 'view turned by finger 10,3');
  p.release(19, 3, { touch: true });
  for (const button of [1, 2]) {
    assert.equal(p.press(5, 5, { button }), 'kept from the page');
    assert.deepEqual([p.move(8, 9), p.move(9, 9), p.release(9, 9), p.interaction.panGesture], ['view shifted 3,4', 'view shifted 1,0', 'nothing', null]);
  }
  assert.equal(p.press(5, 5, { button: 3 }), 'nothing');
  assert.equal(p.captured.size, 0, 'a fourth button is nobody’s');
});
test('Make keeps its panel open while the view turns or shifts', () => {
  const p = picture('nothing', 'nothing', { make: true });
  p.press();
  assert.deepEqual([p.move(30, 0), p.move(40, 0, { shiftKey: true }), p.panel.shown], ['nothing', 'view shifted 10,0', true]);
  assert.equal(p.release(40, 0), 'nothing', 'and points at nothing');
});

test('a pointer that is not down points: at the furniture, at a front while Fronts is on, at nothing in Make', () => {
  assert.equal(picture('nothing', 'nothing').move(1, 1), 'hovered');
  assert.equal(picture('nothing', 'nothing', { fronts: true }).move(1, 1), 'front pointed at');
  assert.equal(picture('nothing', 'nothing', { make: true }).move(1, 1), 'nothing');
});
test('a tap goes to the tool that is on, and to the furniture otherwise', () => {
  const tap = (tools: Tools) => { const p = picture('nothing', 'nothing', tools); p.press(); return p.release(2, 2); };
  assert.equal(tap({}), 'picked, hovered');
  assert.equal(tap({ make: true }), 'part of Make picked');
  assert.equal(tap({ picking: true, tapsPiece: true }), 'piece ticked, hovered');
  assert.equal(tap({ picking: true }), 'picked, hovered', 'one the list does not take');
  assert.equal(tap({ fronts: true, placesDoor: true }), 'front chosen, kept from the page');
  assert.equal(tap({ fronts: true }), 'picked');
});
test('a press while a piece is turned ends the turn, and its release picks nothing', () => {
  const p = picture('the piece', 'the piece');
  p.interaction.rotationGesture = {} as never;
  assert.equal(p.move(5, 5), 'piece turned');
  assert.equal(p.press(5, 5), 'turn done');
  assert.equal(p.release(5, 5), 'nothing');
  assert.equal(p.press(5, 5), 'piece held on the floor');
});
test('a pointer that never pressed the picture, or whose gesture was broken off, does nothing as it is let go', () => {
  const p = picture('nothing', 'nothing');
  assert.equal(p.release(1, 1), 'nothing');
});

test('a second finger puts back what the first one held and takes the view: together they shift it, apart they zoom', () => {
  for (const [chosen, under, back] of [['the piece', 'the piece', 'piece put back'], ['the divider', 'the divider', 'divider put back'], ['nothing', 'a wall', 'wall put back'], ['nothing', 'nothing', 'nothing']] as const) {
    const p = picture(chosen, under);
    p.press(0, 0, { touch: true, id: 1 });
    assert.equal(p.press(30, 40, { touch: true, id: 2 }), back);
    assert.deepEqual([p.interaction.pd, [...p.captured]], [50, [1, 2]]);
    assert.equal(p.move(60, 80, { touch: true, id: 2 }), 'pinched from 2 to 2');
    assert.equal(p.interaction.pd, 100);
    assert.deepEqual([p.release(60, 80, { touch: true, id: 2 }), p.release(0, 0, { touch: true, id: 1 })], ['nothing', 'hovered'], 'neither is a tap');
  }
  const p = picture('the piece', 'the piece', { measuring: 'a surface' });
  p.press(0, 0, { touch: true, id: 1 });
  assert.equal(p.press(9, 9, { touch: true, id: 2 }), 'measure dropped');
  // How far the fingers are apart is from where the first one is by then.
  const far = picture('the piece', 'the piece');
  far.press(0, 0, { touch: true, id: 1 }); far.move(30, 0, { touch: true, id: 1 }); far.press(30, 40, { touch: true, id: 2 });
  assert.equal(far.interaction.pd, 40);
  const q = picture('the piece', 'the piece');
  q.press(0, 0, { touch: true, id: 1 }); q.waits();
  assert.equal(q.press(9, 9, { touch: true, id: 2 }), 'copies put back');
});
