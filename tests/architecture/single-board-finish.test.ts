import { pieceBoards } from '../../src/furniture/domain/boards/piece-boards';
import { PLATFORM_STUDIO } from '../helpers/platform-catalog';
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { KITCHEN_UNITS, hasSheetParts, isSingleBoardUnit, isWorktopFixture, pieceForm, singleBoardStock } from '../../src/design/domain/kitchen/kitchen-units';
import { createKitchenDesign, KITCHEN_PRESETS } from '../../src/furniture/domain/kitchen/kitchen-design';
import { singleBoardSpec } from '../../src/furniture/domain/kitchen/installation-parts';
import { boardFinishGroups, boardFinishZones, decorAllowedOnPiece, withBoardFinish } from '../../src/catalogue/domain/materials/configured-materials';
import { decorCatalog, getDecor } from '../../src/catalogue/domain/materials/decor-catalog';
import { pieceCapabilities } from '../../src/furniture/domain/part-capabilities';
import { placePieces } from '../../src/layout/domain/room-pieces';
import { materialSchedule } from '../../src/documents/domain/material-schedule';
import { cabinetBoards } from '../../src/furniture/domain/boards/cabinet-boards';
import { drawKitchenFixture } from '../../src/view-3d/presentation/kitchen-fixture-renderer';
import { createCabinetMaterials } from '../../src/view-3d/presentation/cabinet-materials';
import { createKitchenCommands } from '../../src/layout/application/commands/kitchen-commands';
import { studioContext } from '../../src/catalogue/domain/studio-context';
import { platformCatalog } from '../../src/setup/domain/platform-catalog';
import type { EditorScene } from '../../src/editing/application/projects/editor-scene';

const catalog = studioContext(platformCatalog());

test('every kitchen unit derives capabilities, finish zones, and single-board specs from its physical form', () => {
  for (const unit of KITCHEN_UNITS) {
    const design = createKitchenDesign(PLATFORM_STUDIO, unit.key);
    const form = pieceForm(design);
    const can = pieceCapabilities(PLATFORM_STUDIO, design);
    const zones = boardFinishZones(design);
    if (isWorktopFixture(design)) {
      assert.equal(form, 'appliance', `${unit.key} is a worktop appliance`);
      assert.equal(hasSheetParts(design), false);
      assert.equal(can.finish, undefined, `${unit.key} has no board finish`);
      assert.deepEqual(zones, [], `${unit.key} has no board finish zones`);
      assert.equal(singleBoardSpec(PLATFORM_STUDIO, design), undefined);
    } else if (isSingleBoardUnit(design)) {
      assert.equal(form, 'board', `${unit.key} is a single-board piece`);
      assert.equal(hasSheetParts(design), true);
      assert.equal(can.finish, true, `${unit.key} must expose Finish`);
      assert.equal(can.addInside, undefined, `${unit.key} has no interior fittings`);
      assert.equal(can.doors, undefined, `${unit.key} has no doors`);
      const spec = singleBoardSpec(PLATFORM_STUDIO, design);
      assert.ok(spec, `${unit.key} must have a unified singleBoardSpec`);
      assert.deepEqual(cabinetBoards(PLATFORM_STUDIO, design), [spec], `${unit.key} cabinetBoards reads singleBoardSpec`);
      const primary = singleBoardStock(design) === 'front' ? 'fronts' : 'carcass';
      assert.equal(zones[0], primary, `${unit.key} primary finish zone matches its stock`);
      assert.ok(!zones.includes('drawers') && !zones.includes('backing'), `${unit.key} never lists drawer/backing zones`);
      assert.equal(zones.includes('worktop'), unit.worktop, `${unit.key} worktop zone follows unit.worktop`);
    } else {
      assert.equal(form, 'cabinet', `${unit.key} is a cabinet`);
      assert.equal(can.finish, true);
      assert.equal(can.addInside, true);
      assert.ok(zones.includes('carcass') && zones.includes('fronts'));
    }
  }
});

test('wall shelf uses visible fronts stock, accepts veneers/stones/woods, refuses glass, and renders eased UV-mapped geometry', () => {
  const shelf = createKitchenDesign(PLATFORM_STUDIO, 'shelf', 'shelf');
  assert.deepEqual(boardFinishZones(shelf), ['fronts']);
  // Accepts wood melamine, matte unicolor, natural veneer, and stone (all front-allowed solid decors).
  const walnut = withBoardFinish(PLATFORM_STUDIO, shelf, 'fronts', 'egger-h3734-st9');
  assert.equal(walnut?.materials?.frontDecorId, 'egger-h3734-st9');
  assert.equal(walnut?.doors, 'none', 'finishing a wall shelf never hangs doors on it');
  const veneer = withBoardFinish(PLATFORM_STUDIO, shelf, 'fronts', 'alpi-10-87-open-pore');
  assert.equal(veneer?.materials?.frontDecorId, 'alpi-10-87-open-pore');
  const marble = withBoardFinish(PLATFORM_STUDIO, shelf, 'fronts', 'egger-f812-st9');
  assert.equal(marble?.materials?.frontDecorId, 'egger-f812-st9');
  // Refuses glass/mirror and non-existent shelf zones like drawers/worktop.
  assert.equal(decorAllowedOnPiece(shelf, 'fronts', getDecor(PLATFORM_STUDIO, 'agc-glass-planibel-grey-float')), false);
  assert.equal(withBoardFinish(PLATFORM_STUDIO, shelf, 'fronts', 'agc-glass-planibel-grey-float'), null);
  assert.equal(withBoardFinish(PLATFORM_STUDIO, shelf, 'worktop', 'egger-h1318-st10-worktop-38'), null);
  const groups = boardFinishGroups(shelf, decorCatalog);
  assert.equal(groups.length, 1);
  assert.equal(groups[0]!.id, 'fronts');
  assert.ok(groups[0]!.choices.every(d => d.category !== 'glass_mirror'));

  // Cut list, material schedule, and 3D mesh all agree on front stock + walnut decor.
  const placed = placePieces(PLATFORM_STUDIO, { pieces: [{ id: 1, name: 'Wall shelf', x: 0, y: 142, z: 0, angle: 0, design: walnut! }] })[0]!;
  assert.equal(pieceBoards(PLATFORM_STUDIO, placed)[0]!.stock, 'front');
  const schedule = materialSchedule(PLATFORM_STUDIO, [placed]).flatMap(t => t.rows);
  assert.equal(schedule.length, 1);
  assert.match(schedule[0]![2]!, /H3734/);

  // 3D renderer draws eased boardBox + true-scale horizontal UVs using front material.
  const group = new THREE.Group();
  const res = { M: (c: string, o?: THREE.MeshStandardMaterialParameters) => new THREE.MeshStandardMaterial({ color: c, ...o }) };
  const mats = createCabinetMaterials(PLATFORM_STUDIO, res, walnut!);
  const drawn = drawKitchenFixture({ studioCtx: PLATFORM_STUDIO, group, design: { ...walnut!, w: 289.3, h: 3, d: 25 }, hitMaterial: new THREE.MeshBasicMaterial(),
    panel: mats.panel, front: mats.front, M: res.M, owned: [], hits: [], measure: null });
  assert.equal(drawn, true);
  const boardMesh = group.children.find(o => o instanceof THREE.Mesh && o.material === mats.front) as THREE.Mesh;
  assert.ok(boardMesh, 'wall shelf must render with the piece front material');
  assert.ok((boardMesh.geometry.getAttribute('position').count) > 24, 'wall shelf uses eased boardBox geometry, not sharp 24-vertex BoxGeometry');
  mats.owned.forEach(m => m.dispose());
});

test('adding a wall shelf to an existing walnut kitchen inherits the kitchen materials automatically', () => {
  const base = createKitchenDesign(PLATFORM_STUDIO, 'base', 'base');
  const walnutBase = withBoardFinish(PLATFORM_STUDIO, base, 'fronts', 'egger-h3734-st9')!;
  const scene: EditorScene = {
    wardrobes: [{ id: 1, name: 'Base 1', x: 0, y: 0, z: 0, angle: 0,
      state: { ...walnutBase, sel: 0, item: -1, divider: -1, space: null, open: false } }],
    activeWardrobe: 1, nextWardrobeId: 2,
  };
  const commands = createKitchenCommands(() => scene, {
    studioCtx: catalog, presetOf: k => KITCHEN_PRESETS.find(p => p.key === k),
    placeAlone: cab => ({ ...cab, x: 100, z: 0 }),
  });
  const shelf = commands.addKitchenUnit('shelf');
  assert.ok(shelf);
  assert.equal(shelf.state.materials?.frontDecorId, 'egger-h3734-st9', 'new wall shelf inherits the kitchen fronts decor');
});
