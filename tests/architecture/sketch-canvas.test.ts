// What the sketch sheet draws: the boards, the spaces and what they hold, the doors, the sizes, what is picked, and what is
// shown over the drawing while a hand draws or holds something. Read off the picture as a person sees it: what is there, where
// it is (centimetres, y up) and what lies over what.
import test from 'node:test';
import assert from 'node:assert/strict';
import { newSketch, type SketchCell, type SketchNode, type SketchRect } from '../../src/design/domain/sketch/sketch';
import type { SketchDrawing } from '../../src/ideas/domain/sketch/sketch-panels';
import { drawingFromSketch, recognize } from '../../src/ideas/domain/sketch/sketch-recognize';
import { setLengthUnit } from '../../src/kit/presentation/length-unit-state';
import { sketchCanvasMarkup, type SketchScene } from '../../src/ideas/presentation/sketch/sketch-canvas';

const OPEN: SketchCell = { fill: 'empty', front: 'open' }, VIEW: SketchRect = { x0: -20, x1: 120, y0: -20, y1: 220 };
const holds = (fill: SketchCell['fill'], more: Partial<SketchCell> = {}): SketchCell => ({ fill, front: 'open', ...more });
/** A piece 100 wide and 200 high, laid out by `root`. Its boards are named in the order they are drawn: its left and right side, top and base, then those inside. */
const drawingOf = (root: SketchNode, more: Partial<SketchDrawing> = {}): SketchDrawing => {
  const d = drawingFromSketch({ ...newSketch(100, 200, 60), root });
  return { ...d, panels: d.panels.map((p, k) => ({ ...p, id: ['left', 'right', 'top', 'base'][k] ?? 'inner' + (k - 3) })), ...more };
};
const LEFT_RIGHT: SketchNode = { axis: 'v', at: 40, a: OPEN, b: OPEN };

const r2 = (v: number) => Math.round(v * 100) / 100;
type Seen = { readonly is: string; readonly at?: readonly number[]; readonly says?: string; readonly markup: string };
/** The picture, bottom to top: each element by its class, with its place `[left, right, bottom, top]` where it is a rectangle and its words where it has some. */
function picture(scene: Partial<SketchScene> & { drawing: SketchDrawing }) {
  const markup = sketchCanvasMarkup({ seen: recognize(scene.drawing), px: .5, view: VIEW, ...scene }), all: Seen[] = [];
  for (const [whole, tag, attrs, words] of markup.matchAll(/<(rect|path|circle|text)((?: [\w-]+="[^"]*")*)(?:\/>|>(.*?)<\/text>)/g)) {
    const read = (name: string) => new RegExp(` ${name}="([^"]*)"`).exec(attrs!)?.[1] ?? '', x = +read('x'), top = -read('y');
    all.push({ is: read('class').replaceAll('skc-', ''), markup: whole, ...(tag === 'rect' ? { at: [x, x + +read('width'), top - +read('height'), top].map(r2) } : {}),
      ...(tag === 'text' ? { says: words!.replace(/<[^>]*>/g, '|').replace(/^\||\|$/g, '').replaceAll('||', ' / ') } : {}) });
  }
  const those = (is: string) => all.filter(e => e.is === is);
  return { all, those, places: (is: string) => those(is).map(e => e.at), says: (is = 'label') => those(is).map(e => e.says),
    board: (id: string) => all.filter(e => e.markup.includes(`data-panel="${id}"`)), space: (path: string) => all.find(e => e.markup.includes(`data-cell="${path}"`))! };
}
const order = (all: readonly Seen[]) => all.map(e => e.is).filter((is, k, list) => is !== list[k - 1]);

test('a piece is drawn from the paper up: the grid, the spaces and what is in them, the plinth, the boards, the fronts, the sizes', () => {
  const drawing = drawingOf({ axis: 'v', at: 40, a: holds('shelves', { count: 1 }), b: { axis: 'h', at: 60, a: holds('drawers', { count: 2 }), b: holds('rail', { front: 'door', hinge: 'right', glass: 'mirror' }) } });
  const seen = picture({ drawing });
  assert.deepEqual(order(seen.all.filter(e => !e.is.startsWith('grid'))), ['cell', 'shelf', 'cell', 'plinth', 'panel', 'front', 'pull', 'front', 'pull', 'front is-mirror', 'swing', 'pull',
    'dim', 'label', 'dim', 'label', 'dim is-light', 'label', 'dim is-light', 'label']);
  assert.ok(seen.all[0]!.is.startsWith('grid'));
  assert.deepEqual(seen.places('plinth'), [[1.8, 98.2, 0, 8]], 'the plinth stands under the base, between the sides');
  assert.deepEqual(seen.board('base').map(e => e.at), [[1.8, 98.2, 8, 9.8]]);
  assert.deepEqual(seen.places('shelf'), [[1.8, 40.9, 103.1, 104.9]]);
  assert.deepEqual(seen.places('front'), [[43.2, 97.7, 10.3, 38.85], [43.2, 97.7, 39.85, 68.4]], 'a front for each drawer');
  assert.deepEqual(seen.says(), ['100', '200', '39.1', '55.5'], 'its width and height, and how wide each section is inside');
});

test('a small picture has no grid and no sizes', () => {
  const seen = picture({ drawing: drawingOf(LEFT_RIGHT), thumb: true });
  assert.deepEqual(order(seen.all), ['cell', 'plinth', 'panel']);
});

test('the sizes are in the unit the person chose', () => {
  try {
    setLengthUnit('in');
    assert.deepEqual(picture({ drawing: drawingOf(LEFT_RIGHT) }).says(), ['39.37', '78.74', '15.39', '21.85']);
    setLengthUnit('mm');
    assert.deepEqual(picture({ drawing: drawingOf(LEFT_RIGHT) }).says(), ['1000', '2000', '391', '555']);
  } finally { setLengthUnit('cm'); }
});

test('a section open to the floor has no base and no plinth, and the upright beside it stands on the floor', () => {
  const drawing = drawingOf(LEFT_RIGHT, { floorGaps: [{ from: 1.8, to: 40.9 }] }), seen = picture({ drawing });
  assert.deepEqual(seen.board('base').map(e => e.at), [[40.9, 98.2, 8, 9.8]], 'the base begins behind the upright');
  assert.deepEqual(seen.places('plinth'), [[40.9, 98.2, 0, 8]]);
  assert.deepEqual(seen.board('inner1').map(e => e.at), [[40.9, 42.7, 0, 198.2]]);
  assert.deepEqual(picture({ drawing: drawingOf(LEFT_RIGHT) }).board('inner1').map(e => e.at), [[40.9, 42.7, 9.8, 198.2]], 'with its base there, it stands on that');
});

test('a door is drawn once, over all it closes', () => {
  const shut = (more: Partial<SketchCell>): SketchNode => ({ axis: 'h', at: 60, a: { ...OPEN, front: 'door', hinge: 'left', ...more }, b: { ...OPEN, front: 'door', hinge: 'left', ...more } });
  assert.deepEqual(picture({ drawing: drawingOf(shut({})) }).places('front'), [[2.3, 97.7, 10.3, 68.4], [2.3, 97.7, 71.2, 197.7]]);
  assert.deepEqual(picture({ drawing: drawingOf(shut({ shared: 'one' })) }).places('front'), [[2.3, 97.7, 10.3, 197.7]], 'one door over two spaces');
  const pair = drawingOf({ ...OPEN, front: 'pair' });
  assert.deepEqual(picture({ drawing: pair }).places('front'), [[2.3, 49.5, 10.3, 197.7], [50.5, 97.7, 10.3, 197.7]]);
  // A short shelf leaves the space three rooms: the pair closes them all.
  const short = { ...pair, panels: [...pair.panels, { id: 'short', axis: 'h' as const, at: 100, from: 1.8, to: 50 }] };
  assert.equal(recognize(short).cells.filter(c => c.cell.front === 'pair').length, 3);
  assert.deepEqual(picture({ drawing: short }).places('front'), [[2.3, 49.5, 10.3, 197.7], [50.5, 97.7, 10.3, 197.7]]);
});

test('what is behind a door shows with See inside, and then the doors do not', () => {
  const drawing = drawingOf({ axis: 'v', at: 40, a: holds('drawers', { count: 2, front: 'door' }), b: holds('shelves', { count: 1 }) });
  const shut = picture({ drawing }), inside = picture({ drawing, hideFronts: true });
  assert.deepEqual([shut.those('front').length, shut.those('box is-behind').length, shut.those('shelf').length], [1, 0, 1]);
  assert.deepEqual([inside.those('front').length, inside.places('box is-behind'), inside.those('shelf').length], [0, [[2.8, 39.9, 10.4, 103.4], [2.8, 39.9, 104.6, 197.6]], 1]);
});

test('a fitting shows where it stands: a rail as its rod, a drawer with its front, anything else as an outline with its name where that fits', () => {
  const items = [{ k: 'drawer', h: 20, y: 0 }, { k: 'shoe', h: 40, y: 20 }, { k: 'shelf', h: 30, y: 60 }, { k: 'short', h: 90, y: 90, x: 10, w: 40 }] as unknown as NonNullable<SketchCell['items']>;
  const seen = picture({ drawing: drawingOf(holds('fittings', { items })), hideFronts: false });
  assert.deepEqual([seen.places('front'), seen.places('box'), seen.places('shelf')], [[[2.3, 97.7, 10.3, 29.3]], [[2.4, 97.6, 30.4, 69.2]], [[1.8, 98.2, 69.8, 71.6]]]);
  assert.match(seen.those('rail')[0]!.markup, /d="M13\.3 -184\.8H50\.3"/, 'the rod hangs under the top of its place, as wide as the fitting');
  assert.deepEqual(seen.says('label is-fitting'), ['Shoe rack']);
  const narrow = (w: number) => picture({ drawing: drawingOf(holds('fittings', { items: [{ k: 'shoe', h: 40, y: 0, x: 0, w }] as never })) }).says('label is-fitting');
  assert.deepEqual([narrow(40), narrow(22), narrow(8)], [['Shoe rack'], ['Shoe / rack'], []], 'on one line, on two, left out');
});

test('a board kept in a space as the editor has it is drawn as a board', () => {
  const boards = [{ orientation: 'horizontal', y: 50, x0: 10, x1: 60 }, { orientation: 'vertical', x: 70, y0: 0, y1: 80, want: 90 }] as unknown as NonNullable<SketchCell['boards']>;
  const seen = picture({ drawing: drawingOf(holds('fittings', { items: [{ k: 'shoe', h: 10, y: 0 }] as never, boards })) });
  assert.deepEqual(seen.places('panel is-kept'), [[11.8, 61.8, 58.9, 60.7], [70.9, 72.7, 9.8, 99.8]]);
});

test('the boards a piece is closed with when it is built show in an open space, and behind a door with See inside only', () => {
  const drawing = drawingOf({ axis: 'v', at: 40, a: OPEN, b: { ...OPEN, front: 'door' } }), built = [{ x0: 1.8, x1: 40.9, y0: 60, y1: 61.8 }, { x0: 42.7, x1: 98.2, y0: 60, y1: 61.8 }, { x0: 200, x1: 210, y0: 0, y1: 2 }];
  assert.deepEqual(picture({ drawing, built }).places('shelf'), [[1.8, 40.9, 60, 61.8]]);
  assert.deepEqual(picture({ drawing, built, hideFronts: true }).places('shelf is-behind'), [[42.7, 98.2, 60, 61.8]]);
});

test('what is picked is lit: a board with a handle at each end where it can be drawn longer, a space, a fitting with its edges', () => {
  const drawing = drawingOf({ axis: 'h', at: 60, a: OPEN, b: OPEN });
  const handles = (panel: string) => picture({ drawing, picked: { panel } }).those('handle').map(e => /cx="([^"]*)" cy="([^"]*)" r="([^"]*)"/.exec(e.markup)!.slice(1).map(Number));
  assert.deepEqual(handles('inner1'), [[1.8, -69.8, 3.5], [98.2, -69.8, 3.5]]);
  assert.deepEqual([handles('left'), handles('base'), handles('gone')], [[], [], []], 'the frame has no free ends');
  assert.deepEqual(picture({ drawing, picked: { panel: 'left' } }).board('left').map(e => e.is), ['panel is-picked']);
  const space = picture({ drawing, picked: { cell: 'b' } });
  assert.deepEqual([space.space('a').is, space.space('b').is], ['cell', 'cell is-picked']);
  const rect = { x0: 1.8, x1: 98.2, y0: 20, y1: 40 };
  assert.deepEqual(picture({ drawing, thing: { rect, edges: true } }).places('edge'), [[41.5, 58.5, 38.5, 41.5], [41.5, 58.5, 18.5, 21.5]]);
  assert.deepEqual(order(picture({ drawing, thing: { rect, edges: false }, thumb: true }).all).at(-1), 'picked', 'a shelf has no edges to drag');
});

test('what is wrong is marked: a space with a problem, the rooms of one, a board that ends in the air; a board clear of the piece is only faint', () => {
  const across = (id: string, at: number, from: number, to: number) => ({ id, axis: 'h' as const, at, from, to }), d = drawingOf(LEFT_RIGHT);
  const drawing: SketchDrawing = { ...d, panels: [...d.panels, across('air', 100, 50, 80), across('far', 100, 200, 260), across('short', 150, 1.8, 25)] };
  const seen = picture({ drawing, badCells: new Set(['a']), picked: { panel: 'air' } });
  assert.deepEqual([seen.board('air')[0]!.is, seen.board('far')[0]!.is], ['panel is-bad is-picked', 'panel is-outside']);
  assert.deepEqual([seen.space('a#0').is, seen.space('b').is], ['cell is-bad', 'cell'], 'the short shelf parts the space on the left in rooms');
  assert.deepEqual([picture({ drawing, badCells: new Set(['b']) }).space('b').is, picture({ drawing, badCells: new Set(['a#1']) }).space('a#1').is], ['cell is-bad', 'cell is-bad']);
});

test('a board being drawn shows its length and how far it is from its neighbours; one that cannot be, only its length', () => {
  const drawing = drawingOf({ axis: 'h', at: 60, a: OPEN, b: OPEN }), panel = { id: 'new', axis: 'h' as const, at: 120, from: 1.8, to: 98.2 };
  const drawn = picture({ drawing, preview: { panel, faint: true } }), over = drawn.all.slice(drawn.all.findIndex(e => e.is.startsWith('panel is-drawing')));
  assert.deepEqual([over[0]!.is, over[0]!.at], ['panel is-drawing is-faint', [1.8, 98.2, 119.1, 120.9]]);
  assert.deepEqual(over.flatMap(e => e.says ?? []), ['96.4', '77.3', '48.4'], 'its length, the clear height over it and under it');
  const bad = picture({ drawing, preview: { panel, bad: true } });
  assert.deepEqual([bad.those('panel is-drawing is-bad').length, bad.those('dim is-live').length], [1, 0]);
  const upright = picture({ drawing: { ...drawing, panels: drawing.panels.slice(0, 2) }, preview: { panel: { id: 'new', axis: 'v', at: 50, from: 0, to: 198.2 } } });
  assert.deepEqual(upright.says().slice(-3), ['198.2', '47.3', '47.3']);
  const alone = picture({ drawing: { ...drawing, panels: [] }, preview: { panel } });
  assert.deepEqual([alone.those('dim is-live').length, alone.says()], [0, ['96.4']], 'nothing beside it');
});

test('a guide is a dashed line, an area says its size', () => {
  const seen = picture({ drawing: drawingOf(OPEN), preview: { guides: [{ axis: 'v', v: 40, from: 10, to: 60, label: 'line' }, { axis: 'h', v: 30, from: 0, to: 90, label: 'end' }], area: { x0: 10, x1: 60, y0: 20, y1: 50 } } });
  assert.deepEqual(seen.those('guide').map(e => / d="([^"]*)"/.exec(e.markup)![1]), ['M40 -10V-60', 'M0 -30H90']);
  assert.deepEqual([seen.places('area'), seen.says().at(-1)], [[[10, 60, 20, 50]], '50 × 30']);
});

test('a fitting held shows where it would stand, with its height and what is free under and over it, and the one picked is not lit meanwhile', () => {
  const drawing = drawingOf(OPEN), rect = { x0: 1.8, x1: 98.2, y0: 60, y1: 82 }, item = { k: 'drawer', h: 22, y: 50.2 } as never, thing = { rect, edges: true };
  const held = picture({ drawing, thing, preview: { ghost: { item, rect, gaps: { below: 50.2, above: 116.2 } } } });
  assert.deepEqual([held.places('held'), held.places('front'), held.says().slice(-3), held.those('picked').length], [[[1.8, 98.2, 60, 82]], [[2.3, 97.7, 60.5, 81.5]], ['22', '50.2', '116.2'], 0]);
  const standing = picture({ drawing, preview: { ghost: { item, rect, gaps: { below: 0, above: .5 } } } });
  assert.deepEqual(standing.says().slice(-1), ['22'], 'no size where nothing is free');
  const bad = picture({ drawing, preview: { ghost: { item, rect, bad: true, gaps: { below: 50.2, above: 116.2 } } } });
  assert.deepEqual([bad.those('held is-bad').length, bad.those('front is-bad').length, bad.those('dim is-live').length], [1, 1, 0]);
});
