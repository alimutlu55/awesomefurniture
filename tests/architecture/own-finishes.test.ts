import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { catalogFromSource } from '../../src/domain/catalog/catalog-source';
import { catalogPort } from '../../src/domain/catalog/catalog-port';
import { studioContext } from '../../src/domain/catalog/studio-context';
import { createEditorState } from '../../src/application/projects/editor-state';
import { createEditorMapper } from '../../src/application/projects/editor-mapper';
import type { EditorScene, EditorState } from '../../src/application/projects/editor-scene';
import { createProject } from '../../src/domain/project/project';
import { createProjectCodec } from '../../src/infrastructure/serialization/project-codec';
import { hardwareList } from '../../src/domain/drawings/hardware-list';
import { materialSchedule } from '../../src/domain/drawings/material-schedule';
import { placePieces } from '../../src/domain/drawings/room-pieces';
import { accessoryDescription, hardwareDescription, withAccessoryFinish, withHandleFinish } from '../../src/domain/materials/configured-materials';
import { findHandleFinish, handleLabel, resolveHandle } from '../../src/domain/wardrobe/handles';
import { createCabinetMaterials } from '../../src/presentation/viewport/cabinet-materials';
import { completeProfile } from '../helpers/complete-profile';

/** B82: a business's own handle and accessory finishes are known by their ids everywhere. Its own file: it installs a
 * catalog for the whole process. */
const testCatalog = catalogFromSource({ business: 'acme', profile: completeProfile({ collections: {
  'handle-finishes': { own: [{ id: 'bronze', name: 'Smoked bronze', code: 'SB-1', colour: '#4a3a2a', sheen: 'polished', frameColour: '#3a2e22' }] },
  'accessory-finishes': { own: [{ id: 'gunmetal', name: 'Gunmetal', code: 'GM-2', colour: '#53565a', sheen: 'matte' }] },
} }) } as never);
const testKnown = studioContext(testCatalog);
const BRONZE = 'b:acme:bronze', GUNMETAL = 'b:acme:gunmetal';
const port = catalogPort(testCatalog);

const wardrobe = (): EditorState => {
  const state = createEditorState(port);
  Object.assign(state, { w: 60, n: 1, doors: 'hinged', secs: [[], [], [], [], [], []] });
  return withAccessoryFinish(testKnown, withHandleFinish(testKnown, state, BRONZE)!, GUNMETAL)!;
};

test('own finishes are offered and known by their full ids', () => {
  assert.deepEqual(port.offered('handle-finishes').at(-1)?.id, BRONZE);
  assert.deepEqual(port.offered('accessory-finishes').at(-1)?.id, GUNMETAL);
  assert.equal(findHandleFinish(testKnown, BRONZE)?.name, 'Smoked bronze');
});

test('an own finish is accepted by withHandleFinish and withAccessoryFinish', () => {
  const state = wardrobe();
  assert.equal(state.materials!.handleFinish, BRONZE);
  assert.equal(state.materials!.internalAccessoryFinish, GUNMETAL);
});

test('an own finish is drawn in its colour and sheen, the sliding frame in its frame colour', () => {
  const M = (color: string, options?: THREE.MeshStandardMaterialParameters) => new THREE.MeshStandardMaterial({ color: new THREE.Color(color), ...options });
  const made = createCabinetMaterials(testKnown, { M }, wardrobe());
  const hardware = made.hardware as THREE.MeshStandardMaterial, accessory = made.accessory as THREE.MeshStandardMaterial;
  assert.equal('#' + hardware.color.getHexString(), '#4a3a2a');
  assert.ok(hardware.metalness > .9 && hardware.roughness < .2, 'polished');
  assert.equal('#' + accessory.color.getHexString(), '#53565a');
  assert.deepEqual([accessory.metalness, accessory.roughness], [.35, .75], 'matte');
  assert.equal(made.door.userData.frameColor, '#3a2e22');
});

test('an own finish is named by handleLabel, the hardware list and the material schedule', () => {
  const state = wardrobe();
  assert.match(handleLabel(testKnown, resolveHandle(testKnown, state.materials)), / · smoked bronze \(SB-1\)$/);
  const input = { pieces: [{ id: 1, name: 'W', x: 0, y: 0, z: 0, angle: 0, design: state }] };
  const handles = hardwareList(testKnown, placePieces(testKnown, input)).flatMap(t => t.rows).filter(r => r[0] === 'Handle');
  assert.ok(handles.length > 0 && handles.every(r => r[1]!.endsWith('· smoked bronze (SB-1)')), JSON.stringify(handles));
  const schedule = materialSchedule(testKnown, placePieces(testKnown, input)).flatMap(t => t.rows);
  assert.equal(schedule.find(r => r[1] === 'Hardware Spec')?.[2], hardwareDescription(testKnown, BRONZE));
  assert.equal(hardwareDescription(testKnown, BRONZE), 'smoked bronze (SB-1) pulls; preserve configured positions and orientation');
  assert.equal(schedule.find(r => r[1] === 'Internal accessories')?.[2], 'gunmetal (GM-2)');
  assert.equal(accessoryDescription(testKnown, GUNMETAL), 'gunmetal (GM-2)');
});

test('a design with own finishes saves and loads them', () => {
  const scene: EditorScene = { wardrobes: [{ id: 1, name: 'W', x: 0, y: 0, z: 0, angle: 0, state: wardrobe() }], activeWardrobe: 1, nextWardrobeId: 2 };
  const known = studioContext(testCatalog);
  const { sceneToProject, projectToScene } = createEditorMapper({ studioCtx: known });
  const { serializeProject, deserializeProject } = createProjectCodec({ studioCtx: known });
  const json = serializeProject(sceneToProject(createProject('p', 'P'), scene));
  const back = projectToScene(deserializeProject(json))!.wardrobes[0]!.state;
  assert.equal(back.materials!.handleFinish, BRONZE);
  assert.equal(back.materials!.internalAccessoryFinish, GUNMETAL);
});

test('Doors & handles shows the own finishes by their names, in their colours', async () => {
  const { createHandlesPanel } = await import('../../src/presentation/editor/handles-panel');
  const panel = { className: '', innerHTML: '', querySelector: () => ({}), querySelectorAll: () => [] };
  createHandlesPanel({ createElement: () => panel } as unknown as Document, { studioCtx: port, handleFinish() {}, handle() {}, accessory() {}, pieces: () => 1 });
  const colour = panel.innerHTML.slice(panel.innerHTML.indexOf('data-row="colour"'), panel.innerHTML.indexOf('data-row="size"'));
  assert.ok(colour.includes(`<button type="button" class="hp-dot" data-handle-finish="${BRONZE}" aria-label="Smoked bronze"><i style="background:#4a3a2a" aria-hidden="true"></i><span>Smoked bronze</span></button>`));
  assert.ok(panel.innerHTML.includes(`data-accessory-finish="${GUNMETAL}" aria-label="Gunmetal"><i style="background:#53565a"`));
});
