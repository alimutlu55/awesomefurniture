// The room's skirting board where furniture stands in it (layout/domain/pieces/piece-skirting.ts): taken off along the piece in the
// 3D view and as the assembly plan's first job.
import { PLATFORM_STUDIO } from '../helpers/platform-catalog';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import * as THREE from 'three';
import { createEditorState } from '../../src/furniture/application/projects/editor-state';
import type { EditorState } from '../../src/editing/application/projects/editor-scene';
import { withMethod } from '../../src/furniture/domain/construction/piece-methods';
import { assemblyPlan } from '../../src/build/domain/assembly-plan';
import { makePiece } from '../../src/build/domain/make-parts';
import { createKitchenDesign } from '../../src/furniture/domain/kitchen/kitchen-design';
import { roomSkirtingTakenOff, skirtingTakenOff, type SkirtedPiece } from '../../src/layout/domain/pieces/piece-skirting';
import { setSkirting } from '../../src/room/domain/skirting';
import { wallFace, type Studio } from '../../src/design/domain/studio/studio';
import { drawPlan } from '../../src/room/domain/studio-draw';
import type { EditorDesign } from '../../src/design/domain/wardrobe/editor-design';

const S = PLATFORM_STUDIO;
/** A room `wide` between its side walls' faces, middle at 0, its back wall's face at z 0. */
const room = (wide: number): Studio => {
  const x = wide / 2 + 5, plan = drawPlan(S, [{ x: -x, z: -5 }, { x, z: -5 }, { x, z: 395 }, { x: -x, z: 395 }], [], { thickness: 10, height: 240 }, () => null);
  assert.equal(plan.refused, undefined);
  return plan.studio;
};
const wardrobe = (over: Partial<EditorState> = {}): EditorState => ({ ...createEditorState(S), w: 200, h: 220, d: 60, n: 2, secs: [[], [], [], [], [], []], doors: 'hinged', ...over }) as EditorState;
const standing = (design: EditorDesign, over: Partial<SkirtedPiece> = {}): SkirtedPiece => ({ x: 0, y: 0, z: 30, angle: 0, design, ...over });
/** The stretches as a tape reads them along each wall: the side of the piece, and from where to where in millimetres. */
const read = (studio: Studio, stretches: ReturnType<typeof skirtingTakenOff>) => stretches.map(s => {
  const start = wallFace(studio, studio.walls.find(w => w.id === s.wall)!)!.start;
  return [s.side, Math.round((s.from - start) * 10), Math.round((s.to - start) * 10)];
});
const off = (studio: Studio, piece: SkirtedPiece) => read(studio, skirtingTakenOff(S, studio, piece));

test('against a wall the skirting is taken off from edge to edge of the piece; away from it, none is', () => {
  const studio = room(400);
  assert.deepEqual(off(studio, standing(wardrobe())), [['back', 1000, 3000]]);
  assert.deepEqual(off(studio, standing(wardrobe(), { z: 32 })), []);
  assert.deepEqual(off(setSkirting(studio, 'none'), standing(wardrobe())), []);
  assert.deepEqual(skirtingTakenOff(S, undefined, standing(wardrobe())), []);
});

test('at a side wall it is taken off along the side too, and behind and beside a filler strip that closes the gap', () => {
  const studio = room(400);
  assert.deepEqual(off(studio, standing(wardrobe(), { x: 100 })), [['back', 2000, 4000], ['right', 0, 600]]);
  assert.deepEqual(off(studio, standing(wardrobe(), { x: 95 })), [['back', 1950, 3950]]);
  assert.deepEqual(off(studio, standing(wardrobe({ wallStrips: { right: 5 } }), { x: 95 })), [['back', 1950, 4000], ['right', 0, 600]]);
  assert.deepEqual(off(studio, standing(wardrobe({ wallStrips: { left: 5 } }), { x: -95 })).map(([side]) => side), ['back', 'left']);
});

test('a piece hung over the skirting leaves it; so do sides on legs, until it is higher than the plinth or reaches the legs', () => {
  const studio = room(400), legs = withMethod(wardrobe({ plinthHeight: 10 }), 'base', 'legs');
  assert.deepEqual(off(studio, standing(wardrobe({ stands: 'wall' }), { y: 40 })), []);
  assert.deepEqual(off(studio, standing(legs)), []);
  assert.equal(off(setSkirting(studio, { height: 12 }), standing(legs)).length, 1);
  assert.equal(off(setSkirting(studio, { thickness: 4 }), standing(legs)).length, 1, 'four centimetres reach the back legs');
  assert.equal(off(studio, standing(wardrobe({ stands: 'floor' }))).length, 1);
});

test('legs in sight stand clear of the skirting behind them; a metal frame, close under the edge, does not', () => {
  const studio = room(400), on = (furnitureLeg: string) => { const d = withMethod(wardrobe({ plinthHeight: 15 }), 'base', 'open-legs'); return standing({ ...d, construction: { ...d.construction, hardware: { furnitureLeg } } } as EditorDesign); };
  for (const leg of ['tapered-leg', 'square-leg', 'slim-metal-leg']) assert.deepEqual(off(studio, on(leg)), [], leg);
  assert.deepEqual(off(studio, on('metal-frame')), [['back', 1000, 3000]]);
  assert.equal(off(setSkirting(studio, { height: 18 }), on('tapered-leg')).length, 1, 'higher than the legs, it meets the sides');
});

test('a kitchen base unit stands on its legs over the skirting; an end panel beside it stands on the floor, so it comes off there', () => {
  const studio = room(400), state = createKitchenDesign(S, 'base') as EditorState, half = state.w * 5;
  const taken = (over: Partial<EditorState>) => read(studio, roomSkirtingTakenOff(S, studio, [{ id: 1, x: 0, y: 0, z: state.d / 2, angle: 0, state: { ...state, ...over } }]));
  assert.deepEqual(taken({}), []);
  assert.deepEqual(taken({ rightPanelThickness: 1.8 }), [['back', 2000 + half, 2018 + half]]);
});

test('the assembly plan begins with taking the skirting off, with its length at each side; with none in the way it says nothing', () => {
  const studio = room(400), at = standing(wardrobe(), { x: 100 });
  const made = makePiece(S, { studio, pieces: [{ id: 1, name: 'Wardrobe', x: at.x, y: 0, z: at.z, angle: 0, design: at.design }] }, 1)!;
  const [first, ...more] = assemblyPlan(made, { skirting: skirtingTakenOff(S, studio, at) }).before;
  assert.equal(more.length, 0);
  assert.match(first!.text, /2000 mm behind it and 600 mm at its right end/);
  assert.deepEqual(assemblyPlan(made, { skirting: [] }).before, []);
  assert.deepEqual(assemblyPlan(made).before, []);
});

const { roomRenderFixture } = createRequire(import.meta.url)('../helpers/room-render-fixture.cjs') as { roomRenderFixture(t: unknown, options: { wardrobes: number }): unknown };
test('the 3D view leaves the skirting out where it is taken off, and nowhere else', async t => {
  roomRenderFixture(t, { wardrobes: 0 });
  const { createStudioRenderer } = await import('../../src/view-3d/presentation/studio-renderer');
  const studio = setSkirting(room(400), { height: 9, thickness: 2 }), scene = new THREE.Scene(), renderer = createStudioRenderer(S, scene);
  /** The skirting drawn on the back wall, as the lengths it covers between the side walls. */
  const drawn = () => {
    scene.updateMatrixWorld(true);
    const spans: number[][] = [];
    scene.traverse(o => {
      if (!(o instanceof THREE.Mesh)) return;
      const b = new THREE.Box3().setFromObject(o), size = b.getSize(new THREE.Vector3());
      if (Math.abs(size.y - 9) < .01 && Math.abs(size.z - 2) < .01 && Math.abs(b.min.z) < .01) spans.push([Math.max(-200, Math.round(b.min.x)), Math.min(200, Math.round(b.max.x))]);
    });
    return spans.sort((a, b) => a[0]! - b[0]!);
  };
  const state = wardrobe(), cabinets = (z: number) => [{ id: 1, x: 0, y: 0, z, angle: 0, state }], show = (z: number) => renderer.sync(studio, [], roomSkirtingTakenOff(S, studio, cabinets(z)));
  show(30);
  assert.deepEqual(drawn(), [[-200, -100], [100, 200]]);
  show(60);
  assert.deepEqual(drawn(), [[-200, 200]], 'moved off the wall, it is whole again');
  renderer.dispose();
});
