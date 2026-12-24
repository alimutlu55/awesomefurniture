import { test } from 'node:test';
import type { EditorDesign } from '../../src/design/domain/wardrobe/editor-design';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { catalogFromSource } from '../../src/setup/domain/catalog-source';
import { studioContext } from '../../src/catalogue/domain/studio-context';
import { createEditorState } from '../../src/furniture/application/projects/editor-state';
import { createEditorMapper } from '../../src/saving/application/editor-mapper';
import { nothingChosen, type EditorScene } from '../../src/editing/application/projects/editor-scene';
import { createProject } from '../../src/design/domain/project/project';
import { createProjectCodec } from '../../src/saving/infrastructure/serialization/project-codec';
import { hardwareList } from '../../src/build/domain/drawings/hardware-list';
import { materialSchedule } from '../../src/documents/domain/material-schedule';
import { placePieces } from '../../src/layout/domain/room-pieces';
import { accessoryDescription, hardwareDescription, withAccessoryFinish, withHandleFinish } from '../../src/catalogue/domain/materials/configured-materials';
import { findHandleFinish, handleLabel, resolveHandle } from '../../src/catalogue/domain/wardrobe/handles';
import { createCabinetMaterials } from '../../src/view-3d/presentation/cabinet-materials';
import { completeProfile } from '../helpers/complete-profile';

/** B82: a business's own handle and accessory finishes are known by their ids everywhere. Its own file: it installs a
 * catalog for the whole process. */
const testCatalog = catalogFromSource({ business: 'acme', profile: completeProfile({ collections: {
  'handle-finishes': { own: [{ id: 'bronze', name: 'Smoked bronze', code: 'SB-1', colour: '#4a3a2a', sheen: 'polished', frameColour: '#3a2e22' }] },
  'accessory-finishes': { own: [{ id: 'gunmetal', name: 'Gunmetal', code: 'GM-2', colour: '#53565a', sheen: 'matte' }] },
} }) } as never);
const testStudio = studioContext(testCatalog);
const BRONZE = 'b:acme:bronze', GUNMETAL = 'b:acme:gunmetal';
const port = studioContext(testCatalog);

const wardrobe = (): EditorDesign => {
  const state = createEditorState(port);
  Object.assign(state, { w: 60, n: 1, doors: 'hinged', secs: [[], [], [], [], [], []] });
  return withAccessoryFinish(testStudio, withHandleFinish(testStudio, state, BRONZE)!, GUNMETAL)!;
};

test('own finishes are offered and known by their full ids', () => {
  assert.deepEqual(port.offered('handle-finishes').at(-1)?.id, BRONZE);
  assert.deepEqual(port.offered('accessory-finishes').at(-1)?.id, GUNMETAL);
  assert.equal(findHandleFinish(testStudio, BRONZE)?.name, 'Smoked bronze');
});

test('an own finish is accepted by withHandleFinish and withAccessoryFinish', () => {
  const state = wardrobe();
  assert.equal(state.materials!.handleFinish, BRONZE);
  assert.equal(state.materials!.internalAccessoryFinish, GUNMETAL);
});

test('an own finish is drawn in its colour and sheen, the sliding frame in its frame colour', () => {
  const M = (color: string, options?: THREE.MeshStandardMaterialParameters) => new THREE.MeshStandardMaterial({ color: new THREE.Color(color), ...options });
  const made = createCabinetMaterials(testStudio, { M }, wardrobe());
  const hardware = made.hardware as THREE.MeshStandardMaterial, accessory = made.accessory as THREE.MeshStandardMaterial;
  assert.equal('#' + hardware.color.getHexString(), '#4a3a2a');
  assert.ok(hardware.metalness > .9 && hardware.roughness < .2, 'polished');
  assert.equal('#' + accessory.color.getHexString(), '#53565a');
  assert.deepEqual([accessory.metalness, accessory.roughness], [.35, .75], 'matte');
  assert.equal(made.door.userData.frameColor, '#3a2e22');
});

test('an own finish is named by handleLabel, the hardware list and the material schedule', () => {
  const state = wardrobe();
  assert.match(handleLabel(testStudio, resolveHandle(testStudio, state.materials)), / · smoked bronze \(SB-1\)$/);
  const input = { pieces: [{ id: 1, name: 'W', x: 0, y: 0, z: 0, angle: 0, design: state }] };
  const handles = hardwareList(testStudio, placePieces(testStudio, input)).flatMap(t => t.rows).filter(r => r[0] === 'Handle');
  assert.ok(handles.length > 0 && handles.every(r => r[1]!.endsWith('· smoked bronze (SB-1)')), JSON.stringify(handles));
  const schedule = materialSchedule(testStudio, placePieces(testStudio, input)).flatMap(t => t.rows);
  assert.equal(schedule.find(r => r[1] === 'Hardware Spec')?.[2], hardwareDescription(testStudio, BRONZE));
  assert.equal(hardwareDescription(testStudio, BRONZE), 'smoked bronze (SB-1) pulls; preserve configured positions and orientation');
  assert.equal(schedule.find(r => r[1] === 'Internal accessories')?.[2], 'gunmetal (GM-2)');
  assert.equal(accessoryDescription(testStudio, GUNMETAL), 'gunmetal (GM-2)');
});

test('a design with own finishes saves and loads them', () => {
  const scene: EditorScene = { wardrobes: [{ id: 1, name: 'W', x: 0, y: 0, z: 0, angle: 0, state: wardrobe(), chosen: nothingChosen() }], activeWardrobe: 1, nextWardrobeId: 2 };
  const known = studioContext(testCatalog);
  const { sceneToProject, projectToScene } = createEditorMapper({ studioCtx: known });
  const { serializeProject, deserializeProject } = createProjectCodec({ studioCtx: known });
  const json = serializeProject(sceneToProject(createProject('p', 'P'), scene));
  const back = projectToScene(deserializeProject(json))!.wardrobes[0]!.state;
  assert.equal(back.materials!.handleFinish, BRONZE);
  assert.equal(back.materials!.internalAccessoryFinish, GUNMETAL);
});

test('Fronts shows the own finishes by their names, in their colours', async () => {
  const { createHandlesPanel } = await import('../../src/furniture/presentation/handles-panel');
  const panel = { className: '', innerHTML: '', querySelector: () => ({ children: [] }), querySelectorAll: () => [] };
  createHandlesPanel({ createElement: () => panel } as unknown as Document, { studioCtx: port, handleFinish() {}, handle() {}, accessory() {}, pieces: () => 1 });
  const colour = panel.innerHTML.slice(panel.innerHTML.indexOf('data-row="colour"'), panel.innerHTML.indexOf('data-row="size"'));
  assert.ok(colour.includes(`<button type="button" class="hp-dot" data-handle-finish="${BRONZE}" aria-label="Smoked bronze"><i style="background:#4a3a2a" aria-hidden="true"></i><span>Smoked bronze</span></button>`));
  assert.ok(panel.innerHTML.includes(`data-accessory-finish="${GUNMETAL}" aria-label="Gunmetal"><i style="background:#53565a"`));
});
