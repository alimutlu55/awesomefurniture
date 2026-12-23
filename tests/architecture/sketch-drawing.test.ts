import { layoutSketch } from '../../src/furniture/domain/sketch/sketch-layout';
import { PLATFORM_STUDIO } from '../helpers/platform-catalog';
import test from 'node:test';
import { PLATFORM_OFFER } from './platform-offer';
import assert from 'node:assert/strict';
import { addPanel, emptyDrawing, endsNear, markSpace, movePanel, panelEndNear, panelGaps, panelNear, readDrag, removePanel, setPanelGap, stretchPanel, T, type SketchDrawing } from '../../src/ideas/domain/sketch/sketch-panels';
import { drawingFromSketch, recognize, tidyFrame } from '../../src/ideas/domain/sketch/sketch-recognize';
import { sketchToDesign } from '../../src/furniture/domain/sketch/sketch-design';
import { sketchProblems } from '../../src/furniture/domain/sketch/sketch-rules';
import { newSketch, type Sketch } from '../../src/design/domain/sketch/sketch';
import { makePiece } from '../../src/build/domain/make-parts';
import { verifyPiece } from '../../src/build/domain/make-verify';
import { cabinetDoorLeaves } from '../../src/furniture/domain/wardrobe/door-layout';
import { sectionWidths } from '../../src/furniture/domain/wardrobe/shape/wardrobe-shape';
import { alone } from './rule-fixtures';
import { studioContext } from '../../src/catalogue/domain/studio-context';
import { platformCatalog } from '../../src/setup/domain/platform-catalog';
const platformPort = studioContext(platformCatalog());

/** Drawing on a blank sheet, as on paper: each drag is a board, snapped; the boards are read as a piece. */

const TOL = 2;
const draw = (d: SketchDrawing, a: [number, number], b: [number, number]) => {
  const drag = readDrag(d, { x: a[0], y: a[1] }, { x: b[0], y: b[1] }, TOL);
  assert.equal(drag.kind, 'panel', `a drag from ${a} to ${b} draws a board`);
  const added = addPanel(d, drag as never);
  assert.ok(added.ok, !added.ok ? added.message : '');
  return added.drawing;
};

/** Sides, a top over them, a base, a shelf across, an upright above it: every stroke a little crooked. */
function wardrobe(): SketchDrawing {
  let d = emptyDrawing(60);
  d = draw(d, [10.6, 1.2], [11.3, 199.3]);
  d = draw(d, [109.6, .8], [110.2, 200.6]);
  d = draw(d, [9.4, 199.4], [111.5, 200.3]);
  d = draw(d, [14, 9.2], [104, 8.6]);
  d = draw(d, [20, 100.4], [100, 101.3]);
  d = draw(d, [61, 106], [60.4, 190]);
  return d;
}

test('a stroke up or down is an upright, sideways a shelf, a crooked one a board along its main direction; a short one is a tap', () => {
  const d = emptyDrawing();
  assert.equal(readDrag(d, { x: 0, y: 0 }, { x: 3, y: 80 }, TOL).kind, 'panel');
  assert.equal((readDrag(d, { x: 0, y: 0 }, { x: 3, y: 80 }, TOL) as { panel: { axis: string } }).panel.axis, 'v');
  assert.equal((readDrag(d, { x: 0, y: 50 }, { x: 90, y: 54 }, TOL) as { panel: { axis: string } }).panel.axis, 'h');
  assert.equal((readDrag(d, { x: 0, y: 0 }, { x: 60, y: 80 }, TOL) as { panel: { axis: string } }).panel.axis, 'v', 'steeper than flat: an upright');
  assert.equal((readDrag(d, { x: 0, y: 0 }, { x: 80, y: 60 }, TOL) as { panel: { axis: string } }).panel.axis, 'h');
  assert.equal(readDrag(d, { x: 5, y: 5 }, { x: 6, y: 6 }, TOL).kind, 'tap');
});

test('boards snap: one side\'s end to the other\'s, the top to the sides\' tops and outer faces, a shelf face to face, an upright between two boards', () => {
  const d = wardrobe(), [left, right, top, base, shelf, upright] = d.panels;
  assert.equal(right!.from, left!.from, 'the sides end together: no floor line to reach');
  const mm = (v: number) => Math.round(v * 10) / 10;
  assert.equal(top!.from, mm(left!.at - T / 2), 'the top over the left side');
  assert.equal(top!.to, mm(right!.at + T / 2), 'and over the right one');
  assert.deepEqual([shelf!.from, shelf!.to], [mm(left!.at + T / 2), mm(right!.at - T / 2)], 'a shelf reaches face to face');
  assert.deepEqual([upright!.from, upright!.to], [mm(shelf!.at + T / 2), mm(top!.at - T / 2)], 'an upright drawn inside a space crosses it');
  assert.equal(base!.at, Math.round((left!.from + 8 + T / 2) * 10) / 10, 'the base snaps to the plinth above the sides\' bottom');
  assert.ok(d.panels.every(p => [p.at, p.from, p.to].every(v => Math.abs(v * 10 - Math.round(v * 10)) < 1e-9)), 'whole millimetres');
});

test('the drawing is read as a piece: sides, top, base, and the boards between as its splits', () => {
  const r = recognize(wardrobe());
  assert.ok(r.sketch, JSON.stringify(r.problems));
  assert.deepEqual(r.problems, []);
  assert.deepEqual([...new Set(r.roles.values())].sort(), ['base', 'inner', 'side', 'top']);
  assert.equal(r.cells.length, 3, 'below the shelf, and two spaces above it');
  assert.equal(r.sketch!.w, Math.round((r.box!.x1 - r.box!.x0) * 10) / 10);
});

test('a piece drawn anywhere on the sheet is the same piece: its bottom is where its sides end', () => {
  const low = recognize(wardrobe());
  const raised: SketchDrawing = { ...wardrobe(), panels: wardrobe().panels.map(p => p.axis === 'v'
    ? { ...p, from: p.from + 120, to: p.to + 120 } : { ...p, at: p.at + 120 }) };
  const high = recognize(raised);
  assert.deepEqual(high.problems, []);
  assert.deepEqual([high.sketch!.w, high.sketch!.h], [low.sketch!.w, low.sketch!.h]);
  assert.deepEqual(high.sketch!.root, low.sketch!.root);
  const uneven: SketchDrawing = { ...raised, panels: raised.panels.map((p, i) => i === 1 ? { ...p, from: p.from + 20 } : p) };
  assert.deepEqual(recognize(uneven).problems, [], 'one side drawn shorter: still the box it means');
  const [l, r] = tidyFrame(uneven).panels;
  assert.equal(r!.from, l!.from, 'tidied, both sides stand on the same bottom');
});

test('a space is set to how it closes; the mark stays with its space as boards come and go', () => {
  let d = wardrobe();
  const below = recognize(d).cells.find(c => c.rect.y0 < 50)!;
  d = markSpace(d, below.rect, { front: 'open', fill: 'drawers', count: 4 });
  const upper = recognize(d).cells.filter(c => c.rect.y0 > 50);
  d = markSpace(d, upper[0]!.rect, { front: 'door', hinge: 'left' });
  d = markSpace(d, upper[1]!.rect, { front: 'door', glass: 'glass' });
  const r = recognize(d), { design, leaves } = sketchToDesign(PLATFORM_STUDIO, r.sketch!, PLATFORM_OFFER.offersFitting, undefined, platformPort.offered('materials').map(entry => entry.item));
  assert.deepEqual(r.cells.map(c => [c.cell.fill, c.cell.front]), [['drawers', 'open'], ['empty', 'door'], ['empty', 'door']]);
  assert.deepEqual(sketchProblems(PLATFORM_STUDIO, r.sketch!, design, PLATFORM_OFFER.offersFitting, leaves), []);
  const hung = cabinetDoorLeaves(PLATFORM_STUDIO, design, sectionWidths(PLATFORM_STUDIO, design));
  assert.equal(hung.length, 2);
  assert.ok(hung.some(l => l.decorId), 'the glass door hangs in a glass decor');
  for (const mp of [makePiece(PLATFORM_STUDIO, alone(design), 1)]) assert.deepEqual(mp && verifyPiece(PLATFORM_STUDIO, mp).map(f => f.kind + ': ' + f.what), []);
  // Take out the upright: the two spaces above become one, which keeps a door.
  const upright = d.panels.at(-1)!;
  const merged = recognize(removePanel(d, upright.id));
  assert.equal(merged.cells.length, 2);
  assert.equal(merged.cells[1]!.cell.front, 'door');
});

test('moving a side stretches the boards resting on it; a board that stops short is named', () => {
  const d = wardrobe(), right = d.panels[1]!;
  const moved = movePanel(d, right.id, right.at + 20.04, TOL).drawing;
  const top = moved.panels[2]!, shelf = moved.panels[4]!;
  assert.equal(top.to, Math.round((right.at + 20 + T / 2) * 10) / 10);
  assert.equal(shelf.to, Math.round((right.at + 20 - T / 2) * 10) / 10);
  assert.ok(recognize(moved).sketch);
  let loose = draw(wardrobe(), [30, 40], [30, 60]);
  const r = recognize(loose);
  assert.ok(r.problems.some(p => /stops short/.test(p.message)));
  loose = removePanel(loose, loose.panels.at(-1)!.id);
  assert.deepEqual(recognize(loose).problems, []);
  assert.equal(panelNear(d, d.panels[0]!.at + 1, 50, 2)?.id, d.panels[0]!.id);
  // A board's clear gaps, read and typed: the upright above the shelf, 40 cm from the left side.
  const up = d.panels[5]!, gaps = panelGaps(d, up.id);
  assert.ok(gaps.before !== null && gaps.after !== null && Math.abs(gaps.before + gaps.after + T - (d.panels[1]!.at - d.panels[0]!.at - T)) < .11);
  const typed = setPanelGap(d, up.id, 'before', 40);
  assert.equal(panelGaps(typed, up.id).before, 40);
  assert.equal(panelGaps(d, d.panels[4]!.id).before, Math.round((d.panels[4]!.at - d.panels[3]!.at - T) * 10) / 10, 'a shelf over the base');
});

test('until there are two sides and a top, the drawing says what to draw next', () => {
  assert.match(recognize(emptyDrawing()).problems[0]!.message, /two sides/);
  let d = draw(emptyDrawing(), [0, 0], [0, 200]);
  d = draw(d, [100, 0], [100, 200]);
  assert.match(recognize(d).problems[0]!.message, /top/);
});

test('a sketch drawn out reads back as the same sketch: catalog pieces and redraws keep every space', () => {
  const s: Sketch = { ...newSketch(110, 220, 60), fronts: { style: 'shaker' }, root: { axis: 'v', at: 53.2,
    a: { axis: 'h', at: 170, a: { fill: 'rail', front: 'door', hinge: 'left' }, b: { fill: 'empty', front: 'door', glass: 'mirror' } },
    b: { axis: 'h', at: 60, a: { fill: 'drawers', count: 3, front: 'open' }, b: { fill: 'shelves', count: 3, front: 'door' } } } };
  const r = recognize(drawingFromSketch(s, { x: 40 }));
  assert.deepEqual(r.problems, []);
  assert.deepEqual(r.sketch, s);
  assert.equal(layoutSketch(r.sketch!).cells.length, 4);
});

test('every ready sketch in the catalog builds, passes its rules and is buildable, and reads back from its drawing', async () => {
  const { SKETCH_CATALOG } = await import('../../src/ideas/domain/sketch/sketch-catalog');
  assert.ok(SKETCH_CATALOG.length >= 10);
  for (const t of SKETCH_CATALOG) {
    const { design, leaves } = sketchToDesign(PLATFORM_STUDIO, t.sketch, PLATFORM_OFFER.offersFitting, undefined, platformPort.offered('materials').map(entry => entry.item));
    assert.deepEqual(sketchProblems(PLATFORM_STUDIO, t.sketch, design, PLATFORM_OFFER.offersFitting, leaves), [], t.name);
    const mp = makePiece(PLATFORM_STUDIO, alone(design), 1);
    assert.deepEqual(mp && verifyPiece(PLATFORM_STUDIO, mp).map(f => f.kind + ': ' + f.what), [], t.name);
    assert.deepEqual(recognize(drawingFromSketch(t.sketch)).sketch, t.sketch, t.name + ' reads back');
  }
});

test('a board that stops short is lengthened by its end: caught by the side it reaches, and the piece reads again', () => {
  // The screenshot's case: a board along the bottom, stopping well short of the right side (a few centimetres short
  // reads as reaching it).
  let d = emptyDrawing(60);
  d = draw(d, [0.5, 40], [0.5, 280]);
  d = draw(d, [120, 40], [120, 280]);
  d = draw(d, [-.5, 280.5], [121, 280.5]);
  const short = { id: 'b', axis: 'h' as const, at: 40 + T / 2, from: -.4, to: 90 };
  d = { ...d, panels: [...d.panels, short] };
  const before = recognize(d);
  assert.ok(before.problems.some(p => p.panel === 'b' && /stops short: drag its end to the board it meets/.test(p.message)), JSON.stringify(before.problems));
  assert.equal(panelEndNear(short, 90.5, 40.6, 2), 'to', 'its right end is a handle');
  assert.equal(panelEndNear(short, 60, 40.6, 2), undefined, 'its middle is not');
  assert.deepEqual(endsNear(d, 90.5, 40.6, 2).map(e => e.id), ['b'], 'found without picking it first');
  assert.deepEqual(endsNear(d, 90.5, 40.6, 12).filter(e => e.axis === 'h').map(e => [e.id, e.end]), [['b', 'to']], 'a fingertip away, a drag sideways: its free end');
  assert.deepEqual(endsNear(d, 0.5, 279, 12), [], 'a joined end (a side under the top) is not taken: a drag there draws');
  const right = d.panels[1]!;
  const stretched = stretchPanel(d, 'b', 'to', right.at - T / 2 - .8, 2).drawing;
  assert.equal(stretched.panels.find(p => p.id === 'b')!.to, Math.round((right.at - T / 2) * 10) / 10, 'caught by the side\'s face');
  const after = recognize(stretched);
  assert.deepEqual(after.problems, []);
  assert.equal(after.roles.get('b'), 'base', 'along the bottom from side to side: the base');
  // Shorter too, but never shorter than a board is thick, and never into a board in line with it.
  assert.ok(stretchPanel(d, 'b', 'to', -50, 2).drawing.panels.find(p => p.id === 'b')!.to >= short.from + T);
});

test('a board started over a side and stopped short of the other still meets it', () => {
  let d = emptyDrawing(60);
  d = draw(d, [0.5, 40], [0.5, 280]);
  d = draw(d, [110, 40], [110, 280]);
  d = draw(d, [-.5, 280.5], [111, 280.5]);
  d = draw(d, [-.4, 41.2], [92, 41]);
  const board = d.panels.at(-1)!, right = d.panels[1]!;
  assert.equal(board.to, Math.round((right.at - T / 2) * 10) / 10, 'to the right side\'s face');
  assert.deepEqual(recognize(d).problems, []);
});

test('a box drawn as a #: crossing boards with ends sticking out read as the box they mean, and tidy to it', () => {
  // The screenshot: the left side stops just under the bottom board, the right one runs far below and above, the top
  // and the bottom run past the sides.
  const d: SketchDrawing = { ...emptyDrawing(60), panels: [
    { id: 'l', axis: 'v', at: 0, from: 20, to: 250 }, { id: 'r', axis: 'v', at: 114, from: -10, to: 280 },
    { id: 't', axis: 'h', at: 250, from: -25, to: 140 }, { id: 'b', axis: 'h', at: 22, from: -5, to: 140 }] };
  const r = recognize(d);
  assert.deepEqual(r.problems, []);
  assert.deepEqual([r.roles.get('l'), r.roles.get('r'), r.roles.get('t'), r.roles.get('b')], ['side', 'side', 'top', 'base']);
  const t = tidyFrame(d), by = (id: string) => t.panels.find(p => p.id === id)!, y0 = Math.round((22 - 8 - T / 2) * 10) / 10;
  assert.deepEqual([by('l').from, by('r').from], [y0, y0], 'both sides down to a plinth under the base');
  assert.deepEqual([by('l').to, by('r').to], [250 - T / 2, 250 - T / 2], 'and up under the top');
  assert.deepEqual([by('t').from, by('t').to], [-T / 2, 114 + T / 2], 'the top over the sides, no further');
  assert.deepEqual([by('b').from, by('b').to], [T / 2, 114 - T / 2], 'the base between them');
  assert.deepEqual(recognize(t).sketch, r.sketch, 'the same piece, drawn as it is built');
  assert.equal(tidyFrame(t), t, 'a tidy drawing stays as it is');
  // In the order people draw it: once the top is on, tidying leaves the sides' bottoms alone until the base is drawn.
  const three = tidyFrame({ ...d, panels: d.panels.filter(p => p.id !== 'b') });
  assert.deepEqual(three.panels.filter(p => p.axis === 'v').map(p => p.from), [20, -10]);
  assert.equal(recognize(tidyFrame({ ...three, panels: [...three.panels, d.panels[3]!] })).roles.get('b'), 'base');
});

test('sides of any length make a piece, and a line drawn clear of it is left out without stopping the build', () => {
  // A low bench: sides 22 cm long between a base and a top.
  const low: SketchDrawing = { ...emptyDrawing(40), panels: [
    { id: 'l', axis: 'v', at: .9, from: 20, to: 42.1 }, { id: 'r', axis: 'v', at: 119.1, from: 20, to: 42.1 },
    { id: 't', axis: 'h', at: 43, from: 0, to: 120 }, { id: 'b', axis: 'h', at: 21, from: 1.8, to: 118.2 }] };
  const r = recognize(low);
  assert.deepEqual([r.roles.get('l'), r.roles.get('r'), r.roles.get('t'), r.roles.get('b')], ['side', 'side', 'top', 'base']);
  assert.ok(r.sketch, JSON.stringify(r.problems));
  // A stray stroke to the right of a wardrobe, and one above it: left out, the piece unchanged, nothing to put right.
  const d = wardrobe(), clean = recognize(d);
  const strays: SketchDrawing = { ...d, panels: [...d.panels, { id: 's1', axis: 'v', at: 160, from: 10, to: 150 }, { id: 's2', axis: 'h', at: 260, from: 0, to: 110 }] };
  const read = recognize(strays);
  assert.deepEqual([read.roles.get('s1'), read.roles.get('s2')], ['outside', 'outside']);
  assert.deepEqual(read.problems, clean.problems);
  assert.deepEqual(read.sketch, clean.sketch);
});

test('a shelf added under a top that stops a little short of a side is a shelf: the frame is never cut down to it', () => {
  // The screenshot: a # whose top stops 3 cm short of the right side; then a shelf is drawn low across both sides.
  const before: SketchDrawing = { ...emptyDrawing(60), panels: [
    { id: 'b', axis: 'h', at: 0, from: -10, to: 115 }, { id: 'l', axis: 'v', at: 0, from: 0, to: 185 },
    { id: 'r', axis: 'v', at: 85, from: -30, to: 210 }, { id: 't', axis: 'h', at: 185, from: -20, to: 81 }] };
  const r0 = recognize(before);
  assert.equal(r0.roles.get('t'), 'top', 'a top a few centimetres short of a side still reaches it');
  const tidy = tidyFrame(before), t = tidy.panels.find(p => p.id === 't')!;
  assert.equal(t.to, 85 + T / 2, 'and is drawn out to it');
  const withShelf = tidyFrame({ ...tidy, panels: [...tidy.panels, { id: 's', axis: 'h', at: 30, from: T / 2, to: 85 - T / 2 }] });
  const r = recognize(withShelf);
  assert.deepEqual([r.roles.get('t'), r.roles.get('s')], ['top', 'inner'], 'the new board is a shelf');
  assert.ok(withShelf.panels.filter(p => p.axis === 'v').every(p => p.to >= 185 - T / 2 - 1e-6), 'the sides keep their height');
  // A board on the sides above the top (on one side only) keeps the side from being cut under it.
  const above: SketchDrawing = { ...before, panels: [...before.panels.filter(p => p.id !== 't'), { id: 't', axis: 'h', at: 150, from: -1, to: 86 }, { id: 'x', axis: 'h', at: 200, from: 60, to: 84 }] };
  assert.ok(tidyFrame(above).panels.find(p => p.id === 'r')!.to >= 200, 'the right side still holds the board above');
});

test('of an upright and a shelf that both go right across, the upright parts the piece, whichever was drawn first', () => {
  const empty = drawingFromSketch(newSketch(100, 200, 60)), shelf = { id: 'shelf', axis: 'h', at: 100, from: 1.8, to: 98.2 } as const, upright = { id: 'upright', axis: 'v', at: 50, from: 9.8, to: 198.2 } as const;
  for (const boards of [[shelf, upright], [upright, shelf]]) {
    const { sketch, cells, roles, problems } = recognize({ ...empty, panels: [...empty.panels, ...boards] });
    assert.deepEqual([(sketch!.root as { axis?: string }).axis, cells.map(c => c.path)], ['v', ['aa', 'ab', 'ba', 'bb']]);
    assert.deepEqual([roles.get('shelf'), roles.get('upright'), problems], ['inner', 'inner', []]);
  }
  const stops = recognize({ ...empty, panels: [...empty.panels, upright, { ...shelf, to: 55 }] });
  assert.deepEqual([stops.roles.get('shelf'), stops.problems.length, stops.problems[0]?.panel], ['loose', 1, 'shelf'], 'right across one section and a stub in the next: it does not stand');
});

test('round a short shelf each room is open to the floor where the section is, and drawing it again says the same', () => {
  const open = drawingFromSketch({ ...newSketch(100, 200, 60), root: { fill: 'empty', front: 'open', floor: 'open' } });
  assert.deepEqual(open.floorGaps, [{ from: 1.8, to: 98.2 }]);
  const { sketch, cells } = recognize({ ...open, panels: [...open.panels, { id: 'shelf', axis: 'h', at: 100, from: 1.8, to: 50 }] });
  assert.deepEqual(cells.map(c => [c.path, c.parent, c.cell.floor]), [['#0', '', 'open'], ['#1', '', 'open'], ['#2', '', 'open']]);
  assert.deepEqual(recognize(drawingFromSketch(sketch!)).sketch, sketch);
});
