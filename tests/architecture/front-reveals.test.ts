import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createEditorState } from '../../src/application/projects/editor-state';
import { projectToScene, sceneToProject } from '../../src/application/projects/editor-mapper';
import type { EditorScene, EditorState } from '../../src/application/projects/editor-scene';
import { createWardrobeGeometry } from '../../src/domain/geometry/wardrobe-geometry.js';
import { createKitchenDesign } from '../../src/domain/kitchen/kitchen-design';
import { createProject } from '../../src/domain/project/project';
import { frontRevealOf } from '../../src/domain/wardrobe/front-values';
import { withFrontStyle } from '../../src/domain/wardrobe/front-styles';
import { deserializeProject, serializeProject } from '../../src/infrastructure/serialization/project-codec';
import { createCabinetMaterials } from '../../src/presentation/viewport/cabinet-materials';
import { createFittingRenderer } from '../../src/presentation/viewport/fitting-renderer';

/** B49: the reveal round each front is the piece's own (front-values.ts), and every place that saves, draws or makes a
 * front reads it. A kitchen's reveal falls back to the hinge entry's 3 mm, a wardrobe's to 2 mm. */

const kitchen = (unit = 'base') => Object.assign(createEditorState(), createKitchenDesign(unit as never)) as EditorState;
const scene = (state: EditorState): EditorScene =>
  ({ wardrobes: [{ id: 1, name: 'K', x: 0, y: 0, z: 0, angle: 0, state }], activeWardrobe: 1, nextWardrobeId: 2 });
const reload = (state: EditorState) =>
  projectToScene(deserializeProject(serializeProject(sceneToProject(createProject('p', 'P'), scene(state)))))!.wardrobes[0]!.state;
const M = (color: string, options?: THREE.MeshStandardMaterialParameters) => new THREE.MeshStandardMaterial({ color: new THREE.Color(color), ...options });

test('a kitchen at a 2 mm reveal saves and reloads at 2 mm (was 3 mm)', () => {
  const state = kitchen();
  state.fronts = { reveal: 2 };
  assert.equal(frontRevealOf(state), .2);
  assert.equal(frontRevealOf(reload(state)), .2);
  assert.equal(reload(kitchen()).fronts, undefined, 'a kitchen at its own 3 mm still saves no fronts');
  const wardrobe = createEditorState();
  wardrobe.fronts = { reveal: 2 };
  assert.equal(reload(wardrobe).fronts, undefined, 'a wardrobe at its own 2 mm still saves no fronts');
  wardrobe.fronts = { reveal: 3 };
  assert.equal(reload(wardrobe).fronts?.reveal, 3);
});

test('a front style alone writes no reveal (a kitchen kept its 3 mm)', () => {
  const shaker = withFrontStyle(kitchen(), 'shaker');
  assert.equal(shaker.fronts?.style, 'shaker');
  assert.equal(shaker.fronts?.reveal, undefined);
  assert.equal(frontRevealOf(shaker), .3);
  assert.equal(frontRevealOf(reload(shaker)), .3);
  const kept = kitchen();
  kept.fronts = { reveal: 4 };
  assert.equal(withFrontStyle(kept, 'shaker').fronts?.reveal, 4, 'a saved reveal stays');
});

/** The widest front panel the 3D view draws for a kitchen base unit, by its fronts' material. */
function frontPanelWidth(state: EditorState) {
  const geometry = createWardrobeGeometry(() => state), group = new THREE.Group(), widths: number[] = [];
  const materials = createCabinetMaterials({ M }, state);
  const box = (w: number, h: number, d: number, x: number, y: number, z: number, material: THREE.Material, parent?: THREE.Object3D) => {
    if (material === materials.front) widths.push(w);
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
    mesh.position.set(x, y, z);
    (parent ?? group).add(mesh);
    return mesh;
  };
  const renderer = createFittingRenderer({
    resources: { M, wood: () => M('#d9c8b0'), shade: c => c },
    mp: materials.panel, md: materials.drawer, mf: materials.front, door: materials.door, mh: materials.hardware,
    h: state.h, d: state.d, box, geometry, group, getRenderDesign: () => state, garment: () => {},
  });
  geometry.computeLayout(0).forEach((pos, j) => renderer.mod(state.secs[0]![j]!, 0, pos.y0, pos.w));
  group.traverse(o => { if (o instanceof THREE.Mesh) o.geometry.dispose(); });
  return Math.max(...widths);
}

test('3D: a handleless kitchen base draws its fronts at the unit\'s 3 mm reveal (was 2 mm)', () => {
  const plain = kitchen(), handleless = kitchen();
  handleless.materials = { ...handleless.materials!, handleFinish: 'handleless_tip_on' };
  assert.ok(Math.abs(frontPanelWidth(plain) - 59.7) < 1e-9, `with handles: ${frontPanelWidth(plain)}`);
  assert.ok(Math.abs(frontPanelWidth(handleless) - 59.7) < 1e-9, `handleless: ${frontPanelWidth(handleless)}`);
});
