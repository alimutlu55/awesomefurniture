import { PLATFORM_KNOWN } from '../helpers/platform-catalog';
import { closedKitchen } from '../helpers/closed-kitchen';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createEditorState } from '../../src/application/projects/editor-state';
import { projectToScene, sceneToProject } from '../../src/application/projects/editor-mapper';
import type { EditorScene, EditorState } from '../../src/application/projects/editor-scene';
import { createWardrobeGeometry } from '../../src/domain/geometry/wardrobe-geometry.js';
import { createProject } from '../../src/domain/project/project';
import { frontRevealOf } from '../../src/domain/wardrobe/front-values';
import { frontsProblems, resolveFronts, withFrontStyle } from '../../src/domain/wardrobe/front-styles';
import { doorFit } from '../../src/domain/wardrobe/door-layout';
import { constructionDetails } from '../../src/domain/drawings/construction-details';
import { placePieces } from '../../src/domain/drawings/room-pieces';
import { pieceBoards } from '../../src/domain/drawings/unit-detail';
import { makePiece } from '../../src/domain/make/make-parts';
import { createFrontCommands } from '../../src/application/commands/front-commands';
import { deserializeProject, serializeProject } from '../../src/infrastructure/serialization/project-codec';
import { createCabinetMaterials } from '../../src/presentation/viewport/cabinet-materials';
import { createFittingRenderer } from '../../src/presentation/viewport/fitting-renderer';
import { platformKnownItems } from '../../src/domain/catalog/known-items';
import { catalogPort } from '../../src/domain/catalog/catalog-port';
import { platformCatalog } from '../../src/domain/catalog/platform-catalog';
const platform = catalogPort(platformCatalog());

/** B49: the reveal round each front is the piece's own (front-values.ts), and every place that saves, draws or makes a
 * front reads it. A kitchen's reveal falls back to the hinge entry's 3 mm, a wardrobe's to 2 mm. */

const kitchen = (unit = 'base') => Object.assign(createEditorState(platform), closedKitchen(unit as never, PLATFORM_KNOWN)) as EditorState;
const scene = (state: EditorState): EditorScene =>
  ({ wardrobes: [{ id: 1, name: 'K', x: 0, y: 0, z: 0, angle: 0, state }], activeWardrobe: 1, nextWardrobeId: 2 });
const reload = (state: EditorState) =>
  projectToScene(deserializeProject(serializeProject(sceneToProject(createProject('p', 'P'), scene(state), PLATFORM_KNOWN), platformKnownItems()), platformKnownItems()), PLATFORM_KNOWN)!.wardrobes[0]!.state;
const M = (color: string, options?: THREE.MeshStandardMaterialParameters) => new THREE.MeshStandardMaterial({ color: new THREE.Color(color), ...options });

test('a kitchen at a 2 mm reveal saves and reloads at 2 mm (was 3 mm)', () => {
  const state = kitchen();
  state.fronts = { reveal: 2 };
  assert.equal(frontRevealOf(state), .2);
  assert.equal(frontRevealOf(reload(state)), .2);
  assert.equal(reload(kitchen()).fronts, undefined, 'a kitchen at its own 3 mm still saves no fronts');
  const wardrobe = createEditorState(platform);
  wardrobe.fronts = { reveal: 2 };
  assert.equal(reload(wardrobe).fronts, undefined, 'a wardrobe at its own 2 mm still saves no fronts');
  wardrobe.fronts = { reveal: 3 };
  assert.equal(reload(wardrobe).fronts?.reveal, 3);
});

test('a front style alone writes no reveal (a kitchen kept its 3 mm)', () => {
  const shaker = withFrontStyle(kitchen(), 'shaker', PLATFORM_KNOWN);
  assert.equal(shaker.fronts?.style, 'shaker');
  assert.equal(shaker.fronts?.reveal, undefined);
  assert.equal(frontRevealOf(shaker), .3);
  assert.equal(frontRevealOf(reload(shaker)), .3);
  const kept = kitchen();
  kept.fronts = { reveal: 4 };
  assert.equal(withFrontStyle(kept, 'shaker', PLATFORM_KNOWN).fronts?.reveal, 4, 'a saved reveal stays');
});

/** The widest front panel the 3D view draws for a kitchen base unit, by its fronts' material. */
function frontPanelWidth(state: EditorState) {
  const geometry = createWardrobeGeometry(() => state, PLATFORM_KNOWN), group = new THREE.Group(), widths: number[] = [];
  const materials = createCabinetMaterials({ M }, state, PLATFORM_KNOWN);
  const box = (w: number, h: number, d: number, x: number, y: number, z: number, material: THREE.Material, parent?: THREE.Object3D) => {
    if (material === materials.front) widths.push(w);
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
    mesh.position.set(x, y, z);
    (parent ?? group).add(mesh);
    return mesh;
  };
  const renderer = createFittingRenderer({ known: PLATFORM_KNOWN,
    resources: { M, wood: () => M('#d9c8b0'), shade: c => c },
    mp: materials.panel, md: materials.drawer, mf: materials.front, door: materials.door, mh: materials.hardware,
    h: state.h, d: state.d, box, geometry, group, getRenderDesign: () => state, garment: () => {},
  });
  geometry.computeLayout(0).forEach((pos, j) => renderer.mod(state.secs[0]![j]!, 0, pos.y0, pos.w));
  group.traverse(o => { if (o instanceof THREE.Mesh) o.geometry.dispose(); });
  return Math.max(...widths);
}

test('3D: a handleless kitchen base draws its fronts at the unit\'s 3 mm reveal (was 2 mm)', () => {
  // The fronts a kitchen base unit's fittings own (its drawers): its doors are the door system's, below.
  const drawers = () => Object.assign(createEditorState(platform), closedKitchen('base', PLATFORM_KNOWN, 'drawers')) as EditorState;
  const plain = drawers(), handleless = drawers();
  handleless.materials = { ...handleless.materials!, handleFinish: 'handleless_tip_on' };
  assert.ok(Math.abs(frontPanelWidth(plain) - 59.7) < 1e-9, `with handles: ${frontPanelWidth(plain)}`);
  assert.ok(Math.abs(frontPanelWidth(handleless) - 59.7) < 1e-9, `handleless: ${frontPanelWidth(handleless)}`);
});

const input = (...designs: EditorState[]) =>
  ({ pieces: designs.map((design, i) => ({ id: i + 1, name: 'K' + (i + 1), x: i * 60, y: 0, z: 0, angle: 0, design })) });

test('a default kitchen base: doorFit, Make\'s hinges and the drawings all read its 3 mm reveal (Make read 2 mm)', () => {
  const unit = kitchen();
  assert.equal(resolveFronts(unit, PLATFORM_KNOWN).reveal, 3);
  assert.equal(doorFit(unit, PLATFORM_KNOWN).reveal, .3);
  const make = makePiece(input(unit), 1, PLATFORM_KNOWN)!;
  const hinges = make.motions.flatMap(m => m?.kind === 'swing' && m.hinge ? [m.hinge.revealMm] : []);
  assert.ok(hinges.length > 0);
  for (const mm of hinges) assert.ok(Math.abs(mm - 3) < 1e-9, `hinge revealMm ${mm}`);
  const placed = placePieces(input(unit), PLATFORM_KNOWN), fronts = pieceBoards(placed[0]!, PLATFORM_KNOWN, placed).filter(b => b.stock === 'front' || b.stock === 'door');
  assert.deepEqual(fronts.map(b => [+(b.x1 - b.x0).toFixed(2), +(b.y1 - b.y0).toFixed(2)]), [[59.7, 77.7]]);
  assert.equal(resolveFronts(createEditorState(platform), PLATFORM_KNOWN).reveal, 2, 'a wardrobe keeps 2 mm');
});

test('D1 names the units\' reveal and is drawn once for each; D2 and D3 name it only when the kitchens differ', () => {
  const titles = (...designs: EditorState[]) => constructionDetails(placePieces(input(...designs), PLATFORM_KNOWN), PLATFORM_KNOWN).flat().map(v => v.title);
  const plain = kitchen(), tight = kitchen();
  tight.fronts = { reveal: 2 };
  const one = titles(plain);
  assert.deepEqual(one.filter(t => t.startsWith('D1')), ['D1 Fronts at a joint · 18mm front · 3 mm reveal']);
  assert.ok(one.filter(t => /^D[23]/.test(t)).every(t => !t.includes('reveal')), one.join(' | '));
  const two = titles(plain, tight);
  assert.deepEqual(two.filter(t => t.startsWith('D1')), ['D1 Fronts at a joint · 18mm front · 3 mm reveal', 'D1 Fronts at a joint · 18mm front · 2 mm reveal']);
  assert.ok(two.filter(t => t.startsWith('D2')).length === 2 && two.filter(t => t.startsWith('D2')).every(t => / mm reveal$/.test(t)), two.join(' | '));
});

test('the reveal\'s range: fronts that ask for another are refused, as before', () => {
  assert.deepEqual(frontsProblems({ reveal: 5 }, undefined, platformKnownItems()), ['A reveal of 5 mm is not offered: use 2, 3, 4 mm.']);
  assert.deepEqual(frontsProblems({ reveal: 4 }, undefined, platformKnownItems()), []);
  const state = createEditorState(platform), commands = createFrontCommands({ known: PLATFORM_KNOWN, getDesign: () => state, widths: () => [state.w - 3.6], run: (fn: () => void) => fn(), items: platform, limits: platform.limits });
  assert.equal(commands.setFrontReveal(5), false);
  assert.ok(commands.setFrontReveal(3));
  assert.equal(state.fronts?.reveal, 3);
});
