import { PLATFORM_STUDIO } from '../helpers/platform-catalog';
import test from 'node:test';
import assert from 'node:assert/strict';
import { everyDesign } from './built-designs';
import { wardrobe } from './rule-fixtures';
import { cabinetBoards } from '../../src/furniture/domain/boards/cabinet-boards';
import { createWardrobeGeometry } from '../../src/furniture/domain/geometry/wardrobe-geometry.js';
import { interiorOf, openingAt, type InteriorBay, type Rect } from '../../src/furniture/domain/interior/interior';
import { horizontalDividerOrdinate, wardrobePanelThickness } from '../../src/furniture/domain/wardrobe/carcass';
import type { EditorDesign } from '../../src/design/domain/wardrobe/editor-design';
import { FITTINGS, hasTrait } from '../../src/design/domain/wardrobe/fittings';
import { isKitchen } from '../../src/design/domain/furniture/furniture-traits';

/** The interior model (furniture/domain/interior/interior.ts): a piece read as boards, products and the openings between them.
 * It must see exactly what is cut, leave no room unaccounted for, and give every opening fitting its opening. */

const rules = (design: EditorDesign) => createWardrobeGeometry(PLATFORM_STUDIO, () => ({ ...design, sel: 0, item: -1, divider: -1, space: null }));
const key = (r: Rect) => [r.x0, r.x1, r.y0, r.y1].map(v => Math.round(v * 100) / 100).join(' ');
const area = (r: Rect) => Math.max(0, r.x1 - r.x0) * Math.max(0, r.y1 - r.y0);
const cross = (a: Rect, b: Rect) => area({ x0: Math.max(a.x0, b.x0), x1: Math.min(a.x1, b.x1), y0: Math.max(a.y0, b.y0), y1: Math.min(a.y1, b.y1) });

/** Each bay's left inside face from the piece's left, to compare with the boards as cut. */
function bayLefts(design: EditorDesign, bays: readonly InteriorBay[]): number[] {
  const stock = wardrobePanelThickness(PLATFORM_STUDIO, design), lefts: number[] = [];
  let x = stock;
  for (const b of bays) { lefts.push(x); x += b.width + stock; }
  return lefts;
}

test('the model sees exactly the shelf boards that are cut, in every design the app builds', () => {
  let designs = 0, shelves = 0;
  for (const [name, design] of everyDesign()) {
    if (isKitchen(design)) { assert.deepEqual(interiorOf(PLATFORM_STUDIO, design), [], name + ': a kitchen unit has no bays here'); continue; }
    const bays = interiorOf(PLATFORM_STUDIO, design), lefts = bayLefts(design, bays);
    const model = bays.flatMap((b, i) => b.boards.map(q => key({ ...q, x0: lefts[i]! + q.x0, x1: lefts[i]! + q.x1 }))).sort();
    const cut = cabinetBoards(PLATFORM_STUDIO, design).filter(b => b.name === 'Shelf' && b.role === 'shelf').map(key).sort();
    assert.deepEqual(model, cut, name);
    designs++; shelves += cut.length;
  }
  assert.ok(designs > 20 && shelves > 100, `${designs} designs, ${shelves} shelf boards`);
});

test('boards, products and openings fill each bay once: nothing overlaps and no room is left out', () => {
  let flat = 0;
  for (const [name, design] of everyDesign()) for (const bay of interiorOf(PLATFORM_STUDIO, design)) {
    const at = `${name}, bay ${bay.index + 1}`, solids: Rect[] = [...bay.products, ...bay.uprights];
    // A product's own boards lie inside it; every other board is a solid of its own.
    for (const b of bay.boards) if (!('item' in b.owner && bay.products.some(p => p.item === (b.owner as { item: number }).item))) solids.push(b);
    for (const [n, a] of solids.entries()) for (const b of solids.slice(n + 1)) assert.ok(cross(a, b) < .05, `${at}: two solids overlap (${key(a)} and ${key(b)})`);
    for (const o of bay.openings) for (const s of solids) assert.ok(cross(o, s) < .05, `${at}: an opening runs into a solid`);
    for (const [n, a] of bay.openings.entries()) for (const b of bay.openings.slice(n + 1)) assert.ok(cross(a, b) < .05, `${at}: two openings overlap`);
    // Under a flat top the solids and the openings add up to the whole bay.
    const g = rules(design), floor = g.interiorFloor(), high = g.ceilingTop(bay.index, 0, bay.width), low = g.ceilingIn(bay.index, 0, bay.width);
    if (Math.abs(high - low) > .01) continue;
    flat++;
    const whole = { x0: 0, x1: bay.width, y0: floor, y1: floor + high }, filled = [...solids, ...bay.openings].reduce((sum, r) => sum + cross(r, whole), 0);
    assert.ok(Math.abs(filled - area(whole)) < 1, `${at}: ${Math.round(filled)} of ${Math.round(area(whole))} cm² accounted for`);
  }
  assert.ok(flat > 60, `${flat} flat-topped bays measured`);
});

test('every opening fitting is the use of an opening, with its saved height as the pitch', () => {
  const kinds = new Set<string>();
  for (const [name, design] of everyDesign()) for (const bay of interiorOf(PLATFORM_STUDIO, design)) {
    const items = design.secs[bay.index] ?? [];
    items.forEach((it, j) => {
      const uses = bay.openings.flatMap(o => o.uses.filter(u => u.item === j).map(u => ({ u, o })));
      if (!hasTrait(it.k, 'opening')) { assert.equal(uses.length, 0, `${name}: ${it.k} has a body, it is no opening`); assert.ok(bay.products.some(p => p.item === j)); return; }
      kinds.add(it.k);
      assert.equal(uses.length, 1, `${name}, bay ${bay.index + 1}: ${it.k} is the use of one opening`);
      const { u, o } = uses[0]!;
      assert.ok(Math.abs(u.pitch - it.h) < .01, `${name}: its pitch is the height it saves`);
      assert.ok(u.x0 >= o.x0 - .01 && u.x1 <= o.x1 + .01 && u.y0 >= o.y0 - .01 && u.y1 <= o.y1 + .01, `${name}: the use lies in its opening`);
      assert.ok(Math.abs(u.y0 - o.y0) < .01 && Math.abs(u.y1 - o.y1) < .01, `${name}, bay ${bay.index + 1}: ${it.k} fills its opening from the board under it to the board over it`);
      assert.equal(openingAt(bay, (u.x0 + u.x1) / 2, (u.y0 + u.y1) / 2), o);
    });
  }
  assert.ok(kinds.size >= 4, 'shelves, folded shelves, boxes and shoe racks are met: ' + [...kinds].join(', '));
});

test('a shelf is a board whoever put it there: a loose board and a fitting\'s own top read the same', () => {
  const base = { w: 104, h: 220, d: 60, n: 1, wt: [1], doors: 'none' as const };
  // Auto design's way: a folded shelf 30 cm high (its top board inside its height), with a drawer under it.
  const byFitting = wardrobe({ ...base, secs: [[{ k: 'drawer', h: 22, purpose: 'folded' }, { k: 'folded', h: 30, purpose: 'folded' }]], dividers: [] });
  const [bay] = interiorOf(PLATFORM_STUDIO, byFitting);
  const lid = bay!.boards.find(b => 'item' in b.owner && b.owner.item === 1)!;
  // Add item's way: the same board put in by hand over the drawer, and nothing said of the room under it.
  const floor = rules(byFitting).interiorFloor();
  const byHand = wardrobe({ ...base, secs: [[{ k: 'drawer', h: 22, purpose: 'folded' }]], dividers: [{ i: 0, orientation: 'horizontal', x0: lid.x0, x1: lid.x1, y: horizontalDividerOrdinate(lid.y0 - floor) }] });
  const [hand] = interiorOf(PLATFORM_STUDIO, byHand);
  const loose = hand!.boards.find(b => 'divider' in b.owner)!;
  assert.equal(key(loose), key(lid), 'the same board');
  const under = (b: InteriorBay, board: Rect) => b.openings.find(o => Math.abs(o.y1 - board.y0) < .01)!;
  assert.equal(key(under(hand!, loose)), key(under(bay!, lid)), 'and the same opening under it');
  assert.deepEqual(under(bay!, lid).uses.map(u => u.kind), ['folded'], 'one says what it is for');
  assert.deepEqual(under(hand!, loose).uses, [], 'the other is free room until someone says');
  assert.ok(FITTINGS.some(f => hasTrait(f.key, 'opening')));
});
