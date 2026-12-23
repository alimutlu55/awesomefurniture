import { PLATFORM_STUDIO } from '../helpers/platform-catalog';
import { fittingFit } from '../../src/furniture/domain/fitting-fit';
import { test } from 'node:test';
import { PLATFORM_OFFER } from './platform-offer';
import assert from 'node:assert/strict';
import { FITTINGS, hasTrait, type FittingDef } from '../../src/design/domain/wardrobe/fittings';
import { createKitchenDesign, kitchenInside, KITCHEN_PRESETS } from '../../src/furniture/domain/kitchen/kitchen-design';
import { kitchenUnit, type KitchenUnitKey } from '../../src/design/domain/kitchen/kitchen-units';
import { kitchenFitHeight, smallestFront, takesWholeFront } from '../../src/furniture/domain/kitchen/kitchen-fit';
import { createSceneCommands } from '../../src/layout/application/commands/scene-commands';
import { createDesignCommands } from '../../src/planner/application/commands/design-commands';
import { createWardrobeGeometry } from '../../src/furniture/domain/geometry/wardrobe-geometry.js';
import { createAddSuggestions } from '../../src/editor/presentation/add-suggestions.js';
import { PANEL } from '../fixtures/platform-carcass';
import { nothingChosen, type EditorCabinet, type EditorScene } from '../../src/editing/application/projects/editor-scene';
import type { ItemKind } from '../../src/design/domain/wardrobe/wardrobe';
import { studioContext } from '../../src/catalogue/domain/studio-context';
import { platformCatalog } from '../../src/setup/domain/platform-catalog';
import { worked } from '../helpers/worked';
const platformPort = studioContext(platformCatalog());

/**
 * A kitchen unit is closed by its fronts from its bottom board to its top board (furniture/domain/kitchen/kitchen-fit.ts):
 * whatever Add item puts in it, no strip of open carcass is left that nothing could fill, whole fronts take the
 * whole unit, and appliances and pull-outs go only in the cabinet widths they are made for.
 */
const kitchenDefs = (FITTINGS as readonly FittingDef[]).filter(f => f.kitchen);
const madeWidth = (def: FittingDef) => Math.min(def.fits.maxWidth ?? 56.4, Math.max(def.fits.minWidth, 56.4));

function unitScene(unitKey: KitchenUnitKey, w: number, h?: number) {
  // The plain unit: it starts empty, ready for Add item.
  const design = createKitchenDesign(PLATFORM_STUDIO, unitKey, unitKey);
  const state = { ...design, w, h: h ?? design.h };
  const cabinet: EditorCabinet = { id: 1, name: 'U1', x: 0, y: kitchenUnit(unitKey).elevation, z: 0, angle: 0, state, chosen: nothingChosen() };
  const scene: EditorScene = { wardrobes: [cabinet], activeWardrobe: 1, nextWardrobeId: 2 };
  const reports: string[] = [];
  const scenes = createSceneCommands(() => scene, { studioCtx: platformPort, report: m => reports.push(m) });
  const commands = { design: createDesignCommands(PLATFORM_STUDIO, worked(() => state), { report: m => reports.push(m) }, { fittings: undefined, items: platformPort, limits: platformPort.limits }), setCabinetSize: scenes.setCabinetSize };
  return { state, commands, reports, inside: () => kitchenInside(state.h, unitKey) };
}
const filled = (state: { secs: { h: number }[][] }) => Math.round(state.secs[0]!.reduce((s, it) => s + it.h, 0) * 100) / 100;

test('kitchen fit · every fitting added to an empty unit leaves no strip too low for another front', () => {
  // Add's Shelf in a kitchen unit is a loose shelf board, not the open shelf fitting (divider-commands.ts addShelfBoard).
  const shelf = unitScene('base', 60);
  shelf.commands.design.addMod('shelf');
  assert.deepEqual([shelf.state.secs[0]!.length, shelf.state.dividers.map(d => d.orientation)], [0, ['horizontal']], 'Shelf: one shelf board');
  for (const def of kitchenDefs.filter(f => !hasTrait(f.key, 'openShelf'))) {
    for (const unitKey of (['base', 'upper', 'tall'] as const).filter(u => fittingFit(PLATFORM_STUDIO, { ...createKitchenDesign(PLATFORM_STUDIO, u), w: madeWidth(def) + 2 * PANEL }, def.key).ok)) {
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

test('kitchen fit · a cargo or corner pull-out in a base unit fills its front, with nothing left open', () => {
  for (const [kind, w] of [['cargo', 30], ['corner', 100], ['dishwasher', 60], ['sink', 80]] as const) {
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
  // Higher up, a tall unit stacks them: a drawer over a fridge.
  const { state, commands } = unitScene('tall', 60);
  commands.design.addMod('fridge'); commands.design.addMod('drawer');
  assert.deepEqual(state.secs[0]!.map(it => it.k), ['fridge', 'drawer']);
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
    const design = createKitchenDesign(PLATFORM_STUDIO, p.unit, p.key), bay = design.w - 2 * PANEL;
    for (const it of design.secs[0]!) {
      const def = kitchenDefs.find(f => f.key === it.k)!;
      assert.ok(bay <= (def.fits.maxWidth ?? Infinity) + .01, `${p.key}: ${it.k} is made for its ${design.w} cm preset`);
    }
  }
});

test('kitchen fit · Add fitting offers what goes inside the unit, and leaves out what never can rather than greying it', () => {
  const cards = (unitKey: KitchenUnitKey, w: number) => {
    const { state } = unitScene(unitKey, w);
    const geometry = createWardrobeGeometry(PLATFORM_STUDIO, () => state as never, () => 0);
    return createAddSuggestions(PLATFORM_STUDIO, worked(() => state as never), geometry as never, PLATFORM_OFFER.offersFitting).addSuggestions().list.map(x => x.k);
  };
  assert.deepEqual(cards('base', 60), ['drawer', 'bins', 'basket', 'shelf', 'divider'], 'an empty base unit: drawers, waste bins, a basket, a shelf board, a divider');
  assert.deepEqual(cards('upper', 60), ['shelf', 'divider'], 'a wall unit: no pull-out above reach');
  assert.ok(cards('tall', 60).includes('pantry'), 'a tall unit takes a pantry pull-out');
  assert.ok(!cards('base', 60).includes('corner'), 'a corner pull-out only where it fits');
  // An appliance is the cabinet chosen (an oven housing, a dishwasher), a flap or cover a front: never added inside.
  for (const k of ['oven', 'dishwasher', 'fridge', 'sink', 'hob', 'flap', 'cover', 'short']) for (const unit of ['base', 'upper', 'tall'] as const)
    assert.ok(!cards(unit, 60).includes(k), `${k} is not added inside a ${unit} unit`);
});

test('kitchen fit · resizing a unit keeps its fronts closed and an appliance housing no wider than the appliance', () => {
  const { state, commands, inside } = unitScene('base', 60);
  commands.design.addMod('drawer'); commands.design.addMod('drawer'); commands.design.addMod('drawer');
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
  assert.equal(kitchenFitHeight({ unit: 'base' }, 'drawer', 74.4), 28, 'a drawer keeps its height under open space');
  assert.equal(kitchenFitHeight({ unit: 'tall' }, 'oven', 120), 60, 'an oven stays 60 cm');
  assert.equal(kitchenFitHeight({ unit: 'base' }, 'dishwasher', 74.4), 74.4);
});

test('kitchen fit · each fitting\'s heights are the piece\'s own (B50)', async () => {
  const { parameter } = await import('../../src/furniture/domain/construction/parameters');
  const { createKitchenCover } = await import('../../src/furniture/domain/kitchen/kitchen-design');
  const heights = (fittingHeightsMm: object) => ({ construction: { fittingHeightsMm } });
  assert.equal(smallestFront({ unit: 'base' }), 10);
  assert.equal(smallestFront({ unit: 'tall' }), 10);
  assert.equal(smallestFront({ unit: 'tall', ...heights({ drawer: { min: 120 } }) }), 12);
  assert.equal(smallestFront({ unit: 'base', ...heights({ drawer: { min: 120 } }) }), 10, 'the hob (an appliance) keeps its entry');
  assert.equal(kitchenFitHeight({ unit: 'base', ...heights({ drawer: { min: 120, max: 180 } }) }, 'drawer', 74.4), 18);
  assert.equal(kitchenFitHeight({ unit: 'base', ...heights({ drawer: { min: 230, max: 250 } }) }, 'drawer', 74.4), 25, 'its usual 28 cm held to its highest');
  assert.equal(kitchenFitHeight({ unit: 'base', ...heights({ cargo: { max: 600 } }) }, 'cargo', 74.4), 60, 'a whole front stops at its highest');
  // An appliance has no heights of the piece's own: its entry's (fittings.ts hasHeightSettings).
  assert.equal(kitchenFitHeight({ unit: 'base', ...heights({ dishwasher: { max: 600 } }) }, 'dishwasher', 74.4), 74.4, 'an appliance keeps its entry');
  assert.equal(kitchenFitHeight({ unit: 'base', ...heights({ drawer: { max: 120 } }) }, 'drawer', 74.4), 12);
  // The highest grows no front past it when the leftover is too low for another (drawers 18–20 over 30 cm).
  assert.equal(kitchenFitHeight({ unit: 'base', ...heights({ drawer: { min: 180, max: 200 } }) }, 'drawer', 30), 20);
  // A filler cover matches its unit's inside, within the piece's own cover heights.
  const base = createKitchenDesign(PLATFORM_STUDIO, 'base');
  assert.equal(createKitchenCover(PLATFORM_STUDIO, base, 10).secs[0]![0]!.h, 74.4);
  assert.equal(createKitchenCover(PLATFORM_STUDIO, { ...base, ...heights({ cover: { max: 600 } }) } as never, 10).secs[0]![0]!.h, 60);
  // A thicker carcass refits the unit's fronts only within the piece's own heights.
  const carcass = parameter('carcassThickness'), cargo = createKitchenDesign(PLATFORM_STUDIO, 'base', 'cargo');
  assert.equal(carcass.assign!(cargo, 22, PLATFORM_STUDIO)!.secs[0]![0]!.h, 73.6);
  assert.equal(carcass.assign!({ ...cargo, ...heights({ cargo: { min: 740 } }) } as never, 22, PLATFORM_STUDIO), null);
  assert.equal(carcass.assign!({ ...cargo, ...heights({ cargo: { min: 740 } }) } as never, 19, PLATFORM_STUDIO)!.secs[0]![0]!.h, 74.2);
});

