import { PLATFORM_STUDIO } from '../helpers/platform-catalog';
import test from 'node:test';
import assert from 'node:assert/strict';
import { createEditorState } from '../../src/furniture/application/projects/editor-state';
import { piecefronts, type PiecefrontsResult } from '../../src/furniture/domain/drawings/fronts';
import type { FaceWidth } from '../../src/furniture/domain/kitchen/corner-widths';
import { createKitchenDesign } from '../../src/furniture/domain/kitchen/kitchen-design';
import type { EditorDesign } from '../../src/design/domain/wardrobe/editor-design';

/**
 * The fronts of a piece and what is behind them come in one order, bay by bay from the left: what each fitting shows, from
 * the first fitting to the last, then the bay's boards; the doors after every bay, the corner strips last. The drawings
 * number them as they come and the cutting list lists them so.
 */
const frozen = <T>(value: T): T => { if (value && typeof value === 'object') { Object.freeze(value); Object.values(value).forEach(frozen); } return value; };
const mm = (n: number) => Number.isFinite(n) ? Math.round(n * 10) : 'top';
const place = (b: { x0: number; x1: number; y0: number; y1: number }) => `${mm(b.x0)}-${mm(b.x1)} x ${mm(b.y0)}-${mm(b.y1)}`;
/** The piece's fronts, read off a design nothing may change. */
const read = (design: Partial<EditorDesign>, faceWidths?: FaceWidth[]): PiecefrontsResult =>
  piecefronts(PLATFORM_STUDIO, frozen(structuredClone({ ...createEditorState(PLATFORM_STUDIO), ...design })), frozen(faceWidths));
const fronts = (r: PiecefrontsResult) => r.fronts.map(f => `${f.leaf ?? '-'} ${f.name}, ${f.opens}${f.hinge ? ' ' + f.hinge : ''}, ${place(f)}`);
const inside = (r: PiecefrontsResult) => r.inside.map(b => `${b.kind} ${place(b)}`);

const wardrobe = (doors: EditorDesign['doors']): Partial<EditorDesign> => ({ w: 160, h: 220, n: 2, wt: [100, 100, 100, 100, 100, 100], doors,
  secs: [[{ k: 'drawer', h: 20 }, { k: 'long', h: 160 }], [{ k: 'shelf', h: 30 }], [], [], [], []], dividers: [{ i: 1, orientation: 'horizontal', x0: 0, x1: 40, y: 100 }] } as Partial<EditorDesign>);
const unit = (kind: 'base' | 'tall', secs: object[][], more: object = {}) => ({ ...createKitchenDesign(PLATFORM_STUDIO, kind), secs: [...secs, [], [], [], [], [], []].slice(0, 6), ...more }) as Partial<EditorDesign>;

const tall = (more: object = {}) => unit('tall', [[{ k: 'cargo', h: 60 }, { k: 'drawer', h: 20 }, { k: 'oven', h: 60 }], [{ k: 'fridge', h: 180 }, { k: 'flap', h: 23 }]],
  { w: 124, n: 2, dividers: [{ i: 0, orientation: 'horizontal', x0: 0, x1: 58, y: 170 }], ...more });
const corner = unit('base', [[{ k: 'corner', h: 74.4 }]], { w: 100, n: 1 });
/** A unit's face where a return stands before its left 45 cm, with a 4 cm strip beside it. */
const LEFT_RETURN: FaceWidth[] = [{ from: 0, to: 45, covered: true }, { from: 45, to: 49, covered: false, strip: true }, { from: 49, to: 100, covered: false }];
const RIGHT_RETURN: FaceWidth[] = [{ from: 0, to: 51, covered: false }, { from: 51, to: 55, covered: false, strip: true }, { from: 55, to: 100, covered: true }];

test('a wardrobe: its fittings, each rail after its fitting, and its boards bay by bay, a partition last in its bay; then its doors', () => {
  const behind = ['box 18-791 x 98-298', 'box 18-791 x 298-1898', 'rail 18-791 x 1838-1838', 'box 791-809 x 98-top', 'box 809-1582 x 98-398', 'box 809-1209 x 1089-1107'];
  const closed = read(wardrobe('hinged')), open = read(wardrobe('none'));
  assert.deepEqual(inside(closed), behind);
  assert.deepEqual(fronts(closed), ['0.0.0 Door, side left, 1-399 x 82-top', '0.0.1 Door, side right, 401-799 x 82-top', '1.0.0 Door, side left, 801-1199 x 82-top', '1.0.1 Door, side right, 1201-1599 x 82-top']);
  assert.deepEqual([inside(open), fronts(open), closed.covered, open.covered], [behind, [], true, false]);
});

test('a wardrobe behind sliding doors: its leaves from the left, no opening with a door of its own', () => {
  assert.deepEqual(fronts(read({ ...wardrobe('hinged'), w: 200, fronts: { sliding: {} } })), ['- Sliding door, slide, 21-1015 x 104-2178', '- Sliding door, slide, 985-1979 x 104-2178']);
});

test('a kitchen unit: each fitting\'s front from the first bay\'s first, a split fridge\'s doors from the lowest; its frame, then its shelf, inside', () => {
  const upTo = (split: number) => ['- Cargo front, pull, 0-620 x 80-698', '- Drawer front, pull, 0-620 x 698-898', '- Oven front, down, 0-620 x 898-1498',
    `1.1.0 Fridge door, side left, 620-930 x 80-${split}`, `1.1.1 Fridge door, side right, 930-1240 x 80-${split}`,
    `1.2.0 Fridge door, side left, 620-930 x ${split}-1898`, `1.2.1 Fridge door, side right, 930-1240 x ${split}-1898`, '1.3 Flap front, up, 620-1240 x 1898-2128'];
  const usual = read(tall()), split = read(tall({ fridgeSplit: 60 })), past = read(tall({ fridgeSplit: 190 }));
  assert.deepEqual([fronts(usual), fronts(split), fronts(past)], [upTo(662), upTo(680), upTo(662)]);
  assert.deepEqual(inside(usual), ['box 38-591 x 98-698', 'shelf 18-598 x 1798-1798']);
  assert.equal(usual.cargoPullouts.length, 1);
  assert.deepEqual([usual, split, past].map(r => r.invalidFridgeSplit), [undefined, undefined, true], 'a split past the fridge\'s own front is said, and the usual one drawn');
  assert.equal('invalidFridgeSplit' in split, false);
});

test('a blind corner: its blind panel before its door, its post before its trays, each tray\'s rail before its base', () => {
  const r = read(corner);
  assert.deepEqual(fronts(r), ['0.0.1 Corner blind panel, fixed, 500-1000 x 80-860', '0.0.0 Corner pull-out door, side right, 0-500 x 80-860']);
  assert.deepEqual(inside(r), ['box 679-701 x 118-822', 'box 168-832 x 299-344', 'shelf 172-828 x 313-313', 'box 168-832 x 582-627', 'shelf 172-828 x 596-596']);
  assert.deepEqual(r.cornerPullouts.map(c => [c.doorSide, place(c.blind), place(c.door), c.door.hinge]), [['left', '500-1000 x 80-860', '0-500 x 80-860', 'right']]);
});

test('a blind corner that stands in a corner: its door is on the open side, hinged by the return, and the strip comes last', () => {
  const left = read(corner, LEFT_RETURN), right = read(corner, RIGHT_RETURN);
  assert.deepEqual(fronts(left), ['0.0.0 Corner return panel, fixed left, 0-450 x 80-860', '0.0.1 Corner pull-out door, side left, 490-1000 x 80-860', '- Corner installation strip, fixed, 450-490 x 80-860']);
  assert.deepEqual(fronts(right), ['0.0.0 Corner pull-out door, side right, 0-510 x 80-860', '0.0.1 Corner return panel, fixed right, 550-1000 x 80-860', '- Corner installation strip, fixed, 510-550 x 80-860']);
  assert.deepEqual([left, right].map(r => r.cornerPullouts.map(c => [c.doorSide, place(c.blind), place(c.door), c.door.hinge])),
    [[['right', '0-450 x 80-860', '490-1000 x 80-860', 'left']], [['left', '550-1000 x 80-860', '0-510 x 80-860', 'right']]]);
  assert.equal(inside(left)[0], 'box 274-296 x 118-822', 'its post stands behind the return');
  // A hinge side the unit sets is kept, wherever the return is.
  assert.deepEqual(fronts(read({ ...corner, doorHang: 'left' }, RIGHT_RETURN))[0], '0.0.0 Corner pull-out door, side left, 0-510 x 80-860');
});

test('a fridge that stands in a corner: the part the return covers is a fixed panel without a place in the fronts, its door the rest', () => {
  const r = read(unit('base', [[{ k: 'fridge', h: 74.4 }]], { w: 100, n: 1, doorHang: 'right' }), LEFT_RETURN);
  assert.deepEqual(fronts(r), ['- Corner return panel, fixed, 0-450 x 80-860', '0.0 Fridge door, side right, 490-1000 x 80-860', '- Corner installation strip, fixed, 450-490 x 80-860']);
  assert.deepEqual(r.fronts.map(f => f.covered), [true, undefined, undefined]);
});

test('waste bins: their front, how far it comes out, and each bin behind it', () => {
  const r = read(unit('base', [[{ k: 'bins', h: 74.4 }]]));
  assert.deepEqual(fronts(r), ['- Bins front, pull, 0-600 x 80-860']);
  assert.deepEqual(inside(r), ['bin 46-428 x 124-561', 'bin 46-428 x 124-561', 'bin 434-554 x 124-412', 'bin 434-554 x 124-300']);
  assert.ok(r.fronts[0]!.pullsOut! > 0 && r.fronts[0]!.drawerBox === false);
});
