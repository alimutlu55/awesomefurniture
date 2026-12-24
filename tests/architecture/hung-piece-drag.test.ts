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

const WIDE = 1000, HIGH = 700, CANVAS = { left: 320, top: 64 };
interface Piece { x: number; y?: number; z: number; angle?: number; state: object }
const wallUnit = (x: number, z: number, y = 142, angle = 0): Piece => ({ x, y, z, angle, state: { ...createKitchenDesign(PLATFORM_STUDIO, 'upper'), w: 60, h: 70, d: 35 } });
const tall = (x: number): Piece => ({ x, z: 29, state: { ...createKitchenDesign(PLATFORM_STUDIO, 'tall'), w: 60, d: 58, h: 215 } });
const wardrobe = (x: number, z: number, d = 60): Piece => ({ x, z, state: { ...createEditorState(PLATFORM_STUDIO), w: 100, h: 220, d, n: 1 } });
const empty = () => rectangleStudio(400, 360, 250);
/** Seen from `aside` degrees to the right of straight in front of `at` and `down` degrees above it. */
function view(at: number[], aside: number, down: number, far = 600) {
  const a = aside * Math.PI / 180, b = down * Math.PI / 180;
  return { look: at, eye: [at[0]! + Math.sin(a) * Math.cos(b) * far, at[1]! + Math.sin(b) * far, at[2]! + Math.cos(a) * Math.cos(b) * far] };
}

/** A room with `hung` in it, the piece held, among `others`; seen from `eye`, looking at `look`. */
function room(hung: Piece, others: Piece[] = [], { studio = empty(), eye = [-20, 280, 640], look = [-100, 170, 60] }: { studio?: Studio | null; eye?: number[]; look?: number[] } = {}) {
  const wardrobes = [hung, ...others].map((p, i) => ({ y: 0, angle: 0, ...p, id: i + 1, name: 'P' + i }));
  const model = createEditorModel(PLATFORM_STUDIO, { wardrobes, ...studio ? { studio } : {}, activeWardrobe: 1, nextWardrobeId: 9 } as never), one = model.activeCabinet();
  const cam = new THREE.PerspectiveCamera(40, WIDE / HIGH, 1, 5000);
  cam.position.fromArray(eye); cam.lookAt(new THREE.Vector3().fromArray(look)); cam.updateMatrixWorld();
  const { w, h, d } = one.state, Gr = new THREE.Group(), box = new THREE.Mesh(new THREE.BoxGeometry(w, h, d).translate(0, h / 2, 0));
  box.userData = { wardrobe: 1, i: 0 }; Gr.add(box);
  const place = () => { Gr.position.set(one.x, one.y || 0, one.z); Gr.rotation.y = one.angle * Math.PI / 180; Gr.updateMatrixWorld(true); };
  place();
  const { history, steps } = editsOf(model), interactionState = createInteractionState(), renderState = { Gr, hits: [box], wardrobeGroups: [Gr] }, said: string[] = [];
  const resources = { cam, cv: { style: {}, getBoundingClientRect: () => ({ ...CANVAS, width: WIDE, height: HIGH }) } };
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
  const event = (keys: object) => ({ clientX: CANVAS.left + from.x + now.x, clientY: CANVAS.top + from.y + now.y, pointerType: 'mouse', shiftKey: false, altKey: false, ...keys }) as unknown as PointerEvent;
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
    /** The view moves aside under the pointer, as at the edge of a phone's screen. */
    pan(x: number) { cam.position.x += x; cam.updateMatrixWorld(); },
    gesture: () => (interactionState as { wardrobeGesture: { guides?: string; follows: boolean } | null }).wardrobeGesture!,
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

test('it stays under the pointer all the way: across the room, up their fronts and along them, also where the view moved meanwhile', () => {
  const r = room(wallUnit(-125, 130), [tall(-170), tall(-110)]), exactly = { shiftKey: true };
  r.take();
  for (const [x, y, z] of [[0, -20, null], [0, -40, FACE], [20, -70, FACE], [0, -30, FACE], [170, -60, FACE], [170, 40, null]] as const) {
    const at = r.to(x, y, exactly);
    assert.ok(r.off() < 5, `${x}, ${y}: ${r.off()} px away`);
    if (z !== null) assert.ok(Math.abs(at.z - z) < .2, `${x}, ${y}: ${JSON.stringify(at)}`);
  }
  const touched = room(wallUnit(-110, 130), [tall(-170), tall(-110), tall(-50)]);
  touched.take(); touched.to(0, -16, exactly); touched.pan(40); touched.to(0, -60, exactly);
  assert.ok(touched.at().y > 145 && touched.off() < 5, `${JSON.stringify(touched.at())}, ${touched.off()} px away`);
});

test('turned any way, it goes up and along what stands behind it as it does unturned', () => {
  /** A wardrobe turned `angle` in the middle of a wide room, the cabinet `gap` in front of it, seen from in front of both. */
  const turned = (angle: number, gap: number) => {
    const a = angle * Math.PI / 180, out = (t: number) => ({ x: Math.sin(a) * t, z: 500 + Math.cos(a) * t }), at = out(47.5 + gap);
    return { r: room(wallUnit(at.x, at.z, 142, angle), [{ ...wardrobe(0, 500), angle }], { studio: rectangleStudio(1000, 1000, 250), ...view([at.x, 175, at.z], angle + 10, 15) }), a };
  };
  for (const gap of [0, 25]) for (const angle of [0, 90, 215]) {
    const { r, a } = turned(angle, gap);
    r.take();
    const { x, y, z } = r.to(30, -75, { shiftKey: true }), along = x * Math.cos(a) - (z - 500) * Math.sin(a), out = x * Math.sin(a) + (z - 500) * Math.cos(a);
    assert.ok(Math.abs(out - 47.5) < .2 && along > 8 && along < 40 && y > 152, `${angle} degrees, ${gap} from it: ${along} along, ${out} out, ${y} up`);
    if (gap) assert.ok(r.off() < 8, `${angle} degrees: ${r.off()} px away`);
  }
});

test('on a face it never leaps: moved a pixel at a time past the end of what it goes up, it goes on where it is', () => {
  const r = room(wallUnit(-100, 150), [tall(-170), tall(-110)], view([-100, 175, 150], 30, 25));
  r.take();
  let was = r.at();
  for (let k = 1; k <= 200; k++) {
    const now = r.to(k, -k * .8, { altKey: true });
    assert.ok(Math.hypot(now.x - was.x, now.y - was.y, now.z - was.z) < 12, `at pixel ${k}: from ${JSON.stringify(was)} to ${JSON.stringify(now)}`);
    was = now;
  }
});

test('raised clear of the base units it goes along the wall above them', () => {
  const base = (x: number): Piece => ({ x, z: 29, state: { ...createKitchenDesign(PLATFORM_STUDIO, 'base'), w: 60, d: 58, h: 85 } });
  const r = room(wallUnit(-60, 60, 40), [base(60), base(120)], view([0, 100, 0], 0, 15, 700));
  r.take();
  assert.ok(r.to(0, -140).y > 95, JSON.stringify(r.at()));
  const over = r.to(150, -140);
  assert.ok(over.x > 30 && Math.abs(over.z - 17.5) < .2 && r.off() < 12, `${JSON.stringify(over)}, ${r.off()} px away`);
});

test('added in the same place as another piece it comes out of it, up to where it is clear, and stays there', () => {
  for (const other of [wallUnit(0, 180), wardrobe(0, 180)]) {
    const r = room(wallUnit(0, 180), [other], view([0, 175, 180], 0, 28));
    r.take(); r.to(0, 70); r.drop();
    assert.ok(r.at().z > 215, JSON.stringify(r.at()));
    assert.deepEqual([r.at().y, r.said], [142, []]);
  }
});

test('seen from its side it stops at the wall it is pushed on against, never leaps, and comes back with the pointer', () => {
  for (const aside of [60, 66, 70, 75, 85]) for (const [down, gap] of [[15, 40], [25, 15], [35, 15]] as const) {
    const r = room(wallUnit(0, 17.5 + gap), [], view([0, 175, 17.5 + gap], aside, down)), way = Array.from({ length: 160 }, (_, k) => k + 1);
    r.take();
    let was = r.at(), met = false;
    for (const px of [...way, ...way.slice(0, -1).reverse(), 0]) {
      const now = r.to(px, px / 6, { altKey: true }), leap = Math.hypot(now.x - was.x, now.y - was.y, now.z - was.z);
      assert.ok(leap < 10, `${aside} aside, ${down} down, pixel ${px}: from ${JSON.stringify(was)} to ${JSON.stringify(now)}`);
      met ||= now.z < 17.6; was = now;
    }
    assert.ok(met, `${aside} aside, ${down} down: it reached the wall`);
    assert.deepEqual(was, { x: 0, y: 142, z: 17.5 + gap }, `${aside} aside, ${down} down: back where it was`);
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
  const free = { 'nothing near': room(wallUnit(0, 180)), 'a tall unit 3 cm behind': room(wallUnit(-170, FACE + 3), [tall(-170)]), 'a wall at its side': room(wallUnit(-170, 180)),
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

test('seen level from its side it goes to and from the wall and up and down, not along its width', () => {
  for (const aside of [70, 80, 90]) {
    const r = room(wallUnit(0, 180), [], view([0, 175, 180], aside, 3));
    r.take();
    const back = r.to(60, 0), up = r.to(0, -50);
    assert.ok(back.z < 165 && back.x === 0 && Math.abs(back.y - 142) < 3, `${aside}: ${JSON.stringify(back)}`);
    assert.ok(up.y > 145 && Math.abs(up.z - 180) < 3 && up.x === 0, `${aside}: ${JSON.stringify(up)}`);
  }
});

test('in a kitchen drawn without a room it goes up what stands behind it, as high as the pointer says', () => {
  const r = room(wallUnit(0, 90), [tall(0)], { studio: null, ...view([0, 175, 90], 0, 15) });
  r.take();
  const { y, z } = r.to(0, -200);
  assert.ok(y > 200 && Math.abs(z - FACE) < .2, JSON.stringify(r.at()));
});

test('on a face it catches the level of what stands beside it, and across the floor no level', () => {
  const r = corner();
  r.take(); r.to(0, -10);
  assert.equal(r.gesture().guides, 'floor');
  let y = -10;
  while (r.at().y < 143 && y > -200) r.to(0, y -= 1);
  assert.equal(r.gesture().guides, undefined);
  assert.equal(r.gesture().follows, false, 'the view stands still meanwhile');
  for (let k = 0; k < 40 && r.at().y !== 145; k++) r.to(0, y += k % 2 ? k : -k);
  assert.equal(r.at().y, 145, 'its top level with theirs');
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
