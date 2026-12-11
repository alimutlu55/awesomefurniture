import '../helpers/install-platform';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createKitchenDesign } from '../../src/domain/kitchen/kitchen-design';
import { fullHeightFridgeHousing } from '../../src/domain/kitchen/kitchen-fronts';
import { frontRevealOf } from '../../src/domain/wardrobe/front-values';
import { interiorFloorOf } from '../../src/domain/wardrobe/carcass';
import { PANEL } from '../fixtures/platform-carcass';
import { piecefronts } from '../../src/domain/drawings/fronts';
import { pieceBoards } from '../../src/domain/drawings/unit-detail';
import { placePieces } from '../../src/domain/drawings/room-pieces';
import { createEditorState } from '../../src/application/projects/editor-state';
import { createSceneCommands } from '../../src/application/commands/scene-commands';
import type { EditorScene, EditorState } from '../../src/application/projects/editor-scene';
import { createKitchenFittingRenderer } from '../../src/presentation/viewport/kitchen-fitting-renderer';
import type { BoxBuilder } from '../../src/presentation/viewport/frame-geometry';
import { kitchenShelfSpan } from '../../src/domain/kitchen/kitchen-shelves';
import { catalogPort } from '../../src/domain/catalog/catalog-port';
import { platformCatalog } from '../../src/domain/catalog/platform-catalog';
const platformPort = catalogPort(platformCatalog());

const fridge = (preset = 'fridge') => Object.assign(createEditorState(platformPort), createKitchenDesign('tall', preset));
const sceneOf = (state: EditorState): EditorScene => ({
  wardrobes: [{ id: 1, name: 'Fridge housing', x: 0, y: 0, z: 0, angle: 0, state }], activeWardrobe: 1, nextWardrobeId: 2,
});

test('resizing either fridge housing keeps the fronts at its top in drawings and cutting data', () => {
  for (const preset of ['fridge', 'fridge-tall']) {
    const state = fridge(preset), scene = sceneOf(state), commands = createSceneCommands(() => scene, { catalog: platformPort });
    const applianceHeight = state.secs[0]![0]!.h;
    assert.equal(commands.setCabinetSize('w', 60.6), true);
    for (const h of [228.7, 254.4, 200]) {
      assert.equal(commands.setCabinetSize('h', h), true);
      assert.equal(fullHeightFridgeHousing(state), true);
      assert.equal(Math.max(...piecefronts(state).fronts.map(f => f.y1)), h);
      const pieces = placePieces({ pieces: [{ id: 1, name: 'Fridge', x: 0, y: 0, z: 0, angle: 0, design: state }] });
      const fronts = pieceBoards(pieces[0]!, pieces).filter(b => b.stock === 'front');
      assert.ok(Math.abs(Math.max(...fronts.map(f => f.y1)) - (h - frontRevealOf(state) / 2)) < .001);
      if (h > 215) assert.equal(state.secs[0]![0]!.h, applianceHeight, 'the appliance retains its own height');
    }
  }
});

test('the 3D fridge front follows the same housing top and reveal as its cutting data', () => {
  const state = fridge(); state.h = 254.4; state.w = 60.6;
  const group = new THREE.Group(), material = new THREE.MeshStandardMaterial(), panels: { h: number; y: number }[] = [];
  const box: BoxBuilder = (w, h, d, x, y, z, face, parent = group) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), face);
    mesh.position.set(x, y, z); parent.add(mesh);
    if (face === material) panels.push({ h, y });
    return mesh;
  };
  const renderer = createKitchenFittingRenderer({
    box, group, d: state.d, rearFace: .6, unit: state.unit, fridgeFrontToTop: fullHeightFridgeHousing(state), reveal: frontRevealOf(state),
    shelfSpan: (x0, x1) => kitchenShelfSpan(state, x0, x1),
    materials: { front: material, inside: material, M: color => new THREE.MeshStandardMaterial({ color }) },
  });
  renderer.kitchenFitting(state.secs[0]![0]!, 0, interiorFloorOf(state), state.w - 2 * PANEL,
    { bottom: interiorFloorOf(state), top: state.h - PANEL }, { left: -state.w / 2 + PANEL, right: state.w / 2 - PANEL });
  assert.equal(panels.length, 2);
  assert.ok(Math.abs(Math.max(...panels.map(p => p.y + p.h / 2)) - (state.h - frontRevealOf(state) / 2)) < .001);
  group.traverse(object => { if (object instanceof THREE.Mesh) object.geometry.dispose(); });
  material.dispose(); renderer.owned.forEach(m => m.dispose());
});

test('other fittings and deliberately separate fridge openings keep their own front heights', () => {
  const state = fridge();
  state.h = 254.4;
  state.secs[0]!.push({ k: 'cupboard', h: 39.4 });
  assert.equal(fullHeightFridgeHousing(state), false);
  assert.ok(piecefronts(state).fronts.some(f => f.y0 > 200), 'the upper cupboard keeps its own door');
  state.secs[0]!.pop(); state.secs[0]![0]!.y = 10;
  assert.equal(fullHeightFridgeHousing(state), false);
  delete state.secs[0]![0]!.y; state.secs[0]![0]!.w = 30;
  assert.equal(fullHeightFridgeHousing(state), false);
});

test('the plus grips copy a resized fridge and its chosen split on either side', () => {
  for (const side of [-1, 1] as const) {
    const state = fridge(); state.h = 254.4; state.w = 60.6; state.fridgeSplit = 70; state.fin = 'Graphite';
    const scene = sceneOf(state); let checkpoints = 0;
    const commands = createSceneCommands(() => scene, { catalog: platformPort, checkpoint: () => checkpoints++ });
    const copy = commands.extendKitchenRun(side)!;
    assert.ok(copy); assert.equal(checkpoints, 1);
    assert.deepEqual(copy.state.secs, state.secs);
    assert.notEqual(copy.state.secs, state.secs);
    assert.equal(copy.state.fridgeSplit, 70); assert.equal(copy.state.fin, 'Graphite');
    assert.deepEqual(piecefronts(copy.state).fronts, piecefronts(state).fronts);
    assert.ok(Math.abs(copy.x - side * state.w) < .001);
  }
});

test('a plus grip with too little room for the appliance preserves the scene and reports the problem', () => {
  const state = fridge(), scene = sceneOf(state), other = structuredClone(scene.wardrobes[0]!);
  other.id = 2; other.x = 105; scene.wardrobes.push(other); scene.nextWardrobeId = 3;
  const before = structuredClone(scene), messages: string[] = [];
  const commands = createSceneCommands(() => scene, { catalog: platformPort, report: text => messages.push(text), checkpoint: () => assert.fail('no undo step for a refused copy') });
  assert.equal(commands.extendKitchenRun(1), null);
  assert.deepEqual(scene, before);
  assert.match(messages[0]!, /identical appliance cabinet/);
});
