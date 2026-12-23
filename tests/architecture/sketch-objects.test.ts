import { PLATFORM_STUDIO } from '../helpers/platform-catalog';
import test from 'node:test';
import assert from 'node:assert/strict';
import { createSketchCommands } from '../../src/ideas/application/commands/sketch-commands';
import { newSketch, type Sketch, type SketchCell, type SketchNode } from '../../src/design/domain/sketch/sketch';
import { markFront, movePanel, removePanel, stretchPanel, type SketchDrawing } from '../../src/ideas/domain/sketch/sketch-panels';
import { drawingFromSketch, recognize } from '../../src/ideas/domain/sketch/sketch-recognize';
import { designToSketch } from '../../src/furniture/domain/sketch/sketch-read';
import { findObject, objectAt, objectsOf, type SketchPiece } from '../../src/ideas/domain/sketch/sketch-objects';
import { editBoards } from '../../src/ideas/domain/sketch/sketch-keep';
import { asBoard, boardAcross, copyBoard, copyFitting, landFitting, newFitting, putFitting, sizeFitting, withoutFitting, type Landing, type NoLanding } from '../../src/ideas/domain/sketch/sketch-place';
import { behindDoor, carryBoard, keepStroke, setDoor, topAt } from '../../src/ideas/domain/sketch/sketch-carry';
import { readInk } from '../../src/ideas/domain/sketch/ink/ink-read';
import { builtBoards } from '../../src/ideas/domain/sketch/sketch-built';
import { studioContext } from '../../src/catalogue/domain/studio-context';
import { platformCatalog } from '../../src/setup/domain/platform-catalog';
import { makePiece } from '../../src/build/domain/make-parts';
import { verifyPiece } from '../../src/build/domain/make-verify';
import { leafKey } from '../../src/furniture/domain/wardrobe/front-styles';
import { cabinetDoors } from '../../src/furniture/domain/wardrobe/door-layout';
import { sectionWidths } from '../../src/furniture/domain/wardrobe/shape/wardrobe-shape';
import { PLATFORM_OFFER } from './platform-offer';
import { alone } from './rule-fixtures';

// Every fitting in a sketch is a thing of its own: put in one at a time where it is held, moved, sized, copied and taken
// out, while everything else stays where it is; and boards drawn, moved or taken away leave what stands between them.
const catalog = studioContext(platformCatalog());
const commands = createSketchCommands({ studioCtx: catalog, active: () => { throw new Error('unused'); }, checkpoint: () => {} });
const OPEN: SketchCell = { fill: 'empty', front: 'open' };
const pieceOf = (drawing: SketchDrawing): SketchPiece => {
  const seen = recognize(drawing);
  assert.ok(seen.sketch, 'a piece');
  return { drawing, seen, design: commands.check(seen.sketch).design, offers: PLATFORM_OFFER.offersFitting };
};
const piece = (root: SketchNode, w = 160, h = 220) => pieceOf(drawingFromSketch({ ...newSketch(w, h, 60), root } as Sketch));
const landed = (l: Landing | NoLanding): Landing => { assert.ok(l.ok, l.ok ? '' : l.message); return l; };
const done = <T extends { ok: boolean }>(k: T): Extract<T, { ok: true }> => { assert.ok(k.ok, JSON.stringify(k)); return k as Extract<T, { ok: true }>; };
/** Every fitting as it stands: its kind, its left, bottom and height. */
const standing = (p: SketchPiece) => objectsOf(PLATFORM_STUDIO, p).filter(o => o.item).map(o => [o.item!.k, o.rect.x0, o.rect.y0, Math.round((o.rect.y1 - o.rect.y0) * 10) / 10] as const).sort((a, b) => a[1] - b[1] || a[2] - b[2]);
const r1 = (v: number) => Math.round(v * 10) / 10;
const sound = (p: SketchPiece, why = '') => {
  const { problems, design } = commands.check(p.seen.sketch!);
  assert.deepEqual([...p.seen.problems, ...problems], [], why);
  const made = makePiece(PLATFORM_STUDIO, alone(design), 1);
  assert.ok(made, why);
  assert.deepEqual(verifyPiece(PLATFORM_STUDIO, made).map(d => d.kind + ': ' + d.what), [], why);
};
const drop = (p: SketchPiece, kind: 'drawer' | 'short' | 'shoe' | 'basket', x: number, y: number) => {
  const item = newFitting(PLATFORM_STUDIO, p, kind), l = landed(landFitting(PLATFORM_STUDIO, p, item, { x, y: y - item.h / 2 }, { x, y }, { tolerance: 2, rest: 8 }));
  return pieceOf(putFitting(PLATFORM_STUDIO, l).drawing);
};

test('drawers come one by one, each where it is let go, and never move each other', () => {
  let p = piece(OPEN);
  const floor = p.seen.cells[0]!.rect.y0;
  p = drop(p, 'drawer', 80, floor + 9);
  assert.deepEqual(standing(p).map(s => [s[0], s[2], s[3]]), [['drawer', floor, 22]], 'one drawer, on the floor of the space');
  p = drop(p, 'drawer', 80, floor + 35);
  assert.deepEqual(standing(p).map(s => s[2]), [floor, floor + 22], 'the next stands on it');
  p = drop(p, 'drawer', 80, 150);
  const high = standing(p)[2]!;
  assert.ok(Math.abs(high[2] - 139) <= 1, `a third let go in the middle of nowhere stays there: ${high[2]}`);
  assert.deepEqual(standing(p).slice(0, 2).map(s => s[2]), [floor, floor + 22], 'and the others did not move');
  sound(p);
});

test('one drawer of a set spread evenly is picked up by itself: the rest stay where they are', () => {
  const p = piece({ axis: 'v', at: 78.2, a: { fill: 'drawers', count: 8, front: 'open' }, b: OPEN }), was = standing(p);
  assert.equal(was.length, 8);
  const second = objectAt(PLATFORM_STUDIO, p, 40, was[1]![2] + 5, 1)!, without = withoutFitting(PLATFORM_STUDIO, p, second);
  assert.deepEqual(standing(without), was.filter((_, i) => i !== 1));
  const right = without.seen.cells.find(c => c.rect.x0 > 70)!, item = second.item!;
  const l = landed(landFitting(PLATFORM_STUDIO, without, item, { x: 120, y: right.rect.y0 + 1 }, { x: 120, y: right.rect.y0 + 10 }, { tolerance: 2, rest: 8 }));
  const moved = pieceOf(putFitting(PLATFORM_STUDIO, l).drawing);
  assert.deepEqual(standing(moved).filter(s => s[1] < 70), was.filter((_, i) => i !== 1));
  assert.deepEqual(standing(moved).filter(s => s[1] > 70).map(s => [s[0], s[2], s[3]]), [['drawer', right.rect.y0, was[1]![3]]]);
  sound(moved);
});

test('where a fitting cannot stand it is not put, and says what it needs', () => {
  const p = piece({ axis: 'h', at: 12, a: OPEN, b: { axis: 'v', at: 20, a: OPEN, b: OPEN } });
  const low = p.seen.cells.find(c => c.rect.y1 - c.rect.y0 < 15)!, item = newFitting(PLATFORM_STUDIO, p, 'drawer');
  const at = (x: number, y: number, i = item) => landFitting(PLATFORM_STUDIO, p, i, { x, y }, { x, y }, { tolerance: 2 });
  const short = at(40, low.rect.y0 + 4), narrow = at(10, 100), out = at(400, 100);
  assert.ok(!short.ok && /needs 15 cm of height; only 11.1 cm is free here/.test(short.message), JSON.stringify(short.ok || short.message));
  assert.ok(!narrow.ok && /needs 25 cm of width/.test(narrow.message), JSON.stringify(narrow.ok || narrow.message));
  assert.ok(!out.ok && /in a space of the piece/.test(out.message));
});

test('a fitting a little taller than the room it is let go in is made to fit it', () => {
  const p = piece({ axis: 'h', at: 19, a: OPEN, b: OPEN }), low = p.seen.cells.find(c => c.rect.y1 < 40)!;
  const l = landed(landFitting(PLATFORM_STUDIO, p, newFitting(PLATFORM_STUDIO, p, 'drawer'), { x: 80, y: low.rect.y0 }, { x: 80, y: low.rect.y0 + 5 }, { tolerance: 2 }));
  assert.equal(l.item.h, 18.1);
});

test('a new fitting fills a room it can be as tall as, and otherwise takes its usual height, within the piece\'s heights', () => {
  /** A drawer (or another) let go in a space `h` high, its heights limited to `min` to `max` mm when given. */
  const put = (h: number, kind: 'drawer' | 'shoe' = 'drawer', min?: number, max?: number) => {
    const p = piece({ axis: 'h', at: r1(h + .9), a: OPEN, b: OPEN }), low = p.seen.cells.find(c => c.rect.y0 < 12)!;
    const q = min === undefined ? p : { ...p, design: { ...p.design, construction: { ...p.design.construction, fittingHeightsMm: { drawer: { min, max } } } } as typeof p.design };
    const l = landFitting(PLATFORM_STUDIO, q, newFitting(PLATFORM_STUDIO, q, kind), { x: 80, y: low.rect.y0 }, { x: 80, y: low.rect.y0 + 1 }, { tolerance: 2, rest: 8, fill: true });
    return l.ok ? l.item.h : l.message;
  };
  assert.equal(put(29.9), 29.9, 'a 29.9 cm space holds one 29.9 cm drawer, no gap above it');
  assert.equal(put(18), 18);
  assert.equal(put(100), 22, 'a tall space: the usual height, room for more');
  assert.equal(put(30, 'shoe'), 30);
  assert.equal(put(60, 'shoe'), 24);
  assert.equal(put(40, 'drawer', 150, 200), 20);
  assert.equal(put(25, 'drawer', 150, 200), 20);
  assert.equal(put(18, 'drawer', 150, 200), 18, 'a space lower than the highest is filled');
  assert.equal(put(40, 'drawer', 240, 280), 24);
  assert.equal(put(26, 'drawer', 240, 280), 26);
  assert.match(String(put(22, 'drawer', 240, 280)), /needs 24 cm of height/);
});

test('a board is carried as far as it goes and says what stops it; an even set of drawers behind it stays whole', () => {
  const p = piece({ axis: 'h', at: 70, a: { fill: 'drawers', count: 3, front: 'open' }, b: OPEN }), board = p.drawing.panels.find(b => p.seen.roles.get(b.id) === 'inner')!, floor = p.seen.cells[0]!.rect.y0;
  const carry = (to: number) => carryBoard(PLATFORM_STUDIO, p, board.id, (d, v, free) => movePanel(d, board.id, v, free ? 0 : 2).drawing, board.at, to, d => commands.check(recognize(d).sketch!).problems[0]?.message);
  const up = carry(board.at + 10);
  assert.equal(up.stopped, undefined);
  assert.equal(standing(pieceOf(up.drawing)).length, 3);
  const down = carry(floor + 5);
  assert.match(down.stopped ?? '', /drawer is in the way/);
  assert.ok(Math.abs(down.at - (floor + 45.9)) < .5, `down onto three drawers at their lowest: ${down.at}`);
  sound(pieceOf(down.drawing));
  const side = [...p.drawing.panels].filter(b => b.axis === 'v').sort((a, b) => b.at - a.at)[0]!;
  const far = carryBoard(PLATFORM_STUDIO, p, side.id, (d, v) => movePanel(d, side.id, v, 0).drawing, side.at, 10, d => commands.check(recognize(d).sketch!).problems[0]?.message);
  assert.ok(far.stopped && far.at > 20, JSON.stringify(far.at));
  sound(pieceOf(far.drawing));
});

test('a line drawn lands where it was drawn, pulled only by what is right beside it', () => {
  const p = piece(OPEN), middle = (p.seen.cells[0]!.rect.y0 + p.seen.cells[0]!.rect.y1) / 2;
  const at = (y: number) => { const meant = readInk(Array.from({ length: 40 }, (_, k) => ({ x: 4 + k * 3.9, y })), p.drawing, { scale: .4 }); assert.ok(meant.kind === 'drawing'); return keepStroke(PLATFORM_STUDIO, p, meant.drawing)!.added[0]!.at; };
  assert.ok(Math.abs(at(middle + 1) - middle) < .1, 'a centimetre off the middle: the middle');
  for (const off of [-40, -7, 5, 7, 12, 60]) assert.ok(Math.abs(at(middle + off) - middle - off) <= .6, `${off} cm off the middle: ${at(middle + off) - middle}`);
});

test('the boards a fitting is closed with when it is built are drawn: over a stack, not between it or under a shelf', () => {
  const p = drop(drop(piece({ axis: 'v', at: 78.2, a: OPEN, b: OPEN }), 'drawer', 120, 15), 'drawer', 120, 40), box = p.seen.box!, stack = standing(p), built = builtBoards(PLATFORM_STUDIO, p.design, box);
  assert.equal(built.length, 1);
  const [x0, x1] = [p.seen.cells.at(-1)!.rect.x0, p.seen.cells.at(-1)!.rect.x1], top = Math.max(...objectsOf(PLATFORM_STUDIO, p).filter(o => o.item).map(o => o.rect.y1));
  assert.equal(stack.length, 2);
  assert.deepEqual([r1(built[0]!.x0), r1(built[0]!.x1), r1(built[0]!.y1)], [r1(x0), r1(x1), r1(top)]);
  assert.deepEqual(builtBoards(PLATFORM_STUDIO, piece({ fill: 'shelves', count: 3, front: 'open' }).design, box), [], 'a shelf is drawn already');
});

test('a typed height moves the top alone, and gives up where what is inside needs the height', () => {
  const p = drop(piece({ axis: 'h', at: 100, a: { fill: 'drawers', count: 4, front: 'open' }, b: OPEN }), 'shoe', 80, 125), was = standing(p), none = () => undefined;
  const taller = pieceOf(topAt(PLATFORM_STUDIO, p, 240, none)!);
  assert.equal(taller.seen.sketch!.h, 240);
  assert.deepEqual(standing(taller), was);
  assert.equal(pieceOf(topAt(PLATFORM_STUDIO, p, 150, none)!).seen.sketch!.h, 150);
  assert.equal(topAt(PLATFORM_STUDIO, p, 115, none), null);
});

test('a door set on one of the spaces it closes is set on all of them; each can have its own', () => {
  const p = piece({ axis: 'v', at: 58.2, a: { fill: 'empty', front: 'door', hinge: 'left' }, b: OPEN }), shelf = boardAcross(PLATFORM_STUDIO, p, 'h', { x: 30, y: 60 }, 2);
  assert.ok('kept' in shelf);
  const q = pieceOf(done(shelf.kept).drawing), [low] = q.seen.cells.filter(c => c.cell.shared);
  assert.equal(behindDoor(q.seen, low!.path).length, 2);
  const right = recognize(setDoor(q.drawing, q.seen, low!.path, { front: 'door', hinge: 'right' })).cells.filter(c => c.cell.front === 'door');
  assert.deepEqual(right.map(c => [c.cell.hinge, !!c.cell.shared]), [['right', true], ['right', true]]);
  const own = recognize(setDoor(q.drawing, q.seen, low!.path, {}, true)).cells.filter(c => c.cell.front === 'door');
  assert.deepEqual(own.map(c => c.cell.shared), [undefined, undefined]);
  assert.ok(recognize(setDoor(q.drawing, q.seen, low!.path, { front: 'open' })).cells.every(c => c.cell.front === 'open'));
});

test('a stroke of the pen on a piece keeps what is in it', () => {
  const p = drop(drop(piece(OPEN), 'drawer', 80, 15), 'drawer', 80, 40), was = standing(p), line = (y: number) => Array.from({ length: 40 }, (_, k) => ({ x: 4 + k * 3.9, y: y + Math.sin(k) * .4 }));
  const stroke = (y: number) => { const meant = readInk(line(y), p.drawing, { scale: .4 }); assert.ok(meant.kind === 'drawing'); return keepStroke(PLATFORM_STUDIO, p, meant.drawing); };
  const over = stroke(120)!;
  assert.deepEqual(standing(pieceOf(done(over.kept).drawing)), was);
  const through = stroke(was[1]![2] + 5)!, between = pieceOf(done(through.kept).drawing);
  assert.equal(standing(between).length, 2);
  assert.ok(Math.abs(through.added[0]!.at - was[1]![2]) < 1, 'drawn through the second drawer: between the two');
  sound(between);
});

test('an edge is dragged: free it stops at the kind\'s limits, shared by two drawers it moves both', () => {
  let p = drop(piece(OPEN), 'drawer', 80, 15);
  const floor = p.seen.cells[0]!.rect.y0, first = () => objectsOf(PLATFORM_STUDIO, p)[0]!;
  p = pieceOf(sizeFitting(PLATFORM_STUDIO, p, first(), 'top', floor + 27, 0));
  assert.deepEqual(standing(p).map(s => s[3]), [27]);
  assert.deepEqual(standing(pieceOf(sizeFitting(PLATFORM_STUDIO, p, first(), 'top', 200, 0))).map(s => s[3]), [30], 'no taller than a drawer is made');
  assert.deepEqual(standing(pieceOf(sizeFitting(PLATFORM_STUDIO, p, first(), 'top', 0, 0))).map(s => s[3]), [15], 'nor lower');
  p = drop(p, 'drawer', 80, floor + 38);
  assert.deepEqual(standing(p).map(s => [s[2], s[3]]), [[floor, 27], [floor + 27, 22]]);
  p = pieceOf(sizeFitting(PLATFORM_STUDIO, p, first(), 'top', floor + 24, 0));
  assert.deepEqual(standing(p).map(s => [r1(s[2] - floor), s[3]]), [[0, 24], [24, 25]]);
  sound(p);
});

test('a copy stands over what it is copied from, or in the nearest room that takes it', () => {
  let p = drop(piece({ axis: 'v', at: 78.2, a: OPEN, b: OPEN }), 'shoe', 40, 18);
  const floor = p.seen.cells[0]!.rect.y0;
  for (const _ of [1, 2, 3]) p = pieceOf(putFitting(PLATFORM_STUDIO, landed(copyFitting(PLATFORM_STUDIO, p, objectsOf(PLATFORM_STUDIO, p).at(-1)!))).drawing);
  assert.deepEqual(standing(p).map(s => [s[0], r1(s[2] - floor)]), [['shoe', 0], ['shoe', 24], ['shoe', 48], ['shoe', 72]]);
  const tight = piece({ axis: 'v', at: 78.2, a: { axis: 'h', at: 25, a: { fill: 'drawers', count: 1, front: 'open' }, b: { fill: 'rail', front: 'open' } }, b: OPEN });
  const copy = landed(copyFitting(PLATFORM_STUDIO, tight, objectsOf(PLATFORM_STUDIO, tight).find(o => o.item?.k === 'drawer')!));
  assert.ok(copy.rect.x0 > 70, 'no room over it: in the bay beside');
});

test('a board drawn, moved or taken away leaves the fittings standing where they were', () => {
  let p = piece(OPEN);
  const floor = p.seen.cells[0]!.rect.y0;
  for (const y of [15, 40, 62]) p = drop(p, 'drawer', 80, y);
  const was = standing(p);
  const shelf = boardAcross(PLATFORM_STUDIO, p, 'h', { x: 80, y: 120 }, 2);
  assert.ok('kept' in shelf);
  let q = pieceOf(done(shelf.kept).drawing);
  assert.equal(q.seen.cells.length, 2);
  assert.deepEqual(standing(q), was, 'a shelf put in over them');
  // Pressed down on them: they give way to their least height, and then it goes no further.
  const id = shelf.panel.id;
  q = pieceOf(done(editBoards(PLATFORM_STUDIO, q, d => movePanel(d, id, floor + 60, 0).drawing)).drawing);
  assert.equal(standing(q).length, 3);
  assert.ok(standing(q).every(s => s[3] >= 15) && standing(q).at(-1)![2] + standing(q).at(-1)![3] <= floor + 59.2, JSON.stringify(standing(q)));
  sound(q);
  const past = editBoards(PLATFORM_STUDIO, q, d => movePanel(d, id, floor + 40, 0).drawing);
  assert.ok(!past.ok && /drawer is in the way/.test(past.message), JSON.stringify(past));
  // Taken away, nothing moves.
  const back = pieceOf(done(editBoards(PLATFORM_STUDIO, q, d => removePanel(d, id))).drawing);
  assert.equal(back.seen.cells.length, 1);
  assert.deepEqual(standing(back), standing(q));
  // A side pulled out: they are wider, at the same heights.
  const side = [...q.seen.roles].filter(([, role]) => role === 'side').map(([sid]) => q.drawing.panels.find(x => x.id === sid)!).sort((a, b) => b.at - a.at)[0]!;
  const wide = pieceOf(done(editBoards(PLATFORM_STUDIO, q, d => movePanel(d, side.id, side.at + 30, 0).drawing)).drawing);
  assert.deepEqual(standing(wide).map(s => [s[2], s[3]]), standing(q).map(s => [s[2], s[3]]));
});

test('a line drawn through a stack of drawers goes between two of them', () => {
  const p = piece({ fill: 'drawers', count: 8, front: 'open' }), was = standing(p), joint = was[3]![2];
  const shelf = boardAcross(PLATFORM_STUDIO, p, 'h', { x: 80, y: joint + 7 }, 2);
  assert.ok('kept' in shelf, JSON.stringify(shelf));
  const q = pieceOf(done(shelf.kept).drawing), after = standing(q);
  assert.equal(after.length, 8, 'every drawer is still there');
  assert.ok(after.every((s, i) => Math.abs(s[2] - was[i]![2]) <= 1.8 && Math.abs(s[3] - was[i]![3]) <= 1.8), JSON.stringify({ was, after }));
  sound(q);
});

test('a shelf of an even set is moved or taken out by itself, as a board', () => {
  const p = piece({ fill: 'shelves', count: 3, front: 'open' }), shelves = objectsOf(PLATFORM_STUDIO, p).filter(o => o.board);
  assert.equal(shelves.length, 3);
  const taken = asBoard(PLATFORM_STUDIO, p, shelves[1]!)!;
  assert.ok(taken);
  const boards = (q: SketchPiece) => q.drawing.panels.filter(b => q.seen.roles.get(b.id) === 'inner').map(b => b.at).sort((a, b) => a - b);
  assert.deepEqual(boards(taken.piece), shelves.map(s => Math.round((s.rect.y0 + s.rect.y1) * 5) / 10));
  const moved = pieceOf(done(editBoards(PLATFORM_STUDIO, taken.piece, d => movePanel(d, taken.id, 130, 0).drawing)).drawing);
  assert.deepEqual(boards(moved), [boards(taken.piece)[0], 130, boards(taken.piece)[2]].sort((a, b) => a! - b!));
  const copy = copyBoard(PLATFORM_STUDIO, moved, taken.id);
  assert.ok('kept' in copy && copy.kept.ok);
  sound(moved);
  // A drawer let go between two of them stands on the lower one; the shelves are where they were.
  const q = drop(p, 'drawer', 80, (shelves[0]!.rect.y1 + shelves[1]!.rect.y0) / 2 - 10);
  assert.deepEqual(boards(q), boards(taken.piece));
  assert.equal(standing(q)[0]![2], shelves[0]!.rect.y1);
  sound(q);
});

test('a shelf added behind a door stays behind that one door, and a redrawn piece keeps its door over several spaces', () => {
  const p = piece({ axis: 'v', at: 58.2, a: { fill: 'rail', front: 'door', hinge: 'left' }, b: OPEN }, 160);
  const shelf = boardAcross(PLATFORM_STUDIO, p, 'h', { x: 30, y: 60 }, 2);
  assert.ok('kept' in shelf);
  const q = pieceOf(done(shelf.kept).drawing), { design, problems } = commands.check(q.seen.sketch!);
  assert.deepEqual(problems, []);
  const doors = (d: typeof design) => cabinetDoors(PLATFORM_STUDIO, d, sectionWidths(PLATFORM_STUDIO, d)).filter(x => x.of > 0);
  assert.deepEqual(doors(design).map(d => [d.openings.length, d.of]), [[2, 1]], 'one door over the shelf and what is above it');
  // Its own style and handle set in the editor, read back, and built again as it was.
  const key = leafKey(doors(design)[0]!.bay, doors(design)[0]!.row), styled = { ...design, fronts: { ...design.fronts, leaves: { ...design.fronts!.leaves, [key]: { ...design.fronts!.leaves![key], handle: { kind: 'knob' } } } } } as typeof design;
  const read = designToSketch(PLATFORM_STUDIO, styled, PLATFORM_OFFER.offersFitting);
  assert.ok(read.ok);
  const again = commands.check(recognize(drawingFromSketch(read.sketch)).sketch!, styled);
  assert.deepEqual(again.problems, []);
  assert.deepEqual(doors(again.design).map(d => [d.openings.length, d.of]), [[2, 1]]);
  assert.deepEqual(again.design.fronts?.leaves, styled.fronts?.leaves);
  // Taken off, it is off every space it closed.
  const bare = q.seen.cells.filter(c => c.cell.front !== 'open').reduce((d, c) => markFront(d, c.rect, { front: 'open' }), q.drawing);
  assert.ok(recognize(bare).cells.every(c => c.cell.front === 'open'));
});

test('an upright drawn through fittings leaves them on the wider side, or is not drawn when they need the width', () => {
  let p = drop(piece(OPEN, 100), 'drawer', 50, 15);
  const wide = boardAcross(PLATFORM_STUDIO, p, 'v', { x: 35, y: 150 }, 1);
  assert.ok('kept' in wide);
  const q = pieceOf(done(wide.kept).drawing);
  assert.deepEqual(standing(q).length, 1);
  assert.ok(standing(q)[0]![1] > 30);
  p = drop(piece(OPEN, 60), 'short', 30, 150);
  const none = boardAcross(PLATFORM_STUDIO, p, 'v', { x: 30, y: 60 }, 1);
  assert.ok('kept' in none && !none.kept.ok && /in the way: it needs 45 cm of width/.test(none.kept.message), JSON.stringify(none));
});

test('a partial board beside fittings leaves them, and a free end stretched keeps them too', () => {
  let p = drop(piece(OPEN), 'drawer', 80, 15);
  const floor = p.seen.cells[0]!.rect.y0, left = p.seen.cells[0]!.rect.x0;
  const part = editBoards(PLATFORM_STUDIO, p, d => ({ ...d, panels: [...d.panels, { id: 'part', axis: 'h', at: floor + 100, from: left, to: left + 60 }] }));
  p = pieceOf(done(part).drawing);
  assert.equal(p.seen.roles.get('part'), 'inner');
  assert.deepEqual(standing(p).map(s => [s[0], s[2], s[3]]), [['drawer', floor, 22]]);
  const longer = pieceOf(done(editBoards(PLATFORM_STUDIO, p, d => stretchPanel(d, 'part', 'to', left + 90, 0).drawing)).drawing);
  assert.deepEqual(standing(longer).map(s => [s[0], s[2], s[3]]), [['drawer', floor, 22]]);
  assert.ok(findObject(PLATFORM_STUDIO, longer, objectsOf(PLATFORM_STUDIO, longer).find(o => o.item)));
});

test('whatever is put in, moved, sized, drawn or taken out, nothing else is lost and the piece can always be built', () => {
  // The same hundreds of edits every run: each either made, with every other fitting still there, or refused with a reason.
  let seed = 7;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647, pick = <T>(all: readonly T[]) => all[Math.floor(rnd() * all.length)]!;
  const kinds = ['drawer', 'short', 'long', 'shoe', 'basket', 'folded'] as const;
  const count = (p: SketchPiece) => objectsOf(PLATFORM_STUDIO, p).filter(o => o.item).length;
  let made = 0;
  for (let round = 0; round < 12; round++) {
    let p = piece(pick([OPEN, { fill: 'drawers', count: 8, front: 'open' }, { axis: 'v', at: 70, a: { fill: 'shelves', count: 4, front: 'open' }, b: { fill: 'rail', front: 'pair' } }] as SketchNode[]), 120 + Math.round(rnd() * 60), 220);
    for (let k = 0; k < 40; k++) {
      const box = p.seen.box!, at = { x: box.x0 + rnd() * (box.x1 - box.x0), y: box.y0 + rnd() * (box.y1 - box.y0) }, n = count(p), what = Math.floor(rnd() * 7), all = objectsOf(PLATFORM_STUDIO, p), fit = pick(all.filter(o => o.item)), inner = pick(p.drawing.panels.filter(b => p.seen.roles.get(b.id) === 'inner'));
      let next: SketchDrawing | undefined, expected = n;
      if (what === 0) { const l = landFitting(PLATFORM_STUDIO, p, newFitting(PLATFORM_STUDIO, p, pick(kinds)), at, at, { tolerance: 2, rest: 8 }); if (l.ok) { next = putFitting(PLATFORM_STUDIO, l).drawing; expected++; } else assert.ok(l.message); }
      else if (what === 1 && fit) { const l = landFitting(PLATFORM_STUDIO, withoutFitting(PLATFORM_STUDIO, p, fit), fit.item!, at, at, { tolerance: 2, rest: 8 }); if (l.ok) next = putFitting(PLATFORM_STUDIO, l).drawing; }
      else if (what === 2 && fit) next = sizeFitting(PLATFORM_STUDIO, p, fit, rnd() > .5 ? 'top' : 'bottom', at.y, 2);
      else if (what === 3) { const b = boardAcross(PLATFORM_STUDIO, p, rnd() > .5 ? 'h' : 'v', at, 2); if ('kept' in b && b.kept.ok) next = b.kept.drawing; }
      else if (what === 4 && inner) { const kept = editBoards(PLATFORM_STUDIO, p, d => movePanel(d, inner.id, inner.axis === 'h' ? at.y : at.x, 2).drawing); if (kept.ok) next = kept.drawing; else assert.ok(kept.message); }
      else if (what === 5 && inner) { const kept = editBoards(PLATFORM_STUDIO, p, d => removePanel(d, inner.id)); if (kept.ok) next = kept.drawing; }
      else if (what === 6 && fit) { next = withoutFitting(PLATFORM_STUDIO, p, fit).drawing; expected--; }
      if (!next) continue;
      const seen = recognize(next);
      // What the sheet does not let go: a board carried past another, or a piece with one bay or more too narrow (sketch-carry.ts).
      if (!seen.sketch || seen.problems.length || commands.check(seen.sketch).problems.length) { assert.ok(what === 3 || what === 4 || what === 5, `edit ${what} left a problem: ${JSON.stringify([seen.problems, seen.sketch && commands.check(seen.sketch).problems])}`); continue; }
      const q = pieceOf(next);
      assert.equal(count(q), expected, `edit ${what} in round ${round}, step ${k}`);
      p = q;
      made++;
    }
    sound(p, `round ${round}`);
  }
  assert.ok(made > 200, `most edits are made: ${made}`);
});
