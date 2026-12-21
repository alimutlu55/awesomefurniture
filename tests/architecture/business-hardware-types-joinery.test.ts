import { catalogFromSource } from '../../src/domain/catalog/catalog-source';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { createSceneCommands } from '../../src/application/commands/scene-commands';
import type { EditorScene } from '../../src/application/projects/editor-scene';
import { projectToScene, sceneToProject } from '../../src/application/projects/editor-mapper';
import { catalogPort } from '../../src/domain/catalog/catalog-port';
import { knownItems } from '../../src/domain/catalog/known-items';
import { parameterRange } from '../../src/domain/construction/parameters';
import { hardwareList } from '../../src/domain/drawings/hardware-list';
import { placePieces } from '../../src/domain/drawings/room-pieces';
import { LEG_ENTRY } from '../../src/domain/hardware/hardware-registry';
import { pieceVariant, withHardwareVariant } from '../../src/domain/hardware/piece-variants';
import { makePiece } from '../../src/domain/make/make-parts';
import { createProject } from '../../src/domain/project/project';
import { deserializeBusinessProfile } from '../../src/infrastructure/serialization/business-profile-codec';
import { deserializeProject, serializeProject } from '../../src/infrastructure/serialization/project-codec';
import { hardwareDisplay } from '../../src/presentation/make/make-panel-tabs';
import { alone } from './rule-fixtures';

/** B48 with joinery installed (own file: it installs a catalog for the whole process): its own leg, Sockel 120 (18–22 mm
 * boards), is the kitchen's default and, since B28 puts joinery's wardrobes on legs, the wardrobe's; the platform leg stays
 * offered. */
const profile = deserializeBusinessProfile(readFileSync(new URL('../fixtures/businesses/joinery.json', import.meta.url), 'utf8'));
const testCatalog = catalogFromSource({ business: 'joinery', profile, assets: '/businesses/joinery/' });
const testKnown = knownItems(testCatalog);
const catalog = catalogPort(testCatalog);

function newBaseUnit() {
  const scene: EditorScene = { wardrobes: [], activeWardrobe: 0, nextWardrobeId: 1 };
  const base = createSceneCommands(() => scene, { catalog }).addKitchenUnit('base');
  assert.ok(base);
  return { scene, design: base.state };
}

test('joinery · a new kitchen base unit stands on Sockel 120, saved as the piece\'s choice', () => {
  const { design } = newBaseUnit();
  assert.equal(design.construction?.hardware?.leg, 'b:joinery:sockel-120');
  assert.equal(pieceVariant(design, LEG_ENTRY, testKnown).name, 'Sockel 120');
  assert.deepEqual(catalog.offered('legs').map(entry => entry.id), ['adjustable-leg', 'b:joinery:sockel-120']);
  // Choosing the platform leg again removes the saved choice; choosing Sockel 120 again saves it.
  const platform = withHardwareVariant(design, 'leg', 'adjustable-leg', testKnown);
  assert.equal(platform.construction?.hardware, undefined);
  assert.equal(withHardwareVariant(platform, 'leg', 'b:joinery:sockel-120', testKnown).construction?.hardware?.leg, 'b:joinery:sockel-120');
  assert.equal(withHardwareVariant(design, 'leg', 'b:joinery:sockel-120', testKnown), design);
});

test('joinery · Sockel 120 limits the carcass to 22 mm and names itself', () => {
  const { design } = newBaseUnit();
  const range = parameterRange(design, 'carcassThickness', testKnown);
  assert.equal(range.max, 22);
  assert.equal(range.limitedBy?.max, 'Sockel 120');
});

test('joinery · Make\'s buy list and the hardware list name Sockel 120 (SK120)', () => {
  const { design } = newBaseUnit();
  const input = alone(design), made = makePiece(input, 1, testKnown)!;
  const legs = made.buy.filter(line => line.kind === 'leg');
  assert.equal(legs.length, 1);
  assert.equal(legs[0]!.item, 'b:joinery:sockel-120');
  assert.equal(hardwareDisplay(legs[0]!, testKnown).name, 'Sockel 120 · SK120');
  const rows = hardwareList(placePieces(input, testKnown), testKnown).flatMap(table => table.rows);
  assert.ok(rows.some(row => row[0] === 'Sockel 120 · SK120'), JSON.stringify(rows));
  assert.ok(!rows.some(row => row[0] === LEG_ENTRY.display.listLine.label), 'no platform leg line');
});

test('joinery · the choice saves and reloads', () => {
  const { scene } = newBaseUnit();
  const known = knownItems(testCatalog);
  const json = serializeProject(sceneToProject(createProject('b48', 'B48'), scene, known), known);
  assert.match(json, /"hardware": \{\s*"leg": "b:joinery:sockel-120"\s*\}/);
  const reloaded = projectToScene(deserializeProject(json, known), known)!;
  assert.equal(reloaded.wardrobes[0]!.state.construction?.hardware?.leg, 'b:joinery:sockel-120');
});

test('joinery · a wardrobe stands on Sockel 120 legs (B28: joinery puts its wardrobes on legs)', () => {
  const scene: EditorScene = { wardrobes: [], activeWardrobe: 0, nextWardrobeId: 1 };
  const wardrobe = createSceneCommands(() => scene, { catalog }).addCabinet();
  assert.ok(wardrobe);
  assert.deepEqual(wardrobe.state.construction?.hardware, { leg: 'b:joinery:sockel-120' });
  assert.deepEqual(wardrobe.state.construction?.methods, { base: 'legs' });
  assert.equal(pieceVariant(wardrobe.state, LEG_ENTRY, testKnown).name, 'Sockel 120');
});
