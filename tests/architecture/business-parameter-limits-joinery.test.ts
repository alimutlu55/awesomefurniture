import { catalogFromSource } from '../../src/setup/domain/catalog-source';
import { studioContext } from '../../src/catalogue/domain/studio-context';
import { closedKitchen } from '../helpers/closed-kitchen';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { createDesignCommands } from '../../src/furniture/application/commands/design-commands';
import { createMakeCommands } from '../../src/build/application/commands/make-commands';
import { createSceneCommands } from '../../src/layout/application/commands/scene-commands';
import type { EditorScene } from '../../src/editing/application/projects/editor-scene';
import { parameterRange } from '../../src/furniture/domain/construction/parameters';
import { withHardwareVariant } from '../../src/catalogue/domain/hardware/piece-variants';
import { resolveFronts } from '../../src/furniture/domain/wardrobe/front-styles';
import { plinthOf, wardrobePanelThickness } from '../../src/furniture/domain/wardrobe/carcass';
import { deserializeBusinessProfile } from '../../src/setup/infrastructure/serialization/business-profile-codec';

/** B69 with joinery installed (own file: it installs a catalog for the whole process): its ranges bind a client's edits,
 * not only the stamp. Plinth 10–16 cm, fronts 1.8–2.6 cm, carcass 19–22 mm, reveal 2–4 mm. */
const profile = deserializeBusinessProfile(readFileSync(new URL('../fixtures/businesses/joinery.json', import.meta.url), 'utf8'));
const testCatalog = catalogFromSource({ business: 'joinery', profile, assets: '/businesses/joinery/' });
const testStudio = studioContext(testCatalog);
const catalog = studioContext(testCatalog);

const room = () => {
  const scene: EditorScene = { wardrobes: [], activeWardrobe: 0, nextWardrobeId: 1 }, said: string[] = [];
  return { scene, said, commands: createSceneCommands(() => scene, { report: message => { said.push(message); }, studioCtx: catalog }) };
};

test('joinery · the base unit\'s plinth keeps to 10–16 cm, named with the studio; on Sockel 120 to its 10–15 cm (B85)', () => {
  const { commands, said } = room();
  const base = commands.addKitchenUnit('base')!;
  // B85: joinery's units stand on Sockel 120, which winds from 10 to 15 cm, inside the studio's 10–16 cm.
  for (const value of [20, 16]) {
    assert.equal(commands.setKitchenConstruction('plinthHeight', value), false, String(value));
    assert.equal(said.at(-1), 'Choose 10–15 cm here: anything else cannot be built with Sockel 120.', String(value));
  }
  // On the platform's leg, which gives no height, the studio's own range speaks.
  base.state = withHardwareVariant(testStudio, base.state, 'leg', 'adjustable-leg');
  assert.equal(commands.setKitchenConstruction('plinthHeight', 20), false);
  assert.equal(said.at(-1), 'Atelier du Bois: Plinth height is 10–16 cm here.');
  assert.notEqual(plinthOf(base.state), 20);
  assert.equal(commands.setKitchenConstruction('plinthHeight', 14), true);
  assert.equal(plinthOf(base.state), 14);
});

test('joinery · front thickness keeps to 1.8–2.6 cm; beyond what the unit can be built with keeps today\'s words', () => {
  const { commands, said, scene } = room();
  commands.addKitchenUnit('base');
  const unit = () => scene.wardrobes.find(w => w.id === scene.activeWardrobe)!.state;
  // A new unit starts open: its door put on, as Fronts puts it on.
  unit().doors = 'hinged';
  // The platform's range on a raw base unit is 1.6–2.8 cm: joinery's own is inside it.
  assert.deepEqual([parameterRange(testStudio, closedKitchen('base', testStudio), 'frontThickness').min, parameterRange(testStudio, closedKitchen('base', testStudio), 'frontThickness').max], [1.6, 2.8]);
  for (const value of [2.8, 1.6]) {
    assert.equal(commands.setKitchenConstruction('frontThickness', value), false, String(value));
    assert.equal(said.at(-1), 'Atelier du Bois: Front thickness is 1.8–2.6 cm here.', String(value));
  }
  // Joinery's stamped unit with its door: its hinges hold its fronts to their 1.6–2.8 cm, as the raw unit's above (an open
  // plain unit has no hinges: 0.4–5 cm).
  // Beyond that, the command keeps today's words.
  assert.deepEqual([parameterRange(testStudio, unit(), 'frontThickness').min, parameterRange(testStudio, unit(), 'frontThickness').max], [1.6, 2.8]);
  assert.equal(commands.setKitchenConstruction('frontThickness', 5.1), false);
  // The words name what it cannot be built with: its hinge, as on the raw unit below.
  assert.equal(said.at(-1), 'Choose 1.8–2.6 cm here: anything else cannot be built with Thick-door hinge, 95°.');
  // A raw base unit's hinge (joinery's own thick-door hinge) holds up to 2.8 cm: 2.9 cannot be built with them, whatever the business allows.
  const raw = closedKitchen('base', testStudio), refusal = catalog.limits.refusal(testStudio, 'frontThickness', raw, 2.9);
  assert.equal(refusal?.reason, 'cannot-be-built');
  assert.match(refusal!.message, /^Choose 1\.8–2\.6 cm here: anything else cannot be built with .+\.$/);
  assert.equal(catalog.limits.refusal(testStudio, 'frontThickness', raw, 2.8)?.reason, 'not-offered');
});

test('joinery · an 18 mm carcass is refused on a wardrobe (joinery makes 19–22 mm)', () => {
  const { scene } = room();
  const wardrobe = createSceneCommands(() => scene, { studioCtx: catalog }).addCabinet()!;
  const said: string[] = [];
  const make = createMakeCommands(testStudio, () => scene, { materials: testStudio.offered('materials').map(entry => entry.item), checkpoint: () => {}, limits: catalog.limits, methods: catalog, report: message => { said.push(message); } });
  const before = wardrobePanelThickness(testStudio, wardrobe.state);
  assert.equal(make.setPanelThickness(wardrobe.id, { kind: 'wardrobe' }, 18), false);
  assert.deepEqual(said, ['Atelier du Bois: Panel thickness is 19–22 mm here.']);
  assert.equal(wardrobePanelThickness(testStudio, wardrobe.state), before);
});

test('joinery · the reveal keeps to 2–4 mm: 5 is refused, 3 taken', () => {
  const { scene } = room();
  const wardrobe = createSceneCommands(() => scene, { studioCtx: catalog }).addCabinet()!;
  wardrobe.state.doors = 'hinged';
  const said: string[] = [];
  const design = createDesignCommands(testStudio, () => wardrobe.state, { report: message => { said.push(message); } }, { fittings: undefined, items: catalog, limits: catalog.limits });
  assert.equal(design.setFrontReveal(5), false);
  assert.match(said.at(-1)!, /^Choose 2–4 mm here: anything else cannot be built\.$/);
  assert.equal(design.setFrontReveal(3), true);
  assert.equal(resolveFronts(testStudio, wardrobe.state).reveal, 3);
});
