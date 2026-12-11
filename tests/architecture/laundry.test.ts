import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PLATFORM_OFFER } from './platform-offer';
import { fitting, KITCHEN_MENU_KINDS } from '../../src/domain/wardrobe/fittings';
import { createKitchenDesign, kitchenInside, reshareKitchenContents } from '../../src/domain/kitchen/kitchen-design';
import { kitchenUnit, type KitchenUnitKey } from '../../src/domain/kitchen/kitchen-units';
import { takesWholeFront, wholeFrontProblem } from '../../src/domain/kitchen/kitchen-fit';
import { createDesignCommands } from '../../src/application/commands/design-commands';
import { createWardrobeGeometry } from '../../src/domain/geometry/wardrobe-geometry.js';
import { createAddSuggestions } from '../../src/presentation/editor/add-suggestions.js';
import { placePieces, type DrawingPiece } from '../../src/domain/drawings/room-pieces';
import { pieceSymbols } from '../../src/domain/drawings/plan-symbols';
import { applianceAllocations, applianceSchedule } from '../../src/domain/drawings/appliance-setout';
import { piecefronts } from '../../src/domain/drawings/fronts';
import { pieceBoards } from '../../src/domain/drawings/unit-detail';
import { makePlacedPiece } from '../../src/domain/make/make-parts';
import { verifyPiece } from '../../src/domain/make/make-verify';
import { catalogPort } from '../../src/domain/catalog/catalog-port';
import { platformCatalog } from '../../src/domain/catalog/platform-catalog';
import type { EditorDesign } from '../../src/domain/wardrobe/editor-design';
import type { ItemKind } from '../../src/domain/wardrobe/wardrobe';
const platformPort = catalogPort(platformCatalog());

/**
 * B33: a washing machine and a tumble dryer are two fittings with the `appliance` trait. Under the worktop each is the
 * base unit's whole front; in a tall unit they stack, the dryer on the washer, with a pull-out between. The drawings and
 * Make read them through the registry like every other appliance: no code here names them beyond the fixtures.
 */
const LAUNDRY = ['washer', 'dryer'] as const;

/** An empty unit of `unitKey` with Add item's commands, as the editor holds it. */
function unit(unitKey: KitchenUnitKey) {
  const design = createKitchenDesign(unitKey, unitKey);
  const state = { ...design, sel: 0, item: -1, divider: -1, space: null, open: false };
  const commands = createDesignCommands(() => state, { report: () => {} }, { fittings: undefined, items: platformPort, limits: platformPort.limits });
  const cards = () => createAddSuggestions(() => state as never, createWardrobeGeometry(() => state as never, () => 0) as never, PLATFORM_OFFER.offersFitting).addSuggestions().list;
  return { state, commands, cards, inside: kitchenInside(state.h, unitKey) };
}
const contents = (design: Pick<EditorDesign, 'secs'>) => design.secs[0]!.map(it => [it.k, it.h] as const);
const placed = (design: EditorDesign) => placePieces({ pieces: [{ id: 1, name: 'Laundry', x: 0, y: 0, z: 0, angle: 0, design } satisfies DrawingPiece] })[0]!;
/** A base unit whose whole front is `kind`, and a tall unit holding a washer, a pull-out and a dryer, made with Add item. */
const underWorktop = (kind: ItemKind) => { const u = unit('base'); u.commands.addMod(kind); return u.state as unknown as EditorDesign; };
const tower = () => { const u = unit('tall'); for (const k of ['washer', 'dryer', 'pan'] as const) u.commands.addMod(k); return u.state as unknown as EditorDesign; };

test('laundry · both are appliances in the kitchen Add item menu, after the dishwasher', () => {
  for (const kind of LAUNDRY) {
    const def = fitting(kind)!;
    assert.ok(def.traits.includes('appliance') && def.ownFront && def.purpose === 'laundry', kind);
    assert.deepEqual([def.kitchen!.units, def.kitchen!.whole], [['base', 'tall'], ['base']], kind);
  }
  const menu = KITCHEN_MENU_KINDS as readonly string[], after = menu.indexOf('dishwasher');
  assert.deepEqual(menu.slice(after, after + 3), ['dishwasher', 'washer', 'dryer']);
});

test('laundry · Add item offers both in a base and a tall unit, and neither in a wall unit', () => {
  for (const unitKey of ['base', 'tall'] as const) {
    const cards = unit(unitKey).cards();
    for (const kind of LAUNDRY) {
      const card = cards.find(c => c.k === kind);
      assert.ok(card?.fit, `${kind} fits an empty ${unitKey} unit: ${card?.hint}`);
      assert.equal(card.why, fitting(kind)!.kitchen!.why);
    }
  }
  const wall = unit('upper').cards().map(c => c.k);
  for (const kind of LAUNDRY) assert.ok(!wall.includes(kind), `no ${kind} in a wall unit`);
});

test('laundry · under the worktop each is the base unit\'s whole front', () => {
  for (const kind of LAUNDRY) {
    const { inside } = unit('base');
    assert.ok(takesWholeFront(kind, 'base') && !takesWholeFront(kind, 'tall'), kind);
    assert.equal(wholeFrontProblem(kind, 'base', inside - 15, inside), 'Takes the whole cabinet front', `${kind} beside a drawer`);
    assert.equal(wholeFrontProblem(kind, 'base', inside, inside), '');
    // Added with Add item, it takes the whole 74.4 cm inside: lower than the machine (a known limit until B57).
    assert.deepEqual(contents(underWorktop(kind)), [[kind, inside]]);
    // Beside a drawer, its card says why it does not fit.
    const u = unit('base'); u.commands.addMod('cutlery');
    assert.deepEqual([u.cards().find(c => c.k === kind)!.fit, u.cards().find(c => c.k === kind)!.hint], [false, 'Takes the whole cabinet front']);
  }
});

test('laundry · a washer and a dryer stack in a tall unit with Add item, a pull-out closing the rest', () => {
  const design = tower(), inside = kitchenInside(design.h, 'tall');
  assert.deepEqual(contents(design), [['washer', 85], ['dryer', 85], ['pan', Math.round((inside - 170) * 100) / 100]]);
  assert.equal(design.secs[0]!.reduce((s, it) => s + it.h, 0), inside, 'the fronts close the unit');
});

test('laundry · a tall unit holding a washer, a pull-out and a dryer shares its height with each inside its range', () => {
  const start = { ...createKitchenDesign('tall'), secs: [[{ k: 'washer', h: 85, purpose: 'laundry' }, { k: 'pan', h: 33.4, purpose: 'cookware' }, { k: 'dryer', h: 85, purpose: 'laundry' }], [], [], [], [], []] } as EditorDesign;
  for (const h of [200, 210, kitchenUnit('tall').h]) {
    const shared = reshareKitchenContents(start, h)!, inside = kitchenInside(h, 'tall');
    assert.ok(shared, `${h} cm`);
    assert.ok(Math.abs(shared.secs[0]!.reduce((s, it) => s + it.h, 0) - inside) < .01, `${h} cm: the parts fill ${inside} cm`);
    for (const it of shared.secs[0]!) {
      const def = fitting(it.k)!;
      assert.ok(it.h >= def.min - .01 && it.h <= def.max + .01, `${h} cm: ${it.k} ${it.h} is within ${def.min}–${def.max}`);
    }
  }
});

test('laundry · the plan draws each as an appliance and the allocation sheet lists both', () => {
  for (const kind of LAUNDRY) {
    const symbols = pieceSymbols(placed(underWorktop(kind)));
    assert.equal(symbols.filter(s => s.kind === 'line' && s.stroke === 'hidden').length, 2, `${kind}: a dashed cross over the base unit`);
    assert.deepEqual(applianceAllocations(placed(underWorktop(kind))).map(a => a.name), [fitting(kind)!.zone.label]);
  }
  const p = placed(tower()), allocations = applianceAllocations(p);
  assert.deepEqual(allocations.map(a => [a.name, Math.round(a.height * 100) / 100]), [['Washer', 85], ['Dryer', 85]]);
  assert.ok(allocations[1]!.y >= allocations[0]!.y + 85, 'the dryer sits on the washer');
  const rows = applianceSchedule(undefined, [p])!.rows.map(r => r[0]);
  assert.deepEqual(rows, [p.mark + '.1 Washer', p.mark + '.2 Dryer']);
});

test('laundry · Make sets out the housing with no front board and no shelf behind either', () => {
  for (const design of [underWorktop('washer'), underWorktop('dryer'), tower()]) {
    const p = placed(design), boards = pieceBoards(p, [p]), label = contents(design).map(([k]) => k).join('+');
    const appliances = piecefronts(design).fronts.filter(f => f.own);
    assert.equal(appliances.length, design.secs[0]!.filter(it => fitting(it.k)!.ownFront).length, `${label}: each shows its own front`);
    // No front is cut where an appliance shows its own, and no shelf stands behind it.
    for (const f of appliances) {
      assert.ok(!boards.some(b => b.stock === 'front' && b.y0 < f.y1 - .5 && b.y1 > f.y0 + .5), `${label}: no front board over the ${f.label}`);
    }
    assert.ok(!boards.some(b => b.stock === 'shelf'), `${label}: no shelf`);
    assert.ok(boards.some(b => b.stock === 'carcass'), `${label}: the housing is set out`);
    const mp = makePlacedPiece(p, [p])!;
    assert.ok(mp, `${label}: Make takes it apart`);
    assert.deepEqual(verifyPiece(mp).map(d => d.kind + ': ' + d.what), [], `${label}: buildable`);
  }
  // The tower's pull-out keeps its own front.
  const p = placed(tower());
  assert.equal(pieceBoards(p, [p]).filter(b => b.stock === 'front').length, 1, 'the pull-out\'s front only');
});
