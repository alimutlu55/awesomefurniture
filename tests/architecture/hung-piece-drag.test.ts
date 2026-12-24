// A hung piece dragged up and down where no wall is behind it: whatever solid thing stands behind it carries it as a wall
// does, and a drag that brings it back to one goes on up its face. Seen by a real camera, in a real room, with the real rules.
import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { createSceneCommands } from '../../src/layout/application/commands/scene-commands';
import { createEditorModel } from '../../src/ideas/application/projects/session-start';
import { createEditorState } from '../../src/furniture/application/projects/editor-state';
import { createKitchenDesign } from '../../src/furniture/domain/kitchen/kitchen-design';
import { createCabinetGeometry } from '../../src/layout/domain/geometry/cabinet-geometry.js';
import { pieceOf, roomOf } from '../../src/layout/domain/pieces/pieces';
import { addCeiling } from '../../src/room/domain/studio-ceiling';
import { rectangleStudio } from '../../src/design/domain/studio/studio-templates';
import type { Studio } from '../../src/design/domain/studio/studio';
import { createCabinetDrag } from '../../src/editor/presentation/cabinet-drag.js';
import { createScenePicking } from '../../src/view-3d/presentation/scene-picking.js';
import { createInteractionState } from '../../src/editing/presentation/interaction-state.js';
import { PLATFORM_STUDIO } from '../helpers/platform-catalog';
import { editsOf } from '../helpers/edits';

const WIDE = 1000, HIGH = 700;
interface Piece { x: number; y?: number; z: number; angle?: number; state: object }
const wallUnit = (x: number, z: number, y = 142, angle = 0): Piece => ({ x, y, z, angle, state: { ...createKitchenDesign(PLATFORM_STUDIO, 'upper'), w: 60, h: 70, d: 35 } });
const tall = (x: number): Piece => ({ x, z: 29, state: { ...createKitchenDesign(PLATFORM_STUDIO, 'tall'), w: 60, d: 58, h: 215 } });
const wardrobe = (x: number, z: number, d = 60): Piece => ({ x, z, state: { ...createEditorState(PLATFORM_STUDIO), w: 100, h: 220, d, n: 1 } });
const empty = () => rectangleStudio(400, 360, 250);

/** A room with `hung` in it, the piece held, among `others`; seen from `eye`, looking at `look`. */
function room(hung: Piece, others: Piece[] = [], { studio = empty(), eye = [-20, 280, 640], look = [-100, 170, 60] }: { studio?: Studio; eye?: number[]; look?: number[] } = {}) {
  const wardrobes = [hung, ...others].map((p, i) => ({ y: 0, angle: 0, ...p, id: i + 1, name: 'P' + i }));
  const model = createEditorModel(PLATFORM_STUDIO, { wardrobes, studio, activeWardrobe: 1, nextWardrobeId: 9 } as never), one = model.activeCabinet();
  const cam = new THREE.PerspectiveCamera(40, WIDE / HIGH, 1, 5000);
  cam.position.fromArray(eye); cam.lookAt(new THREE.Vector3().fromArray(look)); cam.updateMatrixWorld();
  const { w, h, d } = one.state, Gr = new THREE.Group(), box = new THREE.Mesh(new THREE.BoxGeometry(w, h, d).translate(0, h / 2, 0));
  box.userData = { wardrobe: 1, i: 0 }; Gr.add(box);
  const place = () => { Gr.position.set(one.x, one.y || 0, one.z); Gr.rotation.y = one.angle * Math.PI / 180; Gr.updateMatrixWorld(true); };
  place();
  const { history, steps } = editsOf(model), interactionState = createInteractionState(), renderState = { Gr, hits: [box], wardrobeGroups: [Gr] }, said: string[] = [];
  const resources = { cam, cv: { style: {}, getBoundingClientRect: () => ({ left: 0, top: 0, width: WIDE, height: HIGH }) } };
  const picking = createScenePicking({ studioCtx: PLATFORM_STUDIO, dom: {}, interactionState, renderState, resources, model } as never);
  const el = Math.asin((cam.position.y - look[1]!) / cam.position.distanceTo(new THREE.Vector3().fromArray(look)));
  const drag = createCabinetDrag({
    studioCtx: PLATFORM_STUDIO, model, interactionState, history, dom: {}, camera: { camRelease() {} }, cameraState: { el }, resources, renderState, picking,
    inspector: { inside: () => false, hidePop() {} }, cabinetGeometry: createCabinetGeometry(PLATFORM_STUDIO, () => model.scene.wardrobes),
    sceneCommands: createSceneCommands(() => model.scene, { studioCtx: PLATFORM_STUDIO, checkpoint() {}, report: (m: string) => said.push(m) }),
    callbacks: { cancelMovement() {}, wallGuide() {}, assist() {} },
  } as unknown as Parameters<typeof createCabinetDrag>[0]);
  /** Where a point low on its front, the one it is held by, shows on the screen. */
  const held = () => { place(); return picking.screenPoint(Gr.localToWorld(new THREE.Vector3(w * .3, h * .15, d / 2))); };
  const at = () => ({ x: Math.round(one.x * 10) / 10, y: Math.round((one.y || 0) * 10) / 10, z: Math.round(one.z * 10) / 10 });
  let from = held(), now = { x: 0, y: 0 };
  const event = (keys: object) => ({ clientX: from.x + now.x, clientY: from.y + now.y, pointerType: 'mouse', shiftKey: false, altKey: false, ...keys }) as unknown as PointerEvent;
  return {
    at, held, steps, said, model,
    take() { from = held(); now = { x: 0, y: 0 }; drag.beginWardrobeDrag(event({}), 'floor'); },
    /** The pointer goes to `x`, `y` pixels from where it took hold, as a hand does: a few pixels at a time. */
    to(x: number, y: number, keys = {}) {
      const start = now, n = Math.max(1, Math.ceil(Math.hypot(x - start.x, y - start.y) / 8));
      for (let i = 1; i <= n; i++) { now = { x: start.x + (x - start.x) * i / n, y: start.y + (y - start.y) * i / n }; drag.moveWardrobeFromPointer(event(keys)); }
      return at();
    },
    /** How far on the screen the point it is held by is from the pointer. */
    off() { const p = held(); return Math.hypot(p.x - from.x - now.x, p.y - from.y - now.y); },
    drop: () => drag.finishWardrobeDrag(),
  };
}
/** The corner of the report: tall units along the back wall, the cabinet at the left wall some way in front of them. */
const corner = (z = 130) => room(wallUnit(-170, z), [tall(-170), tall(-110)]);
const FACE = 58 + 17.5;

test('a wall cabinet in front of tall units goes back to them and on up their fronts in one drag, and down again the same way', () => {
  const r = corner(), before = r.at();
  r.take();
  assert.equal(r.to(0, -20).y, 142, 'on its way back it keeps its height');
  const up = r.to(0, -70, { shiftKey: true });
  assert.ok(up.y > 160, `it goes up: ${up.y}`);
  assert.ok(Math.abs(up.z - FACE) < .2, `against their fronts: ${up.z}`);
  assert.deepEqual(r.to(0, 0, { shiftKey: true }), before, 'the pointer back where it took hold brings it back');
  r.to(0, -70); r.drop();
  assert.equal(r.steps.length, 1, 'one step to undo');
});

test('it stays under the pointer all the way: across the room, up their fronts, and past their side to the wall', () => {
  const r = room(wallUnit(-125, 130), [tall(-170), tall(-110)]), exactly = { shiftKey: true };
  r.take();
  for (const [x, y, z] of [[0, -20, null], [0, -40, FACE], [20, -70, FACE], [0, -30, FACE], [170, -60, 17.5]] as const) {
    const at = r.to(x, y, exactly);
    assert.ok(r.off() < .5, `${x}, ${y}: ${r.off()} px away`);
    if (z !== null) assert.ok(Math.abs(at.z - z) < .2, `${x}, ${y}: ${JSON.stringify(at)}`);
  }
});

test('standing against tall units it goes up, down and along them from the first pixel', () => {
  const r = corner(FACE);
  r.take();
  const up = r.to(0, -60);
  assert.ok(up.y > 150 && Math.abs(up.z - FACE) < .2, JSON.stringify(up));
  const down = r.to(0, 80);
  assert.ok(down.y < 130 && Math.abs(down.z - FACE) < .2, JSON.stringify(down));
  const along = r.to(60, 0);
  assert.ok(along.x > -160 && Math.abs(along.y - 142) <= 3 && Math.abs(along.z - FACE) < .2, JSON.stringify(along));
});

test('any solid thing right behind it carries it as a wall does; what stands beside or under it, or away from it, does not', () => {
  const plane = (r: ReturnType<typeof room>, tilt = .2) => pieceOf(PLATFORM_STUDIO, r.model.activeCabinet()).dragsOn(roomOf(PLATFORM_STUDIO, r.model.scene.studio, r.model.scene.wardrobes), tilt);
  const pillar = addCeiling(empty(), 'w1', 'pillar')!, { offset, depth } = pillar.ceilings!.map(c => ({ offset: (c.profile[0]!.t + c.profile.at(-1)!.t) / 2 - 206, depth: c.depth }))[0]!;
  const behind = { 'a tall unit': room(wallUnit(-170, FACE), [tall(-170)]), 'a wardrobe in the middle of the room': room(wallUnit(0, 230 + 17.5), [wardrobe(0, 200)]),
    'another wall cabinet': room(wallUnit(0, 35 + 17.5), [wallUnit(0, 17.5)]), 'a pillar': room(wallUnit(offset, depth + 17.5), [], { studio: pillar }), 'its wall': room(wallUnit(0, 17.5)) };
  for (const [name, r] of Object.entries(behind)) {
    assert.equal(plane(r), 'wall', name);
    assert.equal(plane(r, 1), 'floor', `${name}, seen from above`);
    r.take();
    assert.ok(r.to(0, -40).y > 145, `${name}: it goes up`);
  }
  const free = { 'nothing near': room(wallUnit(0, 180)), 'a tall unit 20 cm behind': room(wallUnit(-170, FACE + 20), [tall(-170)]), 'a wall at its side': room(wallUnit(-170, 180)),
    'a wardrobe at its side': room(wallUnit(0, 200), [wardrobe(80, 200)]), 'a wall cabinet under it': room(wallUnit(0, 180, 120), [wallUnit(0, 180, 50)]) };
  for (const [name, r] of Object.entries(free)) assert.equal(plane(r), 'floor', name);
});

test('a few pixels too far leave its height as it was, so it comes to a wall at the height it had; Shift takes it exactly', () => {
  const r = room(wallUnit(0, 60));
  r.take();
  let y = 0;
  while (r.at().z > 17.6 && y > -300) r.to(0, y -= 4);
  assert.ok(y > -300, 'it reached the wall');
  assert.deepEqual([r.to(0, y - 4).y, r.at().z], [142, 17.5]);
  assert.ok(r.to(0, y - 4, { shiftKey: true }).y > 142);
  assert.ok(r.to(0, y - 60).y > 155, 'farther up it goes');
});

test('seen level, where the floor shows no way into the room, it goes up and down and is not thrown across the room', () => {
  for (const eye of [[0, 160, 700], [0, 60, 700]]) {
    const r = room(wallUnit(0, 180), [], { eye, look: [0, eye[1]!, 100] });
    r.take();
    const up = r.to(0, -50), down = r.to(0, 50), aside = r.to(50, 0);
    assert.ok(up.y > 145 && up.z === 180, JSON.stringify(up));
    assert.ok(down.y < 139 && down.z === 180, JSON.stringify(down));
    assert.ok(aside.x > 5 && aside.z === 180, JSON.stringify(aside));
  }
});

test('it goes no higher than the room and no lower than its floor, whatever it hangs against', () => {
  for (const r of [corner(FACE), room(wallUnit(0, 230 + 17.5), [wardrobe(0, 200)])]) {
    r.take();
    assert.equal(r.to(0, -640, { shiftKey: true }).y, 180);
    assert.equal(r.to(0, 640, { shiftKey: true }).y, 0);
  }
});

test('a piece that stands on the floor never rises: it stops at what is behind it', () => {
  const r = room({ ...wardrobe(-100, 160, 40) }, [tall(-170), tall(-110)]);
  r.take();
  const { y, z } = r.to(0, -200);
  assert.deepEqual([y, z], [0, 78]);
});
