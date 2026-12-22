// A thick edge tape shows in the 3D view: the boards the piece's own tape goes on are rounded by it, and no others.
import { PLATFORM_STUDIO } from '../helpers/platform-catalog';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Group, Mesh, MeshBasicMaterial } from 'three';
import { createSceneCommands } from '../../src/application/commands/scene-commands';
import { startingScene } from '../../src/application/projects/editor-mapper';
import { parameter } from '../../src/domain/construction/parameters';
import { cabinetBoards, type MountedBoard } from '../../src/domain/drawings/cabinet-boards';
import { presetChoice } from '../../src/domain/furniture/piece-presets';
import { BOARD_EDGE, createBoardGeometryCache } from '../../src/presentation/viewport/board-geometry';
import { showThickTape } from '../../src/presentation/viewport/thick-tape-3d';

const ctx = PLATFORM_STUDIO;
/** A piece's boards, each drawn as the editor draws a board: one mesh, its geometry shared through the cache. */
function drawn(edgeTape?: number) {
  const scene = startingScene(), { state } = createSceneCommands(() => scene, { studioCtx: ctx, report: () => {} }).addCabinet(false, 'regular', undefined, presetChoice(ctx, 'chest'))!;
  const boards = cabinetBoards(ctx, edgeTape === undefined ? state : parameter('edgeTape').assign!(state, edgeTape, ctx) as typeof state), cache = createBoardGeometryCache(), group = new Group();
  const meshes = boards.map(b => {
    const mesh = new Mesh(cache.get(b.x1 - b.x0, b.y1 - b.y0, b.z1 - b.z0, 1), new MeshBasicMaterial());
    group.add(new Group().add(mesh));
    return mesh;
  });
  return { boards, group, meshes, cache };
}
/** How far a mesh's edges are rounded: how far in from its side its front face ends, cm. */
function rounding(mesh: Mesh): number {
  const p = mesh.geometry.attributes.position!, n = mesh.geometry.attributes.normal!;
  let side = 0, face = 0;
  for (let i = 0; i < p.count; i++) { side = Math.max(side, p.getX(i)); if (n.getZ(i) > .999) face = Math.max(face, p.getX(i)); }
  return Math.round((side - face) * 1000) / 1000;
}
const taped = (b: MountedBoard) => Object.values(b.banding ?? {}).some(s => s!.thicknessMm > 0);

test('a 2 mm tape rounds the edges it is on by 2 mm, and every other board stays as it was', () => {
  const { boards, group, meshes } = drawn(2);
  showThickTape(group, boards);
  assert.ok(boards.some(taped) && !boards.every(taped));
  boards.forEach((b, i) => assert.equal(rounding(meshes[i]!), taped(b) ? .2 : BOARD_EDGE, b.name));
});

test('a piece with its usual tape is drawn from the same geometry as before', () => {
  const { boards, group, meshes } = drawn(), before = meshes.map(m => m.geometry);
  showThickTape(group, boards);
  assert.deepEqual(meshes.map((m, i) => m.geometry === before[i]), meshes.map(() => true));
});

test('the shared geometry of a board is left alone, and what a tape rounds keeps its size and where its grain lies', () => {
  const { boards, group, meshes } = drawn(2), i = boards.findIndex(b => b.stock === 'front' && taped(b)), shared = meshes[i]!.geometry, at = Array.from(shared.attributes.position!.array);
  showThickTape(group, boards);
  assert.notEqual(meshes[i]!.geometry, shared);
  assert.deepEqual(Array.from(shared.attributes.position!.array), at);
  assert.deepEqual(Array.from(meshes[i]!.geometry.attributes.uv!.array), Array.from(shared.attributes.uv!.array));
  meshes[i]!.geometry.computeBoundingBox(); shared.computeBoundingBox();
  assert.ok(meshes[i]!.geometry.boundingBox!.max.distanceTo(shared.boundingBox!.max) < 1e-6);
});
