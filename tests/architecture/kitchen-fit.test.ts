import '../helpers/install-platform';
import { fittingFit } from '../../src/domain/furniture/fitting-fit';
import { test } from 'node:test';
import { PLATFORM_OFFER } from './platform-offer';
import assert from 'node:assert/strict';
import { FITTINGS, fitting, type FittingDef } from '../../src/domain/wardrobe/fittings';
import { createKitchenDesign, kitchenInside, KITCHEN_PRESETS } from '../../src/domain/kitchen/kitchen-design';
import { kitchenUnit, type KitchenUnitKey } from '../../src/domain/kitchen/kitchen-units';
import { kitchenFitHeight, smallestFront, takesWholeFront } from '../../src/domain/kitchen/kitchen-fit';
import { createSceneCommands } from '../../src/application/commands/scene-commands';
import { createDesignCommands } from '../../src/application/commands/design-commands';
import { createWardrobeGeometry } from '../../src/domain/geometry/wardrobe-geometry.js';
import { createAddSuggestions } from '../../src/presentation/editor/add-suggestions.js';
import { PANEL } from '../fixtures/platform-carcass';
import type { EditorCabinet, EditorScene } from '../../src/application/projects/editor-scene';
import type { ItemKind } from '../../src/domain/wardrobe/wardrobe';
import { catalogPort } from '../../src/domain/catalog/catalog-port';
import { platformCatalog } from '../../src/domain/catalog/platform-catalog';
const platformPort = catalogPort(platformCatalog());

/**
 * A kitchen unit is closed by its fronts from its bottom board to its top board (domain/kitchen/kitchen-fit.ts):
 * whatever Add item puts in it, no strip of open carcass is left that nothing could fill, whole fronts take the
 * whole unit, and appliances and pull-outs go only in the cabinet widths they are made for.
 */
const kitchenDefs = (FITTINGS as readonly FittingDef[]).filter(f => f.kitchen);
const madeWidth = (def: FittingDef) => Math.min(def.fits.maxWidth ?? 56.4, Math.max(def.fits.minWidth, 56.4));

function unitScene(unitKey: KitchenUnitKey, w: number, h?: number) {
  // The plain unit with its Shelves taken out: empty, ready for Add item (Shelves giving way is its own test below).
  const plain = createKitchenDesign(unitKey, unitKey), design = { ...plain, secs: plain.secs.map(() => []) as typeof plain.secs };
  const state = { ...design, w, h: h ?? design.h, sel: 0, item: -1, divider: -1, space: null, open: false };
  const cabinet: EditorCabinet = { id: 1, name: 'U1', x: 0, y: kitchenUnit(unitKey).elevation, z: 0, angle: 0, state };
  const scene: EditorScene = { wardrobes: [cabinet], activeWardrobe: 1, nextWardrobeId: 2 };
  const reports: string[] = [];
  const scenes = createSceneCommands(() => scene, { catalog: platformPort, report: m => reports.push(m) });
  const commands = { design: createDesignCommands(() => state, { report: m => reports.push(m) }, { fittings: undefined, items: platformPort, limits: platformPort.limits }), setCabinetSize: scenes.setCabinetSize };
  return { state, commands, reports, inside: () => kitchenInside(state.h, unitKey) };
}
const filled = (state: { secs: { h: number }[][] }) => Math.round(state.secs[0]!.reduce((s, it) => s + it.h, 0) * 100) / 100;

test('kitchen fit · every fitting added to an empty unit leaves no strip too low for another front', () => {
  for (const def of kitchenDefs) {
    for (const unitKey of (['base', 'upper', 'tall'] as const).filter(u => fittingFit({ ...createKitchenDesign(u), w: madeWidth(def) + 2 * PANEL }, def.key).ok)) {
      const width = madeWidth(def) + 2 * PANEL, { state, commands, inside } = unitScene(unitKey, width);
      commands.design.addMod(def.key as ItemKind);
      const items = state.secs[0]!;
      if (def.min > inside()) { assert.equal(items.length, 0, `${def.key} in ${unitKey}: refused when it cannot fit`); continue; }
      assert.equal(items.length, 1, `${def.key} in ${unitKey}: added`);
      const left = inside() - filled(state);
      assert.ok(left < .01 || left >= smallestFront({ unit: unitKey }) - .01,
        `${def.key} in a ${unitKey} unit leaves ${left.toFixed(2)} cm open, lower than any front (${smallestFront({ unit: unitKey })} cm)`);
      if (takesWholeFront(def.key, unitKey) && def.max >= inside()) assert.ok(left < .01, `${def.key}: a whole front fills the ${unitKey} unit`);
    }
  }
});

test('kitchen fit · a cupboard, cargo or corner pull-out in a base unit fills its front, with nothing left open', () => {
  for (const [kind, w] of [['cupboard', 60], ['cargo', 30], ['corner', 100], ['dishwasher', 60], ['sink', 80]] as const) {
    const { state, commands, inside } = unitScene('base', w);
    commands.design.addMod(kind);
    assert.equal(filled(state), inside(), `${kind} fills the ${inside()} cm inside of a ${w} cm base unit`);
  }
  // Drawers stack until the last closes the unit: no 3 cm strip above the top drawer.
  const { state, commands, inside } = unitScene('base', 60);
  for (const kind of ['drawer', 'drawer', 'drawer'] as const) commands.design.addMod(kind);
  assert.equal(filled(state), inside());
  assert.deepEqual(state.secs[0]!.map(it => it.k), ['drawer', 'drawer', 'drawer']);
});

test('kitchen fit · whole fronts go only into an empty base unit', () => {
  for (const kind of ['dishwasher', 'fridge', 'corner', 'cargo', 'sink'] as const) {
    const def = kitchenDefs.find(f => f.key === kind)!, w = madeWidth(def) + 2 * PANEL;
    const { state, commands, reports } = unitScene('base', w);
    commands.design.addMod('drawer');
    commands.design.addMod(kind);
    assert.deepEqual(state.secs[0]!.map(it => it.k), ['drawer'], `${kind} does not stack on a drawer`);
    assert.match(reports.at(-1)!, /takes the whole front/);
  }
  // Higher up, a tall unit stacks them: a fridge under a cupboard, a cargo under a cupboard.
  const { state, commands } = unitScene('tall', 60);
  commands.design.addMod('fridge'); commands.design.addMod('cupboard');
  assert.deepEqual(state.secs[0]!.map(it => it.k), ['fridge', 'cupboard']);
});

test('kitchen fit · appliances and mechanisms go only in the cabinet widths they are made for', () => {
  const refused = (kind: ItemKind, w: number) => {
    const { state, commands } = unitScene('base', w);
    commands.design.addMod(kind);
    return state.secs[0]!.length === 0;
  };
  assert.ok(refused('corner', 60), 'a corner pull-out needs a 90–120 cm blind corner unit');
  assert.ok(!refused('corner', 90) && !refused('corner', 120));
  assert.ok(refused('oven', 100), 'an oven goes in a 60 cm housing, not a 100 cm one');
  assert.ok(refused('dishwasher', 90) && !refused('dishwasher', 45) && !refused('dishwasher', 60), 'dishwashers are 45 or 60 cm');
  assert.ok(refused('cargo', 60) && !refused('cargo', 15) && !refused('cargo', 40), 'a base cargo pull-out is 15–50 cm');
  for (const p of KITCHEN_PRESETS) {
    const design = createKitchenDesign(p.unit, p.key), bay = design.w - 2 * PANEL;
    for (const it of design.secs[0]!) {
      const def = kitchenDefs.find(f => f.key === it.k)!;
      assert.ok(bay <= (def.fits.maxWidth ?? Infinity) + .01, `${p.key}: ${it.k} is made for its ${design.w} cm preset`);
    }
  }
});

test('kitchen fit · Add fitting offers what goes inside the unit, and leaves out what never can rather than greying it', () => {
  const cards = (unitKey: KitchenUnitKey, w: number) => {
    const { state } = unitScene(unitKey, w);
    const geometry = createWardrobeGeometry(() => state as never, () => 0);
    return createAddSuggestions(() => state as never, geometry as never, PLATFORM_OFFER.offersFitting).addSuggestions().list.map(x => x.k);
  };
  assert.deepEqual(cards('base', 60), ['drawer', 'cupboard', 'basket', 'divider'], 'an empty base unit: drawers, Shelves, a basket, a divider');
  assert.deepEqual(cards('upper', 60), ['cupboard', 'divider'], 'a wall unit: no pull-out above reach');
  assert.ok(cards('tall', 60).includes('pantry'), 'a tall unit takes a pantry pull-out');
  assert.ok(!cards('base', 60).includes('corner'), 'a corner pull-out only where it fits');
  // An appliance is the cabinet chosen (an oven housing, a dishwasher), a flap or cover a front: never added inside.
  for (const k of ['oven', 'dishwasher', 'fridge', 'sink', 'hob', 'flap', 'cover', 'short']) for (const unit of ['base', 'upper', 'tall'] as const)
    assert.ok(!cards(unit, 60).includes(k), `${k} is not added inside a ${unit} unit`);
});

test('kitchen fit · resizing a unit keeps its fronts closed and an appliance housing no wider than the appliance', () => {
  const { state, commands, inside } = unitScene('base', 60);
  commands.design.addMod('drawer'); commands.design.addMod('cupboard');
  assert.equal(filled(state), inside());
  commands.setCabinetSize('h', 95);
  assert.equal(filled(state), inside(), 'a taller unit: the top front grows with it');
  commands.setCabinetSize('h', 80);
  assert.equal(filled(state), inside(), 'a lower unit: the fronts shrink');
  const oven = unitScene('base', 60);
  oven.commands.design.addMod('oven');
  oven.commands.setCabinetSize('w', 90);
  assert.ok(oven.state.w <= 57 + 2 * PANEL + .01, `an oven housing stays an oven housing (${oven.state.w} cm)`);
  assert.match(oven.reports.at(-1)!, /Widest this cabinet can be/);
  // An open shelf the user left above a drawer stays open.
  const open = unitScene('base', 60);
  open.commands.design.addMod('drawer');
  open.commands.setCabinetSize('h', 95);
  assert.equal(open.state.secs[0]![0]!.h, kitchenFitHeight({ unit: 'base' }, 'drawer', 100), 'a drawer under open space keeps its height');
});

test('kitchen fit · a hob\'s drawer sits under the worktop, with pan drawers closing the unit below it', () => {
  const { state, commands, inside } = unitScene('base', 60);
  commands.design.addMod('hob');
  const hob = state.secs[0]![0]!;
  assert.equal(Math.round((hob.y! + hob.h) * 100) / 100, inside(), 'the hob drawer is at the top of the unit');
  commands.design.addMod('drawer'); commands.design.addMod('drawer');
  assert.deepEqual(state.secs[0]!.map(it => it.k), ['hob', 'drawer', 'drawer']);
  assert.equal(filled(state), inside(), 'the drawers below close the unit');
});

test('kitchen fit · smallest front and fit height come from the registry', () => {
  assert.equal(smallestFront({ unit: 'base' }), Math.min(...kitchenDefs.filter(f => f.fits.minDepth <= 58 && f.fits.stands !== 'hung').map(f => f.min)));
  assert.equal(kitchenFitHeight({ unit: 'base' }, 'cupboard', 74.4), 74.4, 'a 72 cm door closes a 74.4 cm unit');
  assert.equal(kitchenFitHeight({ unit: 'base' }, 'drawer', 74.4), 28, 'a drawer keeps its height under open space');
  assert.equal(kitchenFitHeight({ unit: 'tall' }, 'oven', 120), 60, 'an oven stays 60 cm');
  assert.equal(kitchenFitHeight({ unit: 'base' }, 'dishwasher', 74.4), 74.4);
});

test('kitchen fit · each fitting\'s heights are the piece\'s own (B50)', async () => {
  const { parameter } = await import('../../src/domain/construction/parameters');
  const { createKitchenCover } = await import('../../src/domain/kitchen/kitchen-design');
  const heights = (fittingHeightsMm: object) => ({ construction: { fittingHeightsMm } });
  assert.equal(smallestFront({ unit: 'base' }), 10);
  assert.equal(smallestFront({ unit: 'tall' }), 10);
  assert.equal(smallestFront({ unit: 'tall', ...heights({ drawer: { min: 120 } }) }), 12);
  assert.equal(smallestFront({ unit: 'base', ...heights({ drawer: { min: 120 } }) }), 10, 'the hob (an appliance) keeps its entry');
  assert.equal(kitchenFitHeight({ unit: 'base', ...heights({ drawer: { min: 120, max: 180 } }) }, 'drawer', 74.4), 18);
  assert.equal(kitchenFitHeight({ unit: 'base', ...heights({ drawer: { min: 230, max: 250 } }) }, 'drawer', 74.4), 25, 'its usual 28 cm held to its highest');
  assert.equal(kitchenFitHeight({ unit: 'base', ...heights({ cupboard: { max: 600 } }) }, 'cupboard', 74.4), 60, 'a whole front stops at its highest');
  assert.equal(kitchenFitHeight({ unit: 'base', ...heights({ drawer: { max: 120 } }) }, 'drawer', 74.4), 12);
  // The highest grows no front past it when the leftover is too low for another (drawers 18–20 over 30 cm).
  assert.equal(kitchenFitHeight({ unit: 'base', ...heights({ drawer: { min: 180, max: 200 } }) }, 'drawer', 30), 20);
  // A filler cover matches its unit's inside, within the piece's own cover heights.
  const base = createKitchenDesign('base');
  assert.equal(createKitchenCover(base, 10).secs[0]![0]!.h, 74.4);
  assert.equal(createKitchenCover({ ...base, ...heights({ cover: { max: 600 } }) } as never, 10).secs[0]![0]!.h, 60);
  // A thicker carcass refits the unit's fronts only within the piece's own heights.
  const carcass = parameter('carcassThickness');
  assert.equal(carcass.assign!(base, 22)!.secs[0]![0]!.h, 73.6);
  assert.equal(carcass.assign!({ ...base, ...heights({ cupboard: { min: 740 } }) } as never, 22), null);
  assert.equal(carcass.assign!({ ...base, ...heights({ cupboard: { min: 740 } }) } as never, 19)!.secs[0]![0]!.h, 74.2);
});

test('kitchen fit · Shelves give way to what is added: they shrink, or go below their lowest, never a limit moved', () => {
  // A wall unit is Shelves behind a door: a flap put in takes its usual height below the Shelves, which shrink.
  const wall = unitScene('upper', 60);
  wall.state.secs[0] = createKitchenDesign('upper').secs[0]!.map(it => ({ ...it }));
  const inside = wall.inside();
  wall.commands.design.addMod('flap');
  assert.deepEqual(wall.state.secs[0]!.map(it => it.k), ['flap', 'cupboard'], 'the flap below the Shelves');
  assert.equal(filled(wall.state), inside, 'the unit stays closed');
  assert.equal(wall.state.secs[0]![1]!.h, Math.round((inside - wall.state.secs[0]![0]!.h) * 100) / 100);
  // A base unit: drawers go in under the Shelves until the Shelves would be under their lowest, then the Shelves go.
  const base = unitScene('base', 60);
  base.state.secs[0] = createKitchenDesign('base').secs[0]!.map(it => ({ ...it }));
  base.commands.design.addMod('drawer');
  assert.deepEqual(base.state.secs[0]!.map(it => it.k), ['drawer', 'cupboard']);
  base.state.item = -1; base.commands.design.addMod('drawer');
  base.state.item = -1; base.commands.design.addMod('drawer');
  assert.ok(!base.state.secs[0]!.some(it => it.k === 'cupboard') || base.state.secs[0]!.find(it => it.k === 'cupboard')!.h >= fitting('cupboard')!.min,
    'Shelves never under their lowest height');
  assert.equal(filled(base.state), base.inside());
  // A whole front takes the place of Shelves that are all the unit holds.
  const dish = unitScene('base', 60);
  dish.state.secs[0] = createKitchenDesign('base').secs[0]!.map(it => ({ ...it }));
  dish.commands.design.addMod('dishwasher');
  assert.deepEqual(dish.state.secs[0]!.map(it => it.k), ['dishwasher']);
});

test('kitchen fit · a tap on the Shelves chooses their bay: the cards fit, Shelves give way and Add sits on their room', async () => {
  const { kitchenSuggestions } = await import('../../src/presentation/editor/kitchen-suggestions');
  const { givenRoom } = await import('../../src/domain/kitchen/kitchen-fit');
  const base = unitScene('base', 60), rules = createWardrobeGeometry(() => base.state);
  base.state.secs[0] = createKitchenDesign('base').secs[0]!.map(it => ({ ...it }));
  // A tap remembers where it was (scene-selection.js selectSpaceAt): here, on the Shelves, which leave no open space.
  const shelves = rules.computeLayout(0)[0]!;
  Object.assign(base.state, { space: { i: 0, x: (shelves.x0 + shelves.x1) / 2, y: (shelves.y0 + shelves.y1) / 2 } });
  assert.equal(rules.chosenSpace(0), null, 'a point on a fitting is no open space of its own');
  const cards = kitchenSuggestions(base.state, rules, PLATFORM_OFFER.offersFitting).list;
  for (const k of ['drawer', 'basket']) assert.ok(cards.find(c => c.k === k)?.fit, `${k} fits: the Shelves give way (${cards.find(c => c.k === k)?.hint})`);
  // The in-cabinet Add sits on the room the Shelves hold (cabinet-layout-renderer.js), none in a wardrobe.
  assert.deepEqual(givenRoom(base.state, 0, rules.computeLayout(0), 0), { x0: shelves.x0, x1: shelves.x1, y0: shelves.y0, y1: shelves.y1, w: shelves.x1 - shelves.x0, h: shelves.y1 - shelves.y0 });
  assert.equal(givenRoom({ ...base.state, product: undefined }, 0, rules.computeLayout(0), 0), null);
  base.commands.design.addMod('drawer');
  assert.deepEqual(base.state.secs[0]!.map(it => it.k), ['drawer', 'cupboard'], 'the drawer goes in where the Shelves gave way');
  assert.equal(filled(base.state), base.inside());
});

test('kitchen fit · a drawer dragged up into the Shelves\' room goes above them: the Shelves give way, as they do to Add', () => {
  const base = unitScene('base', 60), rules = createWardrobeGeometry(() => base.state);
  base.state.secs[0] = createKitchenDesign('base').secs[0]!.map(it => ({ ...it }));
  base.commands.design.addMod('drawer');
  assert.deepEqual(base.state.secs[0]!.map(it => it.k), ['drawer', 'cupboard'], 'the drawer under the Shelves');
  const shelves = rules.computeLayout(0)[1]!, drawer = base.state.secs[0]![0]!;
  // Dragged so its middle is high in the Shelves' room (section-local, from the interior floor, as the drag asks).
  type Plan = { valid: boolean; unchanged?: boolean; reason: string; secs?: { k: string }[][] };
  const plan = rules.planFreeMove({ i: 0, j: 0 }, 0, { x: 0, y: shelves.relY1 - drawer.h - 2 }, { free: true }) as Plan;
  assert.ok(plan.valid && !plan.unchanged, `the move is made (${plan.reason})`);
  assert.deepEqual(plan.secs![0]!.map(it => it.k), ['cupboard', 'drawer'], 'the drawer above the Shelves');
  // Dragged a little within its own place, it stays where it is.
  assert.ok((rules.planFreeMove({ i: 0, j: 0 }, 0, { x: 0, y: 1 }, { free: true }) as Plan).unchanged);
});
