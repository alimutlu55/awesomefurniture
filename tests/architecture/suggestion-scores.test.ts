import { PLATFORM_STUDIO } from '../helpers/platform-catalog';
import type { EditorDesign } from '../../src/design/domain/wardrobe/editor-design';
import test from 'node:test';
import assert from 'node:assert/strict';
import { createEditorState } from '../../src/furniture/application/projects/editor-state';
import { createWardrobeGeometry } from '../../src/furniture/domain/geometry/wardrobe-geometry.js';
import { createAddSuggestions } from '../../src/editor/presentation/add-suggestions.js';
import { fittingScore, type SuggestedSpace, whyItDoesNotFit } from '../../src/furniture/presentation/suggestion-scores';
import { worked } from '../helpers/worked';

/**
 * What Add item offers for a space of a wardrobe or storage piece, as a person reads it: every card in the order the menu
 * keeps them, its score (the higher is suggested first), the reason on it, and what it needs where it does not fit.
 */

interface Asked { readonly cuts?: readonly number[]; readonly at?: number; readonly preset?: string; readonly offers?: (kind: string) => boolean; readonly profile?: object; readonly size?: Partial<EditorDesign> }
/** The cards for one space of a one-bay piece, 100 cm wide and 230 cm high unless it is a preset: `cuts` are the shelf
 * boards across it, `at` which space, counted from the floor. */
function offered({ cuts = [], at = 0, preset, offers = () => true, profile = {}, size = {} }: Asked) {
  const state: EditorDesign = { ...createEditorState(PLATFORM_STUDIO, preset, true), ...(preset ? {} : { w: 100, h: 230, n: 1 }), ...size };
  state.profile = { ...createEditorState(PLATFORM_STUDIO).profile, ...profile };
  const geometry = createWardrobeGeometry(PLATFORM_STUDIO, () => state), width = geometry.widths()[0]!;
  state.dividers = cuts.map(y => ({ i: 0, orientation: 'horizontal', x0: 0, x1: width, y }));
  const space = geometry.sectionSpaces(0).sort((a, b) => a.y0 - b.y0)[at]!;
  const chosen = { i: 0, x: (space.x0 + space.x1) / 2, y: (space.y0 + space.y1) / 2 };
  const { list, intent } = createAddSuggestions(PLATFORM_STUDIO, worked(() => state, { space: chosen }), geometry, offers).addSuggestions();
  return { intent, cards: list.map(card => `${card.k} ${card.fit ? card.s : 'does not fit'}: ${[card.why, card.hint].filter(Boolean).join(' / ')}`) };
}

/** A space in the middle of a wardrobe, where every fitting tried below is in reach. */
const MIDDLE: SuggestedSpace = { width: 100, height: 100, bottom: 50, onFloor: false, reach: 185, drawerReach: 200, high: false, above: 0 };
/** A kind's score in `MIDDLE` changed as asked, for a person who has said nothing of what they store; `least` is its least height. */
function score(kind: Parameters<typeof fittingScore>[0], changed: Partial<SuggestedSpace>, least = 0) {
  const profile = { ...createEditorState(PLATFORM_STUDIO).profile, engaged: false };
  const { s, warn } = fittingScore(kind, { ...MIDDLE, ...changed }, least, 0, profile);
  assert.equal(warn, false, `${kind} is in reach`);
  return s;
}
/** The scores of a kind in the spaces on the two sides of one of its limits. */
const sides = (kind: Parameters<typeof fittingScore>[0], at: Partial<SuggestedSpace>, past: Partial<SuggestedSpace>) => [score(kind, at), score(kind, past)];

test('seasonal boxes: above reach, by how much of the space is, and how near the line it starts', () => {
  assert.equal(score('seasonal', { high: true }), 100);
  assert.deepEqual(sides('seasonal', { above: 34, bottom: 125 }, { above: 34, bottom: 124.9 }), [70, 50]);
  assert.deepEqual(sides('seasonal', { above: 34, bottom: 100 }, { above: 33.9, bottom: 100 }), [50, -10]);
  assert.deepEqual(sides('seasonal', { above: 33.9, bottom: 145 }, { above: 33.9, bottom: 144.9 }), [25, -10]);
});

test('a shelf: more above reach, partly above it, and in a tall space', () => {
  assert.deepEqual(sides('shelf', { high: true }, { high: false }), [65, 40]);
  assert.deepEqual(sides('shelf', { above: 34 }, { above: 33.9 }), [50, 40]);
  assert.deepEqual(sides('shelf', { height: 150 }, { height: 149.9 }), [50, 40]);
});

test('hanging: short by the height and where it starts, long by the floor and the height, a pull-down by the reach', () => {
  assert.deepEqual(sides('short', { height: 100 }, { height: 99.9 }), [80, 60]);
  assert.deepEqual(sides('short', { bottom: 30 }, { bottom: 29.9 }), [80, 75]);
  assert.deepEqual(sides('short', { bottom: 130 }, { bottom: 130.1 }), [80, 75]);
  assert.equal(score('long', { onFloor: true }), 65);
  assert.deepEqual(sides('long', { bottom: 50 }, { bottom: 50.1 }), [50, 10]);
  assert.deepEqual(sides('long', { height: 170, bottom: 100 }, { height: 169.9, bottom: 100 }), [15, 10]);
  assert.deepEqual([score('lift', { bottom: 150 }, 41.1), score('lift', { bottom: 150 }, 41)], [50, 10]);
  assert.deepEqual(sides('pants', { bottom: 60 }, { bottom: 60.1 }), [65, 35]);
});

test('shoes and baskets: at the floor, and how low off it', () => {
  assert.equal(score('shoe', { onFloor: true }), 75);
  assert.deepEqual(sides('shoe', { bottom: 29.9 }, { bottom: 30 }), [55, 20]);
  assert.deepEqual(sides('shoe', { bottom: 59.9 }, { bottom: 60 }), [20, -30]);
  assert.deepEqual(sides('shoe', { onFloor: true, height: 130 }, { onFloor: true, height: 129.9 }), [50, 75]);
  assert.deepEqual(sides('shoe', { onFloor: true, height: 60 }, { onFloor: true, height: 60.1 }), [85, 75]);
  assert.equal(score('basket', { onFloor: true }), 55);
  assert.deepEqual(sides('basket', { bottom: 59.9 }, { bottom: 60 }), [45, 35]);
});

test('drawers and folded clothes: the heights they are easy to reach at, and the height of the space', () => {
  assert.deepEqual(sides('drawer', { bottom: 20 }, { bottom: 19.9 }), [70, 50]);
  assert.deepEqual(sides('drawer', { bottom: 90 }, { bottom: 90.1 }), [70, 50]);
  assert.deepEqual(sides('drawer', { bottom: 100 }, { bottom: 100.1 }), [50, 30]);
  assert.deepEqual(sides('drawer', { height: 45 }, { height: 45.1 }), [85, 70]);
  assert.deepEqual(sides('drawer', { height: 130 }, { height: 129.9 }), [65, 70]);
  assert.deepEqual(sides('sdrawer', { bottom: 60 }, { bottom: 59.9 }), [55, 30]);
  assert.deepEqual(sides('sdrawer', { bottom: 110 }, { bottom: 110.1 }), [55, 30]);
  assert.deepEqual(sides('folded', { bottom: 60 }, { bottom: 59.9 }), [66, 48]);
  assert.deepEqual(sides('folded', { bottom: 150 }, { bottom: 150.1 }), [66, 48]);
  assert.deepEqual(sides('folded', { height: 45, bottom: 100 }, { height: 45.1, bottom: 100 }), [76, 66]);
  assert.deepEqual(sides('folded', { height: 140, bottom: 100 }, { height: 139.9, bottom: 100 }), [51, 66]);
});

test('a low space at the floor: shoes first, no room for a rail', () => {
  assert.deepEqual(offered({ cuts: [60, 190], at: 0 }), { intent: '<b>Low space at floor level.</b> Good for shoes, drawers and folded clothes.', cards: [
    'short does not fit: Needs 90 cm height',
    'long does not fit: Needs 100 cm height',
    'drawer 50: Drawers keep folded clothes easy to reach',
    'shelf 40: Flexible shelf',
    'shoe 85: Shoes sit best at floor level',
    'shoepull 0: ',
    'seasonal -10: Occasional items belong above your reach',
    'folded 48: Folded clothes work best at chest height',
    'pants does not fit: Needs 65 cm height',
    'sdrawer 30: Small items sit best at hand height',
    'basket 55: Low pull-out for laundry or bulky items',
    'lift does not fit: Needs 100 cm height',
    'divider 30: Splits this space side by side',
    'handbags 42: Bags stand upright on a shelf',
    'books 30: Books stand in a row on a shelf',
  ] });
});

test('a roomy space within reach: hanging and drawers', () => {
  assert.deepEqual(offered({ cuts: [60, 190], at: 1 }), { intent: '<b>Roomy space within reach.</b> Good for hanging and everyday storage.', cards: [
    'short 80: Daily hanging',
    'long 10: Long garments need floor-length hanging',
    'drawer 70: Drawers keep folded clothes easy to reach',
    'shelf 40: Flexible shelf',
    'shoe -30: Shoes sit best at floor level',
    'shoepull 0: ',
    'seasonal -10: Occasional items belong above your reach',
    'folded 66: Folded clothes work best at chest height',
    'pants 35: Trousers hang best low to mid',
    'sdrawer 55: Small items sit best at hand height',
    'basket 35: Low pull-out for laundry or bulky items',
    'lift 10: Brings a high rail down to reach',
    'divider 38: Splits this space side by side',
    'handbags 48: Bags stand upright on a shelf',
    'books 36: Books stand in a row on a shelf',
  ] });
});

test('a space above reach: boxes first, and what must be reached is out of reach', () => {
  assert.deepEqual(offered({ cuts: [60, 190], at: 2 }), { intent: '<b>High space</b>, above your 185 cm reach. Best for seasonal boxes and occasional storage.', cards: [
    'short does not fit: Needs 90 cm height',
    'long does not fit: Needs 100 cm height',
    'drawer 0: Out of easy reach here / Out of reach',
    'shelf 65: Flexible shelf',
    'shoe -65: Out of easy reach here / Out of reach',
    'shoepull -45: Out of easy reach here / Out of reach',
    'seasonal 100: Occasional items belong above your reach',
    'folded 13: Out of easy reach here / Out of reach',
    'pants does not fit: Needs 65 cm height',
    'sdrawer -15: Out of easy reach here / Out of reach',
    'basket -10: Out of easy reach here / Out of reach',
    'lift does not fit: Needs 100 cm height',
    'divider 15: Splits this space side by side',
    'handbags 27: Bags stand upright on a shelf',
    'books does not fit: Books stand in a row on a shelf / Needs 28 cm height',
  ] });
});

test('a full-height space: hanging, long garments and pull-outs', () => {
  assert.deepEqual(offered({}), { intent: '<b>Full-height space.</b> Good for hanging, long garments and pull-outs.', cards: [
    'short 75: Daily hanging',
    'long 70: Long garments need floor-length hanging',
    'drawer 45: Drawers keep folded clothes easy to reach',
    'shelf 60: Flexible shelf',
    'shoe 50: Shoes sit best at floor level',
    'shoepull 0: ',
    'seasonal 50: Occasional items belong above your reach',
    'folded 33: Folded clothes work best at chest height',
    'pants 65: Trousers hang best low to mid',
    'sdrawer 30: Small items sit best at hand height',
    'basket 55: Low pull-out for laundry or bulky items',
    'lift 10: Brings a high rail down to reach',
    'divider 38: Splits this space side by side',
    'handbags 48: Bags stand upright on a shelf',
    'books 36: Books stand in a row on a shelf',
  ] });
});

test('a space that starts within reach and ends above it, for a person who takes pull-down rails', () => {
  assert.deepEqual(offered({ cuts: [90], at: 1, profile: { allowLift: true } }), { intent: '<b>Reaches above your 185 cm line.</b> Keep daily items below it and boxes on top.', cards: [
    'short 80: Daily hanging',
    'long -35: Out of easy reach here / Out of reach',
    'drawer 30: Drawers keep folded clothes easy to reach',
    'shelf 50: Flexible shelf',
    'shoe -30: Shoes sit best at floor level',
    'shoepull 0: ',
    'seasonal 50: Occasional items belong above your reach',
    'folded 66: Folded clothes work best at chest height',
    'pants 35: Trousers hang best low to mid',
    'sdrawer 55: Small items sit best at hand height',
    'basket 35: Low pull-out for laundry or bulky items',
    'lift 50: Brings a high rail down to reach',
    'divider 38: Splits this space side by side',
    'handbags 48: Bags stand upright on a shelf',
    'books 36: Books stand in a row on a shelf',
  ] });
});

test('a drawer is out of reach lower than a shelf is: one looks down into it, and lower still in an accessible wardrobe', () => {
  const boxes = (profile: object) => offered({ cuts: [95], at: 1, profile }).cards.filter(card => /^(drawer|sdrawer|folded) /.test(card));
  assert.deepEqual(boxes({}), ['drawer 30: Drawers keep folded clothes easy to reach', 'folded 66: Folded clothes work best at chest height', 'sdrawer 55: Small items sit best at hand height']);
  assert.deepEqual(boxes({ accessible: true }), ['drawer -15: Out of easy reach here / Out of reach', 'folded 66: Folded clothes work best at chest height', 'sdrawer 10: Out of easy reach here / Out of reach']);
});

test('the other spaces in words: at chest height, and low off the floor', () => {
  assert.equal(offered({ cuts: [100, 140], at: 1 }).intent, '<b>Upper shelf zone.</b> Good for folded clothes and light storage.');
  assert.equal(offered({ cuts: [30, 75], at: 1 }).intent, '<b>Compact space.</b> Good for drawers, shelves and folded clothes.');
});

test('once a person said what they store, what they have goes up and what they have not goes down', () => {
  const needs = { short: 24, long: 0, pants: 1, folded: 0, shoes: 0, small: 5, handbags: 0, books: 0 };
  const scores = (profile: object) => Object.fromEntries(offered({ profile: { needs, ...profile } }).cards.map(card => [card.split(' ')[0], Number(card.split(/[ :]/)[1])]));
  const before = scores({}), after = scores({ engaged: true }), noBoxes = scores({ engaged: true, upper: 'none' });
  const moved = (a: Record<string, number>, b: Record<string, number>) => Object.fromEntries(Object.keys(a).filter(k => a[k] !== b[k] && a[k]! === a[k]!).map(k => [k, b[k]! - a[k]!]));
  assert.deepEqual(moved(before, after), { short: 8, long: -8, drawer: -8, shoe: -8, folded: -8, pants: 8, sdrawer: 8 });
  assert.deepEqual(moved(after, noBoxes), { seasonal: -30 });
});

test('a card that does not fit says the first thing it needs: its width, then its depth, then its height', () => {
  const needs = (asked: Asked) => offered(asked).cards.filter(card => card.includes('does not fit')).map(card => card.replace(' does not fit', ''));
  // A wardrobe this shallow hangs its rail facing front, which needs a wider space.
  assert.deepEqual(needs({ size: { w: 28, d: 30 } }), ['short: Needs 55 cm width', 'long: Needs 55 cm width', 'drawer: Needs 25 cm width', 'shelf: Needs 25 cm width',
    'shoe: Needs 25 cm width', 'shoepull: Needs 30 cm width', 'seasonal: Needs 25 cm width', 'folded: Needs 25 cm width', 'pants: Needs 45 cm width', 'sdrawer: Needs 25 cm width',
    'basket: Needs 30 cm width', 'lift: Needs 55 cm width', 'divider: Splits this space side by side / Space too narrow', 'handbags: Bags stand upright on a shelf / Needs 35 cm width']);
  assert.deepEqual(needs({ size: { d: 30 }, cuts: [60] }), ['short: Needs 35 cm depth', 'long: Needs 35 cm depth', 'drawer: Needs 35 cm depth', 'shoe: Needs 35 cm depth',
    'shoepull: Needs 35 cm depth', 'seasonal: Needs 35 cm depth', 'folded: Needs 35 cm depth', 'pants: Needs 50 cm depth', 'sdrawer: Needs 35 cm depth',
    'basket: Needs 35 cm depth', 'lift: Needs 55 cm depth']);
});

test('a rail too tall for the chosen space still fits where a narrow fitting leaves a gap at the side of the bay', () => {
  const rail = (drawer: object) => offered({ size: { w: 200, secs: [[{ k: 'drawer', h: 20, purpose: 'folded', ...drawer }], [], [], [], [], []] }, cuts: [60] }).cards.find(card => card.startsWith('short'));
  assert.equal(rail({}), 'short does not fit: Needs 90 cm height');
  assert.equal(rail({ w: 60, ax: 'l' }), 'short 55: Daily hanging');
});

test('a storage piece says its name and offers its own fittings, and what it holds that stands on a shelf', () => {
  assert.deepEqual(offered({ preset: 'bookcase' }), { intent: '<b>Bookcase</b>', cards: ['shelf 50: Flexible shelf', 'drawer 45: Drawers keep folded clothes easy to reach',
    'divider 38: Splits this space side by side', 'books 36: Books stand in a row on a shelf'] });
  assert.deepEqual(offered({ preset: 'chest' }), { intent: '<b>Chest of drawers</b>', cards: ['drawer 50: Drawers keep folded clothes easy to reach', 'sdrawer 30: Small items sit best at hand height',
    'folded 48: Folded clothes work best at chest height', 'shelf 40: Flexible shelf', 'divider 30: Splits this space side by side'] });
});

test('a business that offers no shelves offers nothing that stands on one, and keeps the Divider', () => {
  const kinds = offered({ offers: kind => kind !== 'shelf' && kind !== 'long' }).cards.map(card => card.split(' ')[0]);
  assert.deepEqual(kinds, ['short', 'drawer', 'shoe', 'shoepull', 'seasonal', 'folded', 'pants', 'sdrawer', 'basket', 'lift', 'divider']);
});

test('what is made in set widths says the widest it goes, and what is only too high for the space its least height', () => {
  assert.equal(whyItDoesNotFit({ what: 'wide', need: 57 }, 58), 'Up to 57 cm wide');
  assert.equal(whyItDoesNotFit({ what: 'limits', need: 130 }, 130), 'Needs 130 cm height, above this piece\'s highest');
  assert.equal(whyItDoesNotFit(null, 25.5), 'Needs 25.5 cm height', 'wide and deep enough, so it is the height');
});
