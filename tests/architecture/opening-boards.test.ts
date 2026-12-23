import { PLATFORM_STUDIO } from '../helpers/platform-catalog';
import type { EditorDesign } from '../../src/design/domain/wardrobe/editor-design';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createEditorState } from '../../src/furniture/application/projects/editor-state';
import { createWardrobeGeometry } from '../../src/furniture/domain/geometry/wardrobe-geometry.js';
import { cabinetDoors } from '../../src/furniture/domain/wardrobe/door-layout';
import { doorOffers, putDoors } from '../../src/doors/domain/door-offers';
import { createOpeningBoardCommands } from '../../src/doors/application/commands/opening-boards';
import { choosing, pieceOf } from '../helpers/worked';

/** A divider or a fixed shelf put in an opening doors do not fit, where the person puts it (opening-boards.ts). */

const widths = (s: EditorDesign) => createWardrobeGeometry(PLATFORM_STUDIO, () => s).widths();
const piece = (over: Partial<EditorDesign> = {}): EditorDesign => ({ ...createEditorState(PLATFORM_STUDIO), w: 200, h: 220, d: 60, n: 1, doors: 'none', secs: [[], [], [], [], [], []], dividers: [], ...over });
function commands(s: EditorDesign) {
  const said: string[] = [], steps: string[] = [];
  const effects = { checkpoint: () => { steps.push(JSON.stringify(s)); }, changed: () => { /* drawn by the editor */ }, report: (m: string) => { said.push(m); }, requestUndo: () => { /* unused */ } };
  return { said, steps, ...createOpeningBoardCommands({ studioCtx: PLATFORM_STUDIO, ...choosing(pieceOf(s)), effects }) };
}
const offers = (s: EditorDesign) => doorOffers(PLATFORM_STUDIO, s, widths(s));
const hung = (s: EditorDesign) => cabinetDoors(PLATFORM_STUDIO, s, widths(s)).filter(d => d.of > 0).map(d => [Math.round(d.x1 - d.x0), d.of]);

test('a divider goes where it was put and no door comes with it: both sides then offer theirs', () => {
  const s = piece(), c = commands(s);
  assert.equal(c.placeBoard('0.0', 'divider', 100), true);
  assert.equal(s.dividers.length, 1);
  assert.equal(s.dividers[0]!.orientation, 'vertical');
  assert.equal(s.doors, 'none');
  assert.equal(c.steps.length, 1, 'one undo step');
  assert.deepEqual(offers(s).offers.map(o => [Math.round(o.area.x1 - o.area.x0), o.leaves]), [[100, 2], [100, 2]]);
});

test('while it is moved each side says its size and the doors it would take, and nothing is changed', () => {
  const s = piece(), before = JSON.stringify(s), c = commands(s);
  const at70 = c.boardPreview('0.0', 'divider', 70)!;
  assert.deepEqual(at70.sides.map(q => [q.size, q.leaves, q.problem]), [[70, 2, undefined], [130, 0, 'wide']]);
  assert.deepEqual(c.boardPreview('0.0', 'divider', 50)!.sides.map(q => [q.size, q.leaves]), [[50, 1], [150, 0]]);
  assert.equal(JSON.stringify(s), before);
  assert.deepEqual([c.steps, c.said], [[], []]);
});

test('it stays far enough from both ends for a side to be of use', () => {
  const p = commands(piece()).boardPreview('0.0', 'divider', 3)!;
  assert.ok(p.at >= 25 && p.at < 40, String(p.at));
});

test('an opening too tall takes a fixed shelf the same way', () => {
  const s = piece({ w: 90, h: 270 }), c = commands(s);
  const shown = c.boardPreview('0.0', 'shelf', 200)!;
  assert.deepEqual(shown.sides.map(q => q.leaves), [2, 2]);
  assert.equal(c.placeBoard('0.0', 'shelf', 200), true);
  assert.equal(s.dividers[0]!.orientation, 'horizontal');
  assert.equal(s.dividers[0]!.held, undefined, 'a fixed shelf');
  assert.equal(s.doors, 'none');
  assert.equal(offers(s).offers.length, 2);
});

test('shelves across the bay stay whole: the divider stands between them', () => {
  const s = piece();
  s.dividers = [70, 130].map(y => ({ i: 0, orientation: 'horizontal' as const, x0: 0, x1: widths(s)[0]!, y }));
  const c = commands(s);
  assert.equal(c.placeBoard('0.0', 'divider', 100), true, c.said.join());
  assert.equal(s.dividers.filter(d => d.orientation === 'horizontal').length, 2);
  assert.equal(s.dividers.filter(d => d.orientation === 'vertical').length, 3);
  assert.deepEqual(offers(s).offers.map(o => [Math.round(o.area.x1 - o.area.x0), o.leaves, o.openings.length]), [[100, 2, 3], [100, 2, 3]]);
});

test('a rail and a shelf across the bay carry on in both parts, at the same height', () => {
  const s = piece({ secs: [[{ k: 'long', h: 150, y: 0 }], [], [], [], [], []] });
  s.dividers = [{ i: 0, orientation: 'horizontal', x0: 0, x1: widths(s)[0]!, y: 170 }];
  const c = commands(s);
  assert.equal(c.placeBoard('0.0', 'divider', 80), true, c.said.join());
  assert.equal(s.n, 2);
  assert.deepEqual(s.secs.slice(0, 2).map(bay => bay.map(it => it.k)), [['long'], ['long']]);
  assert.deepEqual(s.dividers.map(d => [d.i, d.orientation]), [[0, 'horizontal'], [1, 'horizontal']]);
  assert.deepEqual(offers(s).offers.map(o => [Math.round(o.area.x1 - o.area.x0), o.leaves]), [[80, 2], [120, 2]]);
});

test('doors made too wide get the divider asked for on them, and close both parts', () => {
  const s = piece({ w: 120, n: 1 }), made = putDoors(PLATFORM_STUDIO, s, widths(s));
  assert.ok(!('reason' in made));
  Object.assign(s, { fronts: made.fronts, doors: made.doors, w: 150 });
  s.fronts = { ...s.fronts, leaves: { ...s.fronts!.leaves, '0.0': { ...s.fronts!.leaves!['0.0'], style: 'shaker' } } };
  assert.equal(offers(s).faults.length, 1);
  const c = commands(s);
  assert.deepEqual(c.boardPreview('0.0', 'divider', 75)!.sides.map(q => [q.size, q.leaves]), [[75, 2], [75, 2]]);
  assert.equal(c.placeBoard('0.0', 'divider', 75), true);
  assert.deepEqual(hung(s), [[75, 2], [75, 2]]);
  assert.deepEqual(offers(s).faults, []);
  for (const d of cabinetDoors(PLATFORM_STUDIO, s, widths(s))) assert.equal(s.fronts?.leaves?.[d.bay + '.' + d.row]?.style, 'shaker');
});

test('where something stands in the way it says what, and nothing is changed', () => {
  const s = piece({ w: 90, h: 270, secs: [[{ k: 'long', h: 150, y: 0 }], [], [], [], [], []] }), c = commands(s), before = JSON.stringify(s);
  assert.match(c.boardPreview('0.0', 'shelf', 100)!.reason ?? '', /in the way/);
  assert.equal(c.placeBoard('0.0', 'shelf', 100), false);
  assert.equal(c.said.length, 1);
  assert.equal(JSON.stringify(s), before);
});

test('a bay made two leaves the bays after it as they were: the one open to the floor', () => {
  const s = piece({ w: 260, n: 2, wt: [195, 60, 100, 100, 100, 100], secs: [[{ k: 'rail', h: 100, p: 60 } as never], [], [], [], [], []], openFloors: [1] });
  const { misfits } = offers(s), wide = misfits.find(o => o.openings[0]!.bay === 0)!;
  assert.ok(wide, 'the wide bay takes no hinged doors as it is');
  const { placeBoard } = commands(s);
  assert.equal(placeBoard(wide.key, 'divider', 100), true);
  assert.deepEqual([s.n, s.openFloors], [3, [2]]);
});
