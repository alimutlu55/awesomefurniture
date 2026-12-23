import type { DrawingPiece } from '../../src/furniture/domain/placed-piece';
import { pieceBoards } from '../../src/furniture/domain/boards/piece-boards';
import { PLATFORM_STUDIO } from '../helpers/platform-catalog';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fittingFit } from '../../src/furniture/domain/fitting-fit';
import { PLATFORM_OFFER } from './platform-offer';
import { fitting, KITCHEN_MENU_KINDS, MENU_KINDS } from '../../src/design/domain/wardrobe/fittings';
import { createKitchenDesign, kitchenInside, KITCHEN_PRESETS, reshareKitchenContents } from '../../src/furniture/domain/kitchen/kitchen-design';
import { kitchenUnit, type KitchenUnitKey } from '../../src/design/domain/kitchen/kitchen-units';
import { takesWholeFront, wholeFrontProblem } from '../../src/furniture/domain/kitchen/kitchen-fit';
import { createDesignCommands } from '../../src/planner/application/commands/design-commands';
import { createWardrobeGeometry } from '../../src/furniture/domain/geometry/wardrobe-geometry.js';
import { createAddSuggestions } from '../../src/editor/presentation/add-suggestions.js';
import { placePieces } from '../../src/layout/domain/room-pieces';
import { pieceSymbols } from '../../src/documents/domain/plan-symbols';
import { applianceAllocations, applianceSchedule } from '../../src/documents/domain/appliance-setout';
import { piecefronts } from '../../src/furniture/domain/drawings/fronts';
import { frontRevealOf } from '../../src/furniture/domain/wardrobe/front-values';
import { makePlacedPiece } from '../../src/build/domain/make-parts';
import { verifyPiece } from '../../src/build/domain/make-verify';
import { studioContext, type StudioContext } from '../../src/catalogue/domain/studio-context';
import { platformCatalog } from '../../src/setup/domain/platform-catalog';
import type { EditorDesign } from '../../src/design/domain/wardrobe/editor-design';
import type { ItemKind } from '../../src/design/domain/wardrobe/wardrobe';
import { furnitureOffer } from '../../src/furniture/domain/furniture-offer';
import { furnitureCategory } from '../../src/design/domain/furniture/furniture-taxonomy';
import { kitchenPresetCategory } from '../../src/furniture/domain/kitchen/kitchen-module';
import { createKitchenPanel } from '../../src/furniture/presentation/kitchen-panel';
import { createSceneCommands } from '../../src/layout/application/commands/scene-commands';
import type { EditorScene } from '../../src/editing/application/projects/editor-scene';
import { createEditorState } from '../../src/furniture/application/projects/editor-state';
import { parameter } from '../../src/furniture/domain/construction/parameters';
import { fittingHeightsOf } from '../../src/furniture/domain/wardrobe/fitting-size-values';
const platformPort = studioContext(platformCatalog());

/**
 * B33: a washing machine and a tumble dryer are two fittings with the `appliance` trait. Under the worktop each is the
 * base unit's whole front; in a tall unit they stack, the dryer on the washer, with a pull-out between. The drawings and
 * Make read them through the registry like every other appliance: no code here names them beyond the fixtures.
 */
const LAUNDRY = ['washer', 'dryer'] as const;

/** An empty unit of `unitKey` with Add item's commands, as the editor holds it. */
function unit(unitKey: KitchenUnitKey) {
  // The plain unit: it starts empty.
  const state = { ...createKitchenDesign(PLATFORM_STUDIO, unitKey, unitKey), sel: 0, item: -1, divider: -1, space: null, open: false }, said: string[] = [];
  const commands = createDesignCommands(PLATFORM_STUDIO, () => state, { report: message => said.push(message) }, { fittings: undefined, items: platformPort, limits: platformPort.limits });
  const cards = () => createAddSuggestions(PLATFORM_STUDIO, () => state as never, createWardrobeGeometry(PLATFORM_STUDIO, () => state as never, () => 0) as never, PLATFORM_OFFER.offersFitting).addSuggestions().list;
  return { state, commands, cards, said, inside: kitchenInside(state.h, unitKey) };
}
const contents = (design: Pick<EditorDesign, 'secs'>) => design.secs[0]!.map(it => [it.k, it.h] as const);
const placed = (design: EditorDesign) => placePieces(PLATFORM_STUDIO, { pieces: [{ id: 1, name: 'Laundry', x: 0, y: 0, z: 0, angle: 0, design } satisfies DrawingPiece] })[0]!;
/** A base unit whose whole front is `kind`, and a tall unit holding a washer, a pull-out and a dryer, made with Add item. */
const underWorktop = (kind: ItemKind) => { const u = unit('base'); u.commands.addMod(kind); return u.state as unknown as EditorDesign; };
const tower = () => { const u = unit('tall'); for (const k of ['washer', 'dryer', 'drawer'] as const) u.commands.addMod(k); return u.state as unknown as EditorDesign; };

test('laundry · both are appliances in the kitchen Add item menu, after the dishwasher', () => {
  for (const kind of LAUNDRY) {
    const def = fitting(kind)!;
    assert.ok(def.traits.includes('appliance') && def.ownFront && def.purpose === 'laundry', kind);
    assert.deepEqual(def.kitchen!.whole, ['base'], kind);
    for (const unit of ['base', 'tall', 'upper'] as const) assert.equal(fittingFit(PLATFORM_STUDIO, createKitchenDesign(PLATFORM_STUDIO, unit), kind).ok, unit !== 'upper', `${kind} in a ${unit} unit by its fit`);
  }
  const menu = KITCHEN_MENU_KINDS as readonly string[], after = menu.indexOf('dishwasher');
  assert.deepEqual(menu.slice(after, after + 3), ['dishwasher', 'washer', 'dryer']);
});

test('laundry · Add fitting offers neither: an appliance is the unit, chosen as its preset (fitting-fit.ts goesInside)', () => {
  for (const unitKey of ['base', 'tall', 'upper'] as const) {
    const cards = unit(unitKey).cards();
    for (const kind of LAUNDRY) assert.equal(cards.find(c => c.k === kind), undefined, `no ${kind} card in a ${unitKey} unit`);
  }
  // Each has its preset instead.
  for (const kind of LAUNDRY) assert.ok(KITCHEN_PRESETS.some(p => p.unit === 'base' && p.parts.some(([k]) => k === kind)), `${kind}: a base unit preset holds it`);
});

test('laundry · under the worktop each is the base unit\'s whole front', () => {
  for (const kind of LAUNDRY) {
    const { inside } = unit('base');
    assert.ok(takesWholeFront(kind, 'base') && !takesWholeFront(kind, 'tall'), kind);
    assert.equal(wholeFrontProblem(kind, 'base', inside - 15, inside), 'Takes the whole cabinet front', `${kind} beside a drawer`);
    assert.equal(wholeFrontProblem(kind, 'base', inside, inside), '');
    // Added with Add item, it takes the whole 74.4 cm inside: lower than the machine (a known limit until B57).
    assert.deepEqual(contents(underWorktop(kind)), [[kind, inside]]);
    // Beside a drawer, adding it is refused, and the report says why.
    const u = unit('base'); u.commands.addMod('drawer'); u.commands.addMod(kind);
    assert.deepEqual(contents(u.state).map(([k]) => k), ['drawer'], `${kind}: not added beside a drawer`);
    assert.match(u.said.join(' '), /takes the whole front of this cabinet/, `${kind}: says why`);
  }
});

test('laundry · a washer and a dryer stack in a tall unit with Add item, a pull-out closing the rest', () => {
  const design = tower(), inside = kitchenInside(design.h, 'tall');
  assert.deepEqual(contents(design), [['washer', 85], ['dryer', 85], ['drawer', Math.round((inside - 170) * 100) / 100]]);
  assert.equal(design.secs[0]!.reduce((s, it) => s + it.h, 0), inside, 'the fronts close the unit');
});

test('laundry · a tall unit holding a washer, a pull-out and a dryer shares its height with each inside its range', () => {
  const start = { ...createKitchenDesign(PLATFORM_STUDIO, 'tall'), secs: [([['washer', 85], ['drawer', 33.4], ['dryer', 85]] as const).map(([k, h]) => ({ k, h, purpose: fitting(k)!.purpose })), [], [], [], [], []] } as EditorDesign;
  for (const h of [200, 210, kitchenUnit('tall').h]) {
    const shared = reshareKitchenContents(PLATFORM_STUDIO, start, h)!, inside = kitchenInside(h, 'tall');
    assert.ok(shared, `${h} cm`);
    assert.ok(Math.abs(shared.secs[0]!.reduce((s, it) => s + it.h, 0) - inside) < .01, `${h} cm: the parts fill ${inside} cm`);
    for (const it of shared.secs[0]!) {
      const def = fittingHeightsOf(shared, it.k);
      assert.ok(it.h >= def.min - .01 && it.h <= def.max + .01, `${h} cm: ${it.k} ${it.h} is within ${def.min}–${def.max}`);
    }
  }
});

test('laundry · the plan draws each as an appliance and the allocation sheet lists both', () => {
  for (const kind of LAUNDRY) {
    const symbols = pieceSymbols(PLATFORM_STUDIO, placed(underWorktop(kind)));
    assert.equal(symbols.filter(s => s.kind === 'line' && s.stroke === 'hidden').length, 2, `${kind}: a dashed cross over the base unit`);
    assert.deepEqual(applianceAllocations(PLATFORM_STUDIO, placed(underWorktop(kind))).map(a => a.name), [fitting(kind)!.zone.label]);
  }
  const p = placed(tower()), allocations = applianceAllocations(PLATFORM_STUDIO, p);
  // The washer stands on the unit's base; the dryer on a fixed shelf of its own (kitchen-seats.ts), one board of its 85 cm.
  assert.deepEqual(allocations.map(a => [a.name, Math.round(a.height * 100) / 100]), [['Washer', 85], ['Dryer', 83.2]]);
  assert.ok(allocations[1]!.y >= allocations[0]!.y + 85, 'the dryer sits on the washer');
  const rows = applianceSchedule(PLATFORM_STUDIO, undefined, [p])!.rows.map(r => r[0]);
  assert.deepEqual(rows, [p.mark + '.1 Washer', p.mark + '.2 Dryer']);
});

test('laundry · Make sets out the housing with no front board and no shelf behind either', () => {
  for (const design of [underWorktop('washer'), underWorktop('dryer'), tower()]) {
    const p = placed(design), boards = pieceBoards(PLATFORM_STUDIO, p, [p]), label = contents(design).map(([k]) => k).join('+');
    const appliances = piecefronts(PLATFORM_STUDIO, design).fronts.filter(f => f.own);
    assert.equal(appliances.length, design.secs[0]!.filter(it => fitting(it.k)!.ownFront).length, `${label}: each shows its own front`);
    // No front is cut where an appliance shows its own, and no shelf stands behind it.
    for (const f of appliances) {
      assert.ok(!boards.some(b => b.stock === 'front' && b.y0 < f.y1 - .5 && b.y1 > f.y0 + .5), `${label}: no front board over the ${f.label}`);
    }
    assert.ok(!boards.some(b => b.stock === 'shelf'), `${label}: no shelf`);
    assert.ok(boards.some(b => b.stock === 'carcass'), `${label}: the housing is set out`);
    const mp = makePlacedPiece(PLATFORM_STUDIO, p, [p])!;
    assert.ok(mp, `${label}: Make takes it apart`);
    assert.deepEqual(verifyPiece(PLATFORM_STUDIO, mp).map(d => d.kind + ': ' + d.what), [], `${label}: buildable`);
  }
  // The tower's pull-out keeps its own front.
  const p = placed(tower());
  assert.equal(pieceBoards(PLATFORM_STUDIO, p, [p]).filter(b => b.stock === 'front').length, 1, 'the pull-out\'s front only');
});

/**
 * B80: the laundry presets, filed under the Laundry category and room, and the pull-out basket in kitchen units. The
 * presets are data (`category` on a KITCHEN_PRESETS entry); the panel, the phone cards and the Add sheet's tiles read it.
 */
const LAUNDRY_CATEGORY = furnitureCategory('laundry')!;
const laundryPresets = KITCHEN_PRESETS.filter(p => kitchenPresetCategory(p) === LAUNDRY_CATEGORY.id);
/** The Cabinets panel of an offer: its sections with their cards, and the phone catalogue's cards with their category. */
function panel(offer: Parameters<typeof createKitchenPanel>[0]['offer']) {
  const element = { innerHTML: '' };
  const built = createKitchenPanel({ studioCtx: PLATFORM_STUDIO, dom: { $: () => element } as never, add: () => true, offer });
  built.render();
  const sections: Record<string, string[]> = {};
  let section = '';
  // A section's empty carcass card (C5, data-add-empty) is counted apart from its presets' cards.
  for (const m of element.innerHTML.matchAll(/<p class="kitchen-group">([^<]*)<\/p>|data-add-kitchen="([^"]*)"(?! data-add-empty)/g)) {
    if (m[1] !== undefined) sections[section = m[1]] = [];
    else sections[section]!.push(m[2]!);
  }
  const phone = [...built.products().matchAll(/data-add-kitchen="([^"]*)" data-product-category="([^"]*)"/g)].map(m => [m[1]!, m[2]!] as const);
  return { sections, phone, order: Object.keys(sections) };
}
/** Each part of a unit's first bay is within its fitting's range in that unit. */
const withinRanges = (design: EditorDesign, what: string) => {
  for (const it of design.secs[0]!) {
    const { min, max } = fittingHeightsOf(design, it.k);
    assert.ok(it.h >= min - .01 && it.h <= max + .01, `${what}: ${it.k} ${it.h} is within ${min}–${max}`);
  }
};

test('laundry · the platform\'s Add sheet has a Laundry tile in the Laundry room, holding the laundry presets', () => {
  const offer = furnitureOffer(platformPort);
  assert.ok(laundryPresets.length >= 7);
  // Tall cupboards (a broom or linen cupboard) are filed in the laundry too, ahead of it as the categories stand.
  assert.deepEqual(offer.tilesIn('laundry').map(tile => tile.id), ['cupboards', LAUNDRY_CATEGORY.id]);
  assert.ok(offer.rooms.some(room => room.id === 'laundry'), 'the Laundry room is in the room filter');
  assert.equal(offer.tiles.find(tile => tile.id === LAUNDRY_CATEGORY.id)?.label, 'Laundry');
  const { phone, sections, order } = panel(offer);
  // The tile's cards are the phone catalogue's cards filed under Laundry: the laundry presets, and nothing else.
  assert.deepEqual(phone.filter(([, category]) => category === LAUNDRY_CATEGORY.id).map(([key]) => key), laundryPresets.map(p => p.key));
  assert.deepEqual(phone.filter(([, category]) => category !== 'kitchen' && category !== LAUNDRY_CATEGORY.id), []);
  // In the Cabinets panel they are a section of their own, after Tall cabinets; the others keep theirs.
  assert.deepEqual(sections.Laundry, laundryPresets.map(p => p.key));
  assert.deepEqual(order, ['Base cabinets', 'Sinks and appliances', 'Wall cabinets', 'Tall cabinets', 'Laundry', 'Installation parts']);
});

test('laundry · a laundry room with a stacked tower and a washer under a worktop, made from the Laundry tile\'s cards', () => {
  const scene: EditorScene = { wardrobes: [], activeWardrobe: 0, nextWardrobeId: 1 };
  const said: string[] = [];
  const commands = createSceneCommands(() => scene, { report: message => said.push(message), studioCtx: platformPort });
  const tile = panel(furnitureOffer(platformPort)).phone.filter(([, category]) => category === LAUNDRY_CATEGORY.id).map(([key]) => key);
  const heights: Record<string, string> = {};
  for (const key of tile) {
    const preset = KITCHEN_PRESETS.find(p => p.key === key)!, unit = commands.addKitchenUnit(key);
    assert.ok(unit, `${key} is added: ${said.join('; ')}`);
    const design = unit.state as unknown as EditorDesign;
    assert.equal(design.unit, preset.unit, `${key}: a ${preset.unit} unit`);
    // A part with no kind is room left empty (kitchen-fill.ts shareHeight).
    assert.deepEqual(design.secs[0]!.map(it => it.k), preset.parts.map(([k]) => k).filter(k => k), `${key}: holds its parts`);
    withinRanges(design, key);
    heights[key] = contents(design).map(([k, h]) => `${k} ${h}`).join(', ');
  }
  assert.equal(scene.wardrobes.length, tile.length, 'one unit each');
  // The parts and their heights in the default units (reported in the PR).
  assert.deepEqual(heights, {
    'laundry-washer': 'washer 74.4', 'laundry-dryer': 'dryer 74.4', 'laundry-tower': 'washer 85, basket 33.4, dryer 85',
    'laundry-cleaning': 'basket 40', 'laundry-baskets': 'basket 37.2, basket 37.2', 'laundry-sink': '', 'laundry-wall': '',
  });
});

test('laundry · the tower shares its height at 200, 210 and 215 cm with each part inside its range', () => {
  const tower = createKitchenDesign(PLATFORM_STUDIO, 'tall', 'laundry-tower');
  for (const h of [200, 210, 215]) {
    const shared = reshareKitchenContents(PLATFORM_STUDIO, tower, h)!, inside = kitchenInside(h, 'tall');
    assert.ok(shared, `${h} cm`);
    assert.deepEqual(shared.secs[0]!.map(it => it.k), ['washer', 'basket', 'dryer']);
    assert.ok(Math.abs(shared.secs[0]!.reduce((s, it) => s + it.h, 0) - inside) < .01, `${h} cm: the parts fill ${inside} cm`);
    withinRanges(shared, `${h} cm`);
  }
});

test('laundry · the basket goes in kitchen base and tall units, and stays in wardrobes at its place', () => {
  const menu = KITCHEN_MENU_KINDS as readonly string[];
  assert.equal(menu[menu.indexOf('dryer') + 1], 'basket', 'after the dryer in the kitchen menu');
  for (const unitKey of ['base', 'tall'] as const) {
    const card = unit(unitKey).cards().find(c => c.k === 'basket');
    assert.ok(card?.fit, `the basket fits an empty ${unitKey} unit: ${card?.hint}`);
    assert.equal(card.why, 'A pull-out laundry basket');
  }
  // A pull-out never goes in a unit hung on the wall, above reach (kitchen-fit.ts kitchenOffers): no card.
  assert.equal(unit('upper').cards().find(c => c.k === 'basket'), undefined, 'not offered in a wall unit');
  const wardrobe = MENU_KINDS as readonly string[], at = wardrobe.indexOf('basket');
  assert.deepEqual(wardrobe.slice(at - 1, at + 2), ['sdrawer', 'basket', 'lift'], 'the wardrobe menu keeps it at its place');
  // It suits both (D4): its height parameters apply to wardrobes, storage pieces and kitchen units, each kind with its own
  // default, at its entry's 25–45 cm.
  const wardrobeDesign = createEditorState(platformPort), kitchenDesign = createKitchenDesign(PLATFORM_STUDIO, 'tall', 'laundry-tower');
  for (const key of ['basketMinHeight', 'basketMaxHeight'] as const) {
    assert.ok(parameter(key).appliesTo(wardrobeDesign, PLATFORM_STUDIO), `${key} applies to a wardrobe`);
    assert.ok(parameter(key).appliesTo(kitchenDesign, PLATFORM_STUDIO), `${key} applies to a kitchen unit`);
  }
  assert.deepEqual(fittingHeightsOf(kitchenDesign, 'basket'), { min: fitting('basket')!.min, max: fitting('basket')!.max });
});

test('laundry · a kitchen preset filed under another category gets that category\'s section and tile, with no other code', () => {
  const testPreset = { key: 'test-utility', unit: 'base', name: 'Test utility unit', parts: [], category: 'test-utility-room' } as const;
  const testCategory = { id: 'test-utility-room', label: 'Test utility', parent: 'cabinets-storage', rooms: ['laundry'] } as const;
  const entry = <T>(id: string, label: string, item: T) => ({ id, label, layer: 'platform', item }) as never;
  const port: Pick<StudioContext, 'offered' | 'all'> = {
    offered: ((key: string) => key === 'kitchen-presets' ? [...platformPort.offered('kitchen-presets'), entry(testPreset.key, testPreset.name, testPreset)]
      : key === 'furniture-categories' ? [...platformPort.offered('furniture-categories'), entry(testCategory.id, testCategory.label, testCategory)]
      : platformPort.offered(key as never)) as StudioContext['offered'],
    all: ((key: string) => key === 'furniture-categories' ? [...platformPort.all('furniture-categories'), entry(testCategory.id, testCategory.label, testCategory)]
      : platformPort.all(key as never)) as StudioContext['all'],
  };
  const offer = furnitureOffer(port);
  assert.ok(offer.offersKitchenPreset(testPreset.key));
  assert.deepEqual(offer.tilesIn('laundry').map(tile => tile.id), ['cupboards', LAUNDRY_CATEGORY.id, testCategory.id], 'its tile, in its room');
  const { sections, phone, order } = panel(offer);
  assert.deepEqual(sections['Test utility'], [testPreset.key]);
  assert.deepEqual(order.slice(order.indexOf('Tall cabinets') + 1), ['Laundry', 'Test utility', 'Installation parts']);
  assert.deepEqual(phone.find(([key]) => key === testPreset.key), [testPreset.key, testCategory.id]);
});

test('laundry · a basket in a kitchen unit has a pull-out front that Make cuts, as the 3D draws it', () => {
  const design = createKitchenDesign(PLATFORM_STUDIO, 'base', 'laundry-baskets'), p = placed(design), gap = frontRevealOf(design) / 2;
  const fronts = piecefronts(PLATFORM_STUDIO, design).fronts;
  assert.deepEqual(fronts.map(f => [f.name, f.opens]), [['Basket front', 'pull'], ['Basket front', 'pull']]);
  const boards = pieceBoards(PLATFORM_STUDIO, p, [p]).filter(b => b.stock === 'front');
  assert.equal(boards.length, 2, 'one front board per basket');
  boards.forEach((b, i) => {
    const f = fronts[i]!, near = (a: number, e: number, what: string) => assert.ok(Math.abs(a - e) < 1e-6, `basket ${i + 1} ${what}: ${a} is not ${e}`);
    assert.equal(b.name, 'Basket front');
    near(b.x0, f.x0 + gap, 'left'); near(b.x1, f.x1 - gap, 'right'); near(b.y0, f.y0 + gap, 'bottom'); near(b.y1, f.y1 - gap, 'top');
  });
  // The plan shows its fronts pull out; a wardrobe's basket keeps its entry's unset opening, so wardrobe plans are unchanged.
  assert.ok(pieceSymbols(PLATFORM_STUDIO, p).some(s => s.kind === 'arrow'), 'a pull-out arrow on the plan');
  assert.equal(fitting('basket')!.opens, undefined);
});
