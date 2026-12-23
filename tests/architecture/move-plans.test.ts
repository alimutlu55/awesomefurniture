import { PLATFORM_STUDIO } from '../helpers/platform-catalog';
import test from 'node:test';
import assert from 'node:assert/strict';
import { createWardrobeGeometry } from '../../src/furniture/domain/geometry/wardrobe-geometry.js';
import { createInitialDesign } from '../../src/furniture/domain/wardrobe/default-design';
import type { EditorDesign, EditorItem } from '../../src/design/domain/wardrobe/editor-design';

/**
 * A planned move answers with the first thing wrong with it, always the same one, and changes nothing of the design it was
 * planned on: only the plan holds the bays as they would be. Each refused move here has two things wrong at once.
 */
const frozen = <T>(value: T): T => { if (value && typeof value === 'object') { Object.freeze(value); Object.values(value).forEach(frozen); } return value; };
type Design = Partial<EditorDesign>;
type Plan = { valid: boolean; unchanged?: boolean; reason: string; secs?: EditorItem[][]; index?: number; moved?: EditorItem; layouts?: Record<number, { x0: number; relY0: number }[]> };
/** The rules over a design nothing may change. */
const rules = (design: Design) => {
  const now = frozen(structuredClone({ ...createInitialDesign(), doors: 'none', dividers: [], ...design, sel: 0, item: 0, divider: -1, space: null }));
  return createWardrobeGeometry(PLATFORM_STUDIO, () => now as never);
};
const free = (design: Design, from: [number, number], to: number, want: object | undefined, opts: object = { free: true }) => rules(design).planFreeMove({ i: from[0], j: from[1] }, to, want, opts) as Plan;
const stack = (design: Design, from: [number, number], to: number, slot: number, swap = false, align?: 'l' | 'c' | 'r') => rules(design).planItemMove({ i: from[0], j: from[1] }, to, slot, swap, align) as Plan;

const two = (secs: object[][], more: object = {}): Design => ({ w: 200, h: 220, d: 60, n: 2, wt: [100, 100], secs, ...more }) as Design;
const drawer = { k: 'drawer', h: 20 }, shelf = { k: 'shelf', h: 30 }, rail = { k: 'long', h: 160 };

/** Three fittings on each other in the first bay, the second empty. */
const pile = two([[{ ...drawer }, { ...shelf }, { ...drawer }], []]);
/** The second bay is 27 cm wide inside. */
const narrow = (first: object, second: object[] = [], more: object = {}) => two([[first], second], { w: 140, wt: [100, 30], ...more });
const refused = (plan: Plan, reason: string) => assert.deepEqual(plan, { valid: false, reason });

test('a drag is refused for the first thing wrong: its bay, its width, the depth, the room', () => {
  refused(free(two([[], []]), [0, 0], 7, { x: 0, y: 0 }), 'Drop inside a section. Outside the wardrobe cancels the move.');
  refused(free(narrow(rail, [], { d: 30 }), [0, 0], 1, { x: 0, y: 0 }), 'This item is wider than section 2. Resize it before moving.');
  refused(free(two([[rail], [rail]], { d: 30 }), [0, 0], 1, { x: 0, y: 0 }), 'This wardrobe is too shallow for this item.');
  refused(free(two([[drawer], [{ ...rail, h: 195 }]]), [0, 0], 1, { x: 0, y: 0 }), 'No free space in section 2 for a 97.3 × 20 cm item.');
});

/** What stands wrong already: over the top in the first bay, across a board in the second. */
const crossed = two([[drawer, { ...shelf, y: 190 }], [{ ...shelf, y: 40 }]], { dividers: [{ i: 1, orientation: 'horizontal', x0: 0, x1: 97, y: 50 }] });

test('a drag reads both bays\' boards before their height; a stacked move reads one bay whole before the next', () => {
  refused(free(crossed, [0, 0], 1, { x: 0, y: 100 }), 'This placement would overlap a divider.');
  refused(stack(crossed, [0, 0], 1, 1), 'Not enough height in section 1. The whole stack must fit under the top.');
});

test('both read a bay fitting by fitting: the top before the fittings under it', () => {
  const lower = two([[drawer, { ...shelf, y: 60 }, { ...shelf, y: 70 }, { ...shelf, y: 200 }], []]);
  const upper = two([[drawer, { ...shelf, y: 165 }, { ...shelf, y: 190 }], []]);
  refused(free(lower, [0, 0], 1, { x: 0, y: 0 }), 'This placement would overlap another item.');
  refused(stack(lower, [0, 0], 1, 0), 'This placement would overlap another item.');
  refused(free(upper, [0, 0], 1, { x: 0, y: 0 }), 'Not enough height under the top in section 1.');
  refused(stack(upper, [0, 0], 1, 0), 'Not enough height in section 1. The whole stack must fit under the top.');
});

test('a stacked move is refused for the first thing wrong: its bay, what it swaps with, its width, the other\'s, its place, its own least size', () => {
  refused(stack(pile, [0, 0], 2, 0, true), 'Choose a destination inside the wardrobe.');
  refused(stack(pile, [0, 0], 1, 0.5, true), 'Choose a destination inside the wardrobe.');
  refused(stack(pile, [0, 0], 0, 0, true), 'Choose another item to swap with.');
  refused(stack(pile, [0, 0], 1, 3, true), 'Choose another item to swap with.');
  refused(stack(narrow({ ...rail, w: 90 }, [{ ...shelf, w: 60 }]), [0, 0], 1, 0, true), 'This item is wider than section 2. Resize it before moving.');
  refused(stack(two([[shelf], [{ ...shelf, w: 60 }]], { w: 140, wt: [30, 100] }), [0, 0], 1, 0, true), 'The other item is too wide for the source section.');
  refused(stack(narrow({ ...rail, w: 90 }), [0, 0], 1, 9), 'This item is wider than section 2. Resize it before moving.');
  refused(stack(pile, [0, 0], 1, 1), 'Choose a valid stack position.');
  refused(stack(two([[drawer], [{ ...shelf, h: 5, y: 300 }]]), [0, 0], 1, 1), 'A module would lose its required width, depth, or clearance.');
});

test('a drag leaves what stood on the fitting where it was, at a height of its own, and says how the fitting was placed', () => {
  const plan = free(pile, [0, 0], 1, { x: 3, y: 1 }, {});
  assert.equal(plan.reason, 'Move · section 2 · 0 cm from left · 0 cm from floor · snapped to floor');
  assert.deepEqual(plan.secs, [[{ ...shelf, y: 20 }, { ...drawer, y: 50 }], [{ ...drawer, y: 0 }]]);
  assert.equal(plan.moved, plan.secs![1]![0], 'the plan names the very fitting its bay holds');
  assert.equal(plan.index, 0);
  assert.equal(free(pile, [0, 1], 1, { x: 12, y: 33.3 }).reason, 'Move · section 2 · 0 cm from left · 33.3 cm from floor');
  assert.equal(free(two([[{ ...drawer, w: 40, ax: 'l' }], [{ ...shelf, w: 50, ax: 'l', y: 0 }]]), [0, 0], 1, { x: 30, y: 1 }, {}).reason,
    'Move · section 2 · 50 cm from left · 0 cm from floor · aligned sideways, snapped to floor, nudged clear of a neighbour');
  const stays = free(pile, [0, 0], 0, { x: 0, y: 0 }, {});
  assert.deepEqual([stays.valid, stays.unchanged, stays.reason, stays.index, 'secs' in stays], [true, true, 'Already in this position.', 0, false]);
});

test('a dragged fitting keeps its width and the side it stands at; one as wide as its bay keeps neither', () => {
  const at = (x: number) => free(two([[{ ...drawer, w: 60, ax: 'l' }], []]), [0, 0], 1, { x, y: 0 }).moved;
  assert.deepEqual([at(0), at(10), at(37.3), at(18.7)], [{ ...drawer, w: 60, ax: 'l', y: 0 }, { ...drawer, w: 60, x: 10, y: 0 }, { ...drawer, w: 60, ax: 'r', y: 0 }, { ...drawer, w: 60, x: 18.7, y: 0 }]);
  assert.deepEqual(free(two([[drawer], []]), [0, 0], 1, { x: 9, y: 0 }).moved, { ...drawer, y: 0 });
});

test('a stacked move keeps a narrower fitting\'s width and side, and drops a place of its own; a swap gives each the other\'s side', () => {
  assert.deepEqual(stack(two([[{ ...drawer, w: 80, ax: 'r' }], []]), [0, 0], 1, 0).moved, { ...drawer, w: 80, ax: 'r' });
  assert.deepEqual(stack(two([[{ ...drawer, w: 80, x: 5 }], []]), [0, 0], 1, 0, false, 'l').moved, { ...drawer, w: 80, ax: 'l' });
  const swapped = stack(two([[{ ...drawer, w: 80, ax: 'r' }], [{ ...shelf, w: 60, ax: 'l' }]]), [0, 0], 1, 0, true);
  assert.deepEqual(swapped.secs, [[{ ...shelf, w: 60, ax: 'r' }], [{ ...drawer, w: 80, ax: 'l' }]]);
  assert.equal(swapped.reason, 'Swap · section 2 · 9.8 cm from floor');
  assert.equal(stack(pile, [0, 0], 0, 3, false, 'l').reason, 'Move · section 1 · 59.8 cm from floor');
  const stays = stack(pile, [0, 0], 0, 1);
  assert.deepEqual([stays.valid, stays.unchanged, stays.reason, stays.index], [true, true, 'Already in this position.', 0]);
});
