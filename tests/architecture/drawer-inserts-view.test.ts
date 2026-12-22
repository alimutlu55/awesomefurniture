import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createSceneCommands } from '../../src/application/commands/scene-commands';
import { startingScene } from '../../src/application/projects/editor-mapper';
import { createKitchenDesign } from '../../src/domain/kitchen/kitchen-design';
import { presetChoice } from '../../src/domain/furniture/piece-presets';
import { makePiece } from '../../src/domain/make/make-parts';
import { INSERT_BOARD } from '../../src/domain/materials/decor-library';
import { DRAWER_INSERTS } from '../../src/domain/wardrobe/drawer-inserts';
import type { EditorDesign } from '../../src/domain/wardrobe/editor-design';
import { DRAWER_SLIDE } from '../../src/presentation/viewport/drawer-slide';
import { PLATFORM_STUDIO } from '../helpers/platform-catalog';
import { renderFittings } from './front-style-probe';
import { alone } from './rule-fixtures';

const near = (a: number, b: number) => Math.abs(a - b) < .002;
const chest = (): EditorDesign => {
  const scene = startingScene();
  return structuredClone(createSceneCommands(() => scene, { studioCtx: PLATFORM_STUDIO, report: () => {} }).addCabinet(false, 'regular', undefined, presetChoice(PLATFORM_STUDIO, 'chest'))!.state) as EditorDesign;
};
const kitchen = (): EditorDesign => structuredClone(createKitchenDesign(PLATFORM_STUDIO, 'base', 'drawers'));
const holding = (design: EditorDesign, insert?: string) => { if (insert) design.secs[0]![0]!.insert = insert; return design; };
const drawn = (group: THREE.Object3D) => { const out: THREE.Mesh[] = []; group.traverse(o => { if (o instanceof THREE.Mesh && o.userData.insert) out.push(o); }); return out; };

for (const [name, piece] of [['a chest of drawers', chest], ['a kitchen drawer unit', kitchen]] as const) test(`${name} shows each insert as Make cuts it, on the part of the drawer that comes out`, () => {
  assert.equal(drawn(renderFittings(piece()).group).length, 0, 'no drawer has one on its own');
  let shown = 0;
  for (const { key } of DRAWER_INSERTS) {
    const design = holding(piece(), key), cut = makePiece(PLATFORM_STUDIO, alone(design), 1)!.boards.filter(b => b.stock === 'insert'), meshes = drawn(renderFittings(design).group);
    assert.equal(meshes.length, cut.length, key);
    if (!cut.length) continue;
    shown++;
    const boxes = meshes.map(m => new THREE.Box3().setFromObject(m));
    for (const b of cut) assert.ok(boxes.some(({ min, max }) => near(min.x, b.x0 - design.w / 2) && near(max.x, b.x1 - design.w / 2) && near(min.y, b.y0) && near(max.y, b.y1)
      && near(min.z, b.z0 - design.d / 2) && near(max.z, b.z1 - design.d / 2)), `${key}: ${b.name} at ${JSON.stringify([b.x0 - design.w / 2, b.y0, b.z0 - design.d / 2])} among ${JSON.stringify(boxes)}`);
    for (const m of meshes) {
      let on: THREE.Object3D | null = m; while (on && on.name !== DRAWER_SLIDE) on = on.parent;
      assert.ok(on, 'it travels with the drawer');
      assert.equal((m.material as THREE.Material).userData.decorId, INSERT_BOARD.id);
      assert.ok(m.geometry.getAttribute('ply'), 'its layers show on its edges');
      // Slotted: fewer than the whole board's face is there.
      assert.ok(m.geometry.type === 'ExtrudeGeometry', `${m.geometry.type}: cut out where it crosses`);
    }
    assert.equal(new Set(meshes.map(m => m.material)).size, 1, 'one plywood for the piece');
  }
  assert.ok(shown >= 3, `${shown} of them go in its first drawer`);
});
