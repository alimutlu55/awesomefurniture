// What the 3D view keeps between two drawings is what it would draw new. The parts here stand outside a piece's own group:
// the lights in a wardrobe's sections, the worktop and plinth a kitchen run shares, and the outline on the floor of a piece
// that stepped out of the view.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { SETTINGS, changed, kitchen, wardrobe } from '../helpers/design-setting-samples';
import { PLATFORM_STUDIO } from '../helpers/platform-catalog';
import type { EditorCabinet, EditorState } from '../../src/application/projects/editor-scene';
import { createWardrobeLamps } from '../../src/presentation/viewport/daylight';
import { createKitchenRunRenderer } from '../../src/presentation/viewport/kitchen-run-renderer';
import { createViewCutaway } from '../../src/presentation/viewport/view-cutaway';

const board = (color: string) => new THREE.MeshStandardMaterial({ color });
const at = (id: number, x: number, state: EditorState): EditorCabinet => ({ id, name: `Piece ${id}`, x, y: 0, z: 0, angle: 0, state });

/** Every part in a scene: where it stands, its shape and its colour. */
function parts(scene: THREE.Scene): unknown[] {
  const out: unknown[] = [];
  scene.updateMatrixWorld(true);
  scene.traverse(o => {
    const { geometry, material } = o as THREE.Mesh, points = geometry?.getAttribute('position')?.array ?? [];
    out.push([o.type, o.matrixWorld.elements.map(v => Math.round(v * 1000)), Array.from(points, v => Math.round(v * 1000)),
      (material as THREE.MeshStandardMaterial | undefined)?.color?.getHex()]);
  });
  return out;
}
/** The scene after a layer has drawn these designs one after the other. */
type Draw = (...designs: readonly EditorState[]) => unknown[];
const lamps: Draw = (...designs) => {
  const scene = new THREE.Scene(), layer = createWardrobeLamps(PLATFORM_STUDIO, scene);
  for (const design of designs) layer.sync([at(1, 0, design)], true);
  return parts(scene);
};
const run: Draw = (...designs) => {
  const scene = new THREE.Scene(), layer = createKitchenRunRenderer(PLATFORM_STUDIO, scene, { M: board, wood: board, shade: color => color });
  for (const design of designs) layer.sync([at(1, 0, design), at(2, (design.w + 60) / 2, { ...kitchen(), w: 60 })]);
  return parts(scene);
};
const outline: Draw = (...designs) => {
  // The piece stands between a low camera and the narrow piece being worked on.
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(), subject = { family: 'cabinet', id: '2' } as const, room = { studio: undefined, cabinets: [] as EditorCabinet[] };
  const layer = createViewCutaway(PLATFORM_STUDIO, { scene, groups: () => [], room: () => room, aim: () => ({ subject, focus: undefined }), studio: null, runs: null });
  camera.position.set(0, 30, 500);
  for (const design of designs) { room.cabinets = [at(1, 0, design), { ...at(2, 0, { ...wardrobe(), w: 60 }), z: -200 }]; layer.frame(camera, .016); }
  assert.deepEqual(layer.hiddenIds(), [1]);
  return parts(scene);
};

for (const [what, draw] of [["the lights in a wardrobe's sections", lamps], ['the worktop and plinth of a kitchen run', run], ['the outline of a piece out of the view', outline]] as const) {
  test(`${what} follow every setting of a design`, () => {
    for (const key of SETTINGS) {
      const [before, after] = changed(key);
      assert.deepEqual(draw(before, after), draw(after), key);
    }
  });
}

test('a light stands in every section, also after a section is added and after a partition is moved', () => {
  const two = { ...wardrobe(), n: 2 }, moved = { ...two, wt: two.wt.map((width, i) => i ? width : width * 2) };
  const strips = (drawn: unknown[]) => drawn.filter(part => (part as unknown[])[0] === 'Mesh');
  assert.equal(strips(lamps(wardrobe(), two)).length, 2);
  assert.deepEqual(lamps(two, moved), lamps(moved));
  assert.notDeepEqual(lamps(moved), lamps(two));
});
