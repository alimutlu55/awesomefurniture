// Shelves behind a door (C4): a Shelves fitting's shelves are shelf items (kitchen/cupboard-shelves.ts). Each is added,
// moved, duplicated, held on pins or fixed and removed, down to none, one undo step each; the cutting list, Make's pins
// and holes, the drawings and the buildability proof follow. A loose shelf board in a wardrobe takes the same hold.
import '../helpers/install-platform';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createKitchenDesign } from '../../src/domain/kitchen/kitchen-design';
import { createDesignCommands } from '../../src/application/commands/design-commands';
import { itemShelves, placedShelves, shelfSpanOf, withPlacedShelvesUnset, withShelvesPlaced } from '../../src/domain/kitchen/cupboard-shelves';
import { shelfHeights } from '../../src/domain/kitchen/kitchen-fronts';
import { seatHeight } from '../../src/domain/kitchen/kitchen-seats';
import { piecefronts } from '../../src/domain/drawings/fronts';
import { pieceBoards } from '../../src/domain/drawings/unit-detail';
import { placePieces } from '../../src/domain/drawings/room-pieces';
import { makePiece } from '../../src/domain/make/make-parts';
import { JOINT_SYSTEMS } from '../../src/domain/make/make-construction';
import { verifyPiece } from '../../src/domain/make/make-verify';
import { interiorFloorOf, wardrobePanelThickness, wardrobeShelfThickness } from '../../src/domain/wardrobe/carcass';
import type { EditorState } from '../../src/application/projects/editor-scene';
import type { EditorDesign } from '../../src/domain/wardrobe/editor-design';
import { catalogPort } from '../../src/domain/catalog/catalog-port';
import { platformCatalog } from '../../src/domain/catalog/platform-catalog';
import { alone, goldenWardrobes } from './rule-fixtures';
import { pinsRefusal } from '../../src/domain/interior/shelf-hold';

const platform = catalogPort(platformCatalog());
const state = (design: EditorDesign) => ({ ...design, sel: 0, item: 0, divider: -1, space: null, open: false }) as EditorState;
const boards = (d: EditorDesign) => { const placed = placePieces(alone(d)); return pieceBoards(placed[0]!, placed); };
const shelvesCut = (d: EditorDesign) => boards(d).filter(b => b.name === 'Shelf' && (b.note === 'adjustable' || b.note === 'fixed') && b.y1 - b.y0 < 4);
const make = (d: EditorDesign) => makePiece(alone(d), 1)!;
const pins = (d: EditorDesign) => make(d).fittings.filter(f => f.kind === 'pin').length;
const clean = (d: EditorDesign, what: string) => { for (const joints of JOINT_SYSTEMS) assert.deepEqual(verifyPiece(make({ ...d, construction: { back: 'nailed', ...d.construction, joints } })).map(q => q.kind + ': ' + q.what), [], `${what}, ${joints}`); };
test('a new base, wall and tall cupboard start with the shelves they had before: about one every 34 cm over their span', () => {
  for (const unit of ['base', 'upper', 'tall'] as const) {
    const d = createKitchenDesign(unit, unit), it = d.secs[0]![0]!, span = shelfSpanOf(d, 0, 0)!;
    const stock = wardrobePanelThickness(d), from = span.y0 + seatHeight(it.k, span.y0, interiorFloorOf(d) + stock, stock);
    assert.equal(it.shelves, undefined, `${unit}: placed, not saved`);
    assert.deepEqual(itemShelves(it, span.y0, span.from, span.to).map(s => s.y), shelfHeights(from, span.to), unit);
    assert.deepEqual(placedShelves(span.from, span.to), shelfHeights(span.from, span.to));
    assert.equal(shelvesCut(d).length, shelfHeights(from, span.to).length, `${unit}: cut`);
  }
});

test('shelves in a wall cabinet: add a third, move it, remove them all; one undo step each; the cut list, pins and drawings follow', () => {
  const d = state(createKitchenDesign('upper', 'upper'));
  const runs: number[] = [];
  let steps = 0;
  const c = createDesignCommands(() => d, { report: m => assert.fail(m), checkpoint: () => { steps++; } }, { fittings: undefined, items: platform, limits: platform.limits });
  const count = () => itemShelves(d.secs[0]![0]!, ...(() => { const s = shelfSpanOf(d, 0, 0)!; return [s.y0, s.from, s.to] as const; })()).length;
  while (count() < 3) { const before = steps; d.item = 0; c.addShelf(0, 0); runs.push(steps - before); }
  assert.equal(count(), 3);
  assert.equal(shelvesCut(d).length, 3, 'three shelves cut');
  assert.equal(pins(d), 12, 'four pins to each');
  assert.equal(piecefronts(d).inside.filter(p => p.kind === 'shelf').length, 3, 'the drawings show three');
  clean(d, 'three shelves');
  const span = shelfSpanOf(d, 0, 0)!, third = itemShelves(d.secs[0]![0]!, span.y0, span.from, span.to)[2]!;
  const before = steps, moved = c.moveShelfTo({ bay: 0, item: 0, shelf: 2 }, third.y - 3);
  assert.ok(moved);
  assert.equal(steps, before, 'a move takes no step of its own: its drag does');
  assert.ok(Math.abs(itemShelves(d.secs[0]![0]!, span.y0, span.from, span.to)[2]!.y - (third.y - 3)) < .06, 'moved 3 cm down');
  assert.ok(Math.abs(shelvesCut(d).map(b => (b.y0 + b.y1) / 2).sort((a, b) => a - b)[2]! - (third.y - 3)) < .06, 'cut where it is');
  const held = c.setShelfHold({ bay: 0, item: 0, shelf: 0 }, 'fixed');
  assert.ok(held);
  assert.equal(shelvesCut(d).filter(b => b.note === 'fixed').length, 1, 'a fixed shelf is a structural board');
  assert.equal(pins(d), 8, 'no pins under a fixed shelf');
  clean(d, 'a fixed shelf');
  const copy = c.duplicateShelf({ bay: 0, item: 0, shelf: 1 });
  if (copy) assert.equal(count(), 4); else assert.equal(count(), 3);
  for (let n = count(); n > 0; n--) assert.notEqual(c.removeShelf({ bay: 0, item: 0, shelf: 0 }), false);
  assert.equal(count(), 0, 'down to none');
  assert.equal(shelvesCut(d).length, 0);
  assert.equal(pins(d), 0);
  assert.deepEqual(d.secs[0]![0]!.shelves, [], 'none, saved as none');
  clean(d, 'no shelves');
  assert.ok(runs.every(n => n === 1), 'one undo step each');
});

test('saved and opened: a moved or fixed shelf stays, placed shelves follow their span', () => {
  const d = createKitchenDesign('upper', 'upper');
  assert.equal(withPlacedShelvesUnset(withShelvesPlaced(d)).secs[0]![0]!.shelves, undefined);
  const s = state(d), c = createDesignCommands(() => s, { report: m => assert.fail(m) }, { fittings: undefined, items: platform, limits: platform.limits });
  c.setShelfHold({ bay: 0, item: 0, shelf: 0 }, 'fixed');
  const saved = withShelvesPlaced(s), opened = withPlacedShelvesUnset(saved);
  assert.deepEqual(opened.secs[0]![0]!.shelves, saved.secs[0]![0]!.shelves);
  assert.ok(typeof saved.secs[0]![0]!.shelves![0] === 'object' && (saved.secs[0]![0]!.shelves![0] as { held: string }).held === 'fixed');
});

test('a loose shelf board in a wardrobe held on pins: an adjustable board on four pins, clear of the sides; buildable', () => {
  const [, golden] = goldenWardrobes()[0]!;
  // The golden wardrobe's shelf has a divider standing on it: it stays fixed, and says why.
  const standing = golden.dividers.findIndex(q => q.orientation === 'horizontal');
  assert.match(pinsRefusal(golden, standing) ?? '', /stands on it/);
  // A loose shelf across a whole bay of free room rests on pins.
  const free = { ...golden, secs: [golden.secs[0]!, []], dividers: [...golden.dividers, { i: 1, orientation: 'horizontal' as const, x0: 0, x1: 60, y: 100 }] };
  const at = free.dividers.length - 1;
  assert.equal(pinsRefusal(free, at), null);
  const s = state({ ...free, divider: at } as EditorDesign), c = createDesignCommands(() => s, { report: m => assert.fail(m) }, { fittings: undefined, items: platform, limits: platform.limits });
  const before = boards(s).filter(b => b.note === 'adjustable').length;
  assert.ok(c.setDividerHold(at, 'pins'));
  assert.equal(s.dividers[at]!.held, 'pins');
  assert.equal(boards(s).filter(b => b.note === 'adjustable').length, before + 1);
  assert.equal(pins(s), 4);
  clean(s, 'a wardrobe shelf on pins');
  assert.ok(c.setDividerHold(at, 'fixed'));
  assert.equal(s.dividers[at]!.held, undefined, 'fixed: as it always was');
  assert.ok(wardrobeShelfThickness(s) > 0);
});
