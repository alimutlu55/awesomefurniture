import { pieceBoards } from '../../src/furniture/domain/boards/piece-boards';
import type { EditorDesign } from '../../src/design/domain/wardrobe/editor-design';
import { PLATFORM_STUDIO } from '../helpers/platform-catalog';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createKitchenDesign } from '../../src/furniture/domain/kitchen/kitchen-design';
import { fullHeightFridgeHousing } from '../../src/furniture/domain/kitchen/kitchen-fronts';
import { frontRevealOf } from '../../src/furniture/domain/wardrobe/front-values';
import { piecefronts } from '../../src/furniture/domain/drawings/fronts';
import { placePieces } from '../../src/layout/domain/room-pieces';
import { createEditorState } from '../../src/furniture/application/projects/editor-state';
import { createSceneCommands } from '../../src/layout/application/commands/scene-commands';
import { nothingChosen, type EditorScene } from '../../src/editing/application/projects/editor-scene';
import { createDoorRenderer } from '../../src/view-3d/presentation/door-renderer';
import { createWardrobeGeometry } from '../../src/furniture/domain/geometry/wardrobe-geometry.js';
import type { BoxBuilder } from '../../src/view-3d/presentation/frame-geometry';
import { studioContext } from '../../src/catalogue/domain/studio-context';
import { platformCatalog } from '../../src/setup/domain/platform-catalog';
const { renderCabinetDoors } = createDoorRenderer({ studioCtx: PLATFORM_STUDIO });
const platformPort = studioContext(platformCatalog());

const fridge = (preset = 'fridge') => Object.assign(createEditorState(platformPort), createKitchenDesign(PLATFORM_STUDIO, 'tall', preset));
const sceneOf = (state: EditorDesign): EditorScene => ({
  wardrobes: [{ id: 1, name: 'Fridge housing', x: 0, y: 0, z: 0, angle: 0, state, chosen: nothingChosen() }], activeWardrobe: 1, nextWardrobeId: 2,
});

test('resizing either fridge housing keeps the fronts at its top in drawings and cutting data', () => {
  for (const preset of ['fridge', 'fridge-tall']) {
    const state = fridge(preset), scene = sceneOf(state), commands = createSceneCommands(() => scene, { studioCtx: platformPort });
    const applianceHeight = state.secs[0]![0]!.h;
    assert.equal(commands.setCabinetSize('w', 60.6), true);
    for (const h of [228.7, 254.4, 200]) {
      assert.equal(commands.setCabinetSize('h', h), true);
      assert.equal(fullHeightFridgeHousing(PLATFORM_STUDIO, state), true);
      assert.equal(Math.max(...piecefronts(PLATFORM_STUDIO, state).fronts.map(f => f.y1)), h);
      const pieces = placePieces(PLATFORM_STUDIO, { pieces: [{ id: 1, name: 'Fridge', x: 0, y: 0, z: 0, angle: 0, design: state }] });
      const fronts = pieceBoards(PLATFORM_STUDIO, pieces[0]!, pieces).filter(b => b.stock === 'front');
      assert.ok(Math.abs(Math.max(...fronts.map(f => f.y1)) - (h - frontRevealOf(state) / 2)) < .001);
      if (h > 215) assert.equal(state.secs[0]![0]!.h, applianceHeight, 'the appliance retains its own height');
    }
  }
});

test('the 3D fridge doors are hung by the door renderer at the same housing top and reveal as its cutting data', () => {
  const state = fridge(); state.h = 254.4; state.w = 60.6;
  const group = new THREE.Group(), material = new THREE.MeshStandardMaterial();
  const box: BoxBuilder = (w, h, d, x, y, z, face, parent = group) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), face);
    mesh.position.set(x, y, z); parent.add(mesh);
    return mesh;
  };
  const widths = createWardrobeGeometry(PLATFORM_STUDIO, () => state).widths();
  const pivots = renderCabinetDoors(state, widths, group, box, (() => new THREE.Group()) as never, { M: () => material } as never, material, material);
  // Its fridge and freezer doors (each a pair this wide), leaves of the fronts model under their openings' keys, the upper
  // reaching the housing's top less half the reveal.
  assert.deepEqual(pivots.map(p => p.userData.leaf).sort(), ['0.0.0', '0.0.1', '0.1.0', '0.1.1']);
  group.updateMatrixWorld(true);
  const top = Math.max(...pivots.map(p => new THREE.Box3().setFromObject(p).max.y));
  assert.ok(Math.abs(top - (state.h - frontRevealOf(state) / 2)) < .001, String(top));
  group.traverse(object => { if (object instanceof THREE.Mesh) object.geometry.dispose(); });
  material.dispose();
});

test('other fittings and deliberately separate fridge openings keep their own front heights', () => {
  const state = fridge();
  state.h = 254.4;
  state.secs[0]!.push({ k: 'flap', h: 39.4 });
  assert.equal(fullHeightFridgeHousing(PLATFORM_STUDIO, state), false);
  assert.ok(piecefronts(PLATFORM_STUDIO, state).fronts.some(f => f.y0 > 200), 'the upper cupboard keeps its own door');
  state.secs[0]!.pop(); state.secs[0]![0]!.y = 10;
  assert.equal(fullHeightFridgeHousing(PLATFORM_STUDIO, state), false);
  delete state.secs[0]![0]!.y; state.secs[0]![0]!.w = 30;
  assert.equal(fullHeightFridgeHousing(PLATFORM_STUDIO, state), false);
});

test('the plus grips copy a resized fridge and its chosen split on either side', () => {
  for (const side of [-1, 1] as const) {
    const state = fridge(); state.h = 254.4; state.w = 60.6; state.fridgeSplit = 70; state.fin = 'Graphite';
    const scene = sceneOf(state); let checkpoints = 0;
    const commands = createSceneCommands(() => scene, { studioCtx: platformPort, checkpoint: () => checkpoints++ });
    const copy = commands.extendKitchenRun(side)!;
    assert.ok(copy); assert.equal(checkpoints, 1);
    assert.deepEqual(copy.state.secs, state.secs);
    assert.notEqual(copy.state.secs, state.secs);
    assert.equal(copy.state.fridgeSplit, 70); assert.equal(copy.state.fin, 'Graphite');
    assert.deepEqual(piecefronts(PLATFORM_STUDIO, copy.state).fronts, piecefronts(PLATFORM_STUDIO, state).fronts);
    assert.ok(Math.abs(copy.x - side * state.w) < .001);
  }
});

test('a plus grip with too little room for the appliance preserves the scene and reports the problem', () => {
  const state = fridge(), scene = sceneOf(state), other = structuredClone(scene.wardrobes[0]!);
  other.id = 2; other.x = 105; scene.wardrobes.push(other); scene.nextWardrobeId = 3;
  const before = structuredClone(scene), messages: string[] = [];
  const commands = createSceneCommands(() => scene, { studioCtx: platformPort, report: text => messages.push(text), checkpoint: () => assert.fail('no undo step for a refused copy') });
  assert.equal(commands.extendKitchenRun(1), null);
  assert.deepEqual(scene, before);
  assert.match(messages[0]!, /identical appliance cabinet/);
});
