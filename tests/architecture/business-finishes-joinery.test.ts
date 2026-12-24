import { madeIn } from '../../src/catalogue/domain/wardrobe/front-style-items';
import { catalogFromSource } from '../../src/setup/domain/catalog-source';
import { studioContext } from '../../src/catalogue/domain/studio-context';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import * as THREE from 'three';
import { createSceneCommands } from '../../src/layout/application/commands/scene-commands';
import type { EditorScene } from '../../src/editing/application/projects/editor-scene';
import type { ChoiceFieldDescriptor } from '../../src/catalogue/domain/construction/field-descriptors';
import { collection } from '../../src/setup/domain/collections';
import { hardwareList } from '../../src/build/domain/drawings/hardware-list';
import { materialSchedule } from '../../src/documents/domain/material-schedule';
import { placePieces } from '../../src/layout/domain/room-pieces';
import { CATEGORY_PHYSICS } from '../../src/catalogue/domain/materials/decor-factory';
import { getDecor } from '../../src/catalogue/domain/materials/decor-catalog';
import { matchesMaterialFilter } from '../../src/catalogue/domain/materials/material-browser';
import { frontStyle } from '../../src/furniture/domain/wardrobe/front-styles';
import { deserializeBusinessProfile } from '../../src/setup/infrastructure/serialization/business-profile-codec';
import { createHandlesPanel } from '../../src/furniture/presentation/handles-panel';
import { createCabinetMaterials } from '../../src/view-3d/presentation/cabinet-materials';
import { alone } from './rule-fixtures';

/** B82 under the installed joinery catalog: its own handle finish (Smoked bronze, its wardrobes' default), its own family
 * (Oiled wood, based on real wood veneer) and a walnut entered in it. Its own file: it installs a catalog. */
const profile = deserializeBusinessProfile(readFileSync(new URL('../fixtures/businesses/joinery.json', import.meta.url), 'utf8'));
const testCatalog = catalogFromSource({ business: 'joinery', profile, assets: 'https://assets.example/joinery/' });
const testStudio = studioContext(testCatalog);
const port = studioContext(testCatalog);
const BRONZE = 'b:joinery:smoked-bronze', OILED = 'b:joinery:oiled-wood', WALNUT = 'b:joinery:walnut';

function newWardrobe() {
  const scene: EditorScene = { wardrobes: [], activeWardrobe: 0, nextWardrobeId: 1 };
  const wardrobe = createSceneCommands(() => scene, { studioCtx: port }).addCabinet();
  assert.ok(wardrobe);
  wardrobe.state.doors = 'hinged';
  return wardrobe.state;
}

test('joinery · a new wardrobe takes Smoked bronze; Fronts shows it by its name in the colour row', () => {
  const design = newWardrobe();
  assert.equal(design.materials?.handleFinish, BRONZE);
  const panel = { className: '', innerHTML: '', querySelector: () => ({ children: [] }), querySelectorAll: () => [] };
  createHandlesPanel({ createElement: () => panel } as unknown as Document, { studioCtx: port, handleFinish() {}, handle() {}, accessory() {}, pieces: () => 1 });
  const row = panel.innerHTML.slice(panel.innerHTML.indexOf('data-row="colour"'), panel.innerHTML.indexOf('data-row="size"'));
  assert.ok(row.includes(`data-handle-finish="${BRONZE}" aria-label="Smoked bronze"><i style="background:#5b4a3a" aria-hidden="true"></i><span>Smoked bronze</span>`), row);
});

test('joinery · Smoked bronze renders in its colour, at a satin sheen', () => {
  const M = (color: string, options?: THREE.MeshStandardMaterialParameters) => new THREE.MeshStandardMaterial({ color: new THREE.Color(color), ...options });
  const hardware = createCabinetMaterials(testStudio, { M }, newWardrobe()).hardware as THREE.MeshStandardMaterial;
  assert.equal('#' + hardware.color.getHexString(), '#5b4a3a');
  assert.deepEqual([hardware.metalness, hardware.roughness], [.8, .4]);
});

test('joinery · the hardware list and the material schedule name Smoked bronze', () => {
  const input = alone(newWardrobe());
  const handles = hardwareList(testStudio, placePieces(testStudio, input)).flatMap(t => t.rows).filter(r => r[0] === 'Handle');
  assert.ok(handles.length > 0, 'the wardrobe has handles');
  for (const row of handles) assert.match(row[1]!, /^Atelier Oak Bar · ADB-HB01 \d+ mm · smoked bronze \(ADB-SB\)$/);
  const spec = materialSchedule(testStudio, placePieces(testStudio, input)).flatMap(t => t.rows).find(r => r[1] === 'Hardware Spec');
  assert.match(spec?.[2] ?? '', /^smoked bronze \(ADB-SB\) pulls;/);
});

test('joinery · Oiled wood is offered as a family; its walnut is made as real wood veneer', () => {
  assert.ok(port.offered('material-families').some(e => e.id === OILED && e.label === 'Oiled wood'));
  const category = collection('materials').ownItem!.fields.find(f => f.key === 'category') as ChoiceFieldDescriptor;
  assert.deepEqual(category.from, { collection: 'material-families' });
  const walnut = getDecor(testStudio, WALNUT);
  assert.deepEqual([walnut.category, walnut.family], ['natural_veneer', OILED]);
  assert.equal(walnut.pbr.roughness, CATEGORY_PHYSICS.natural_veneer.roughness);
  assert.ok(matchesMaterialFilter(walnut, 'veneer'));
  // The joinery's styles name real wood veneer: they are made in the walnut through its base family.
  assert.ok(madeIn(frontStyle(testStudio, 'b:joinery:slatted-oak')!, walnut));
});
