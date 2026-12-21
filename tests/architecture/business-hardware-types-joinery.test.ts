import { catalogFromSource } from '../../src/domain/catalog/catalog-source';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { createSceneCommands } from '../../src/application/commands/scene-commands';
import type { EditorScene } from '../../src/application/projects/editor-scene';
import { createEditorMapper } from '../../src/application/projects/editor-mapper';
import { catalogPort } from '../../src/domain/catalog/catalog-port';
import { studioContext } from '../../src/domain/catalog/studio-context';
import { parameterRange } from '../../src/domain/construction/parameters';
import { hardwareList } from '../../src/domain/drawings/hardware-list';
import { placePieces } from '../../src/domain/drawings/room-pieces';
import { LEG_ENTRY } from '../../src/domain/hardware/hardware-registry';
import { pieceVariant, withHardwareVariant } from '../../src/domain/hardware/piece-variants';
import { makePiece } from '../../src/domain/make/make-parts';
import { createProject } from '../../src/domain/project/project';
import { deserializeBusinessProfile } from '../../src/infrastructure/serialization/business-profile-codec';
import { createProjectCodec } from '../../src/infrastructure/serialization/project-codec';
import { createMakePanelTabs } from '../../src/presentation/make/make-panel-tabs';
import { alone } from './rule-fixtures';

/** B48 with joinery installed (own file: it installs a catalog for the whole process): its own leg, Sockel 120 (18–22 mm
 * boards), is the kitchen's default and, since B28 puts joinery's wardrobes on legs, the wardrobe's; the platform leg stays
 * offered. */
const profile = deserializeBusinessProfile(readFileSync(new URL('../fixtures/businesses/joinery.json', import.meta.url), 'utf8'));
const testCatalog = catalogFromSource({ business: 'joinery', profile, assets: '/businesses/joinery/' });
const testKnown = studioContext(testCatalog);
const { hardwareDisplay } = createMakePanelTabs({ studioCtx: testKnown });
const catalog = catalogPort(testCatalog);

function newBaseUnit() {
  const scene: EditorScene = { wardrobes: [], activeWardrobe: 0, nextWardrobeId: 1 };
  const base = createSceneCommands(() => scene, { studioCtx: catalog }).addKitchenUnit('base');
  assert.ok(base);
  return { scene, design: base.state };
}

test('joinery · a new kitchen base unit stands on Sockel 120, saved as the piece\'s choice', () => {
  const { design } = newBaseUnit();
  assert.equal(design.construction?.hardware?.leg, 'b:joinery:sockel-120');
  assert.equal(pieceVariant(testKnown, design, LEG_ENTRY).name, 'Sockel 120');
  assert.deepEqual(catalog.offered('legs').map(entry => entry.id), ['adjustable-leg', 'b:joinery:sockel-120']);
  // Choosing the platform leg again removes the saved choice; choosing Sockel 120 again saves it.
  const platform = withHardwareVariant(testKnown, design, 'leg', 'adjustable-leg');
  assert.equal(platform.construction?.hardware, undefined);
  assert.equal(withHardwareVariant(testKnown, platform, 'leg', 'b:joinery:sockel-120').construction?.hardware?.leg, 'b:joinery:sockel-120');
  assert.equal(withHardwareVariant(testKnown, design, 'leg', 'b:joinery:sockel-120'), design);
});

test('joinery · Sockel 120 limits the carcass to 22 mm and names itself', () => {
  const { design } = newBaseUnit();
  const range = parameterRange(testKnown, design, 'carcassThickness');
  assert.equal(range.max, 22);
  assert.equal(range.limitedBy?.max, 'Sockel 120');
});

test('joinery · Make\'s buy list and the hardware list name Sockel 120 (SK120)', () => {
  const { design } = newBaseUnit();
  const input = alone(design), made = makePiece(testKnown, input, 1)!;
  const legs = made.buy.filter(line => line.kind === 'leg');
  assert.equal(legs.length, 1);
  assert.equal(legs[0]!.item, 'b:joinery:sockel-120');
  assert.equal(hardwareDisplay(legs[0]!).name, 'Sockel 120 · SK120');
  const rows = hardwareList(testKnown, placePieces(testKnown, input)).flatMap(table => table.rows);
  assert.ok(rows.some(row => row[0] === 'Sockel 120 · SK120'), JSON.stringify(rows));
  assert.ok(!rows.some(row => row[0] === LEG_ENTRY.display.listLine.label), 'no platform leg line');
});

test('joinery · the choice saves and reloads', () => {
  const { scene } = newBaseUnit();
  const known = studioContext(testCatalog);
  const { sceneToProject, projectToScene } = createEditorMapper({ studioCtx: known });
  const { serializeProject, deserializeProject } = createProjectCodec({ studioCtx: known });
  const json = serializeProject(sceneToProject(createProject('b48', 'B48'), scene));
  assert.match(json, /"hardware": \{\s*"leg": "b:joinery:sockel-120"\s*\}/);
  const reloaded = projectToScene(deserializeProject(json))!;
  assert.equal(reloaded.wardrobes[0]!.state.construction?.hardware?.leg, 'b:joinery:sockel-120');
});

test('joinery · a wardrobe stands on Sockel 120 legs (B28: joinery puts its wardrobes on legs)', () => {
  const scene: EditorScene = { wardrobes: [], activeWardrobe: 0, nextWardrobeId: 1 };
  const wardrobe = createSceneCommands(() => scene, { studioCtx: catalog }).addCabinet();
  assert.ok(wardrobe);
  assert.deepEqual(wardrobe.state.construction?.hardware, { leg: 'b:joinery:sockel-120' });
  assert.deepEqual(wardrobe.state.construction?.methods, { base: 'legs' });
  assert.equal(pieceVariant(testKnown, wardrobe.state, LEG_ENTRY).name, 'Sockel 120');
});
