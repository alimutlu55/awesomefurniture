import { PLATFORM_STUDIO } from '../helpers/platform-catalog';
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createFrameRenderer } from '../../src/view-3d/presentation/frame-renderer.js';
import { createRenderState } from '../../src/view-3d/presentation/render-state.js';
import { createCameraState } from '../../src/view-3d/presentation/camera-state';
import { loadImage } from '../../src/view-3d/presentation/arriving-images';
import { bindFinishFocus } from '../../src/editor/presentation/finish-focus';
import { createEditorLifetime } from '../../src/kit/presentation/viewport/editor-lifetime.js';

/** A view whose picture stands still, and what draws it (frame-renderer.js). */
function view({ reduced = false } = {}) {
  const asked: { onload(): void; onerror(): void }[] = [];
  class Image { onload = () => {}; onerror = () => {}; constructor() { asked.push(this); } }
  const page = { defaultView: { Image } } as unknown as Document;
  const renderState = createRenderState(), cameraState = createCameraState(), cam = new THREE.PerspectiveCamera(), scene = new THREE.Scene();
  const hooks = new Set<(camera: THREE.PerspectiveCamera, dt: number) => boolean>(), followers = new Set<() => boolean>();
  let shadows = 'as they fall', now = 0, labels = false;
  const { frame } = createFrameRenderer({ studioCtx: PLATFORM_STUDIO, dom: { $: () => ({ textContent: '', dataset: {} }), matchMedia: () => ({ matches: reduced }) },
    renderState, cameraState, camera: { cameraTick() {}, cameraNearDistance: () => 1, applyView() {} }, studio: { frame() {}, shadowKey: () => shadows },
    resources: { cam, scene, R: { shadowMap: {} }, cv: { ownerDocument: page }, frameHooks: hooks, followers, draw: () => { cam.updateMatrixWorld(); } },
    interactionState: { drag: null }, shellState: { t0: Date.now() }, callbacks: { positionLabels: () => labels } } as unknown as Parameters<typeof createFrameRenderer>[0]);
  /** Draws `count` frames; answers whether the last of them moved. */
  const draw = (count = 1, calm = false) => { let moved = false; for (let n = 0; n < count; n++) moved = frame(now += 1000 / 60, 1 / 60, calm); return moved; };
  draw();
  assert.equal(draw(), false, 'it stands still');
  return { draw, hooks, followers, renderState, cameraState, scene, page, asked, cam, shade(next: string) { shadows = next; }, label(on: boolean) { labels = on; } };
}

test('a frame says that the view moved when the camera looks from elsewhere or through another lens, whoever moved it', () => {
  const { draw, cameraState, cam } = view();
  cameraState.az += .0001;
  assert.equal(draw(), true);
  assert.equal(draw(), false);
  cam.setViewOffset(800, 600, 1, 0, 800, 600); cam.updateProjectionMatrix();
  assert.equal(draw(), true);
  assert.equal(draw(), false);
});

test('a frame says that the view moved when its shadows fall otherwise: a front, a wall, a piece', () => {
  const { draw, shade } = view();
  shade('a door a little further open');
  assert.equal(draw(), true);
  assert.equal(draw(), false);
});

test('a frame says so while the labels follow something on the page that moves', () => {
  const { draw, label } = view();
  label(true);
  assert.equal(draw(5), true);
  label(false);
  assert.equal(draw(), false);
});

test('what follows the picture on the page is put in place for the frame just drawn, and says whether it moved', () => {
  const { draw, cameraState, cam, followers } = view(), seen: number[] = [];
  let moved = true;
  followers.add(() => { seen.push(cam.matrixWorld.elements[12]!); return moved; });
  assert.equal(draw(), true);
  moved = false;
  assert.equal(draw(), false);
  cameraState.az += .5;
  draw();
  assert.notEqual(seen[2], seen[1], 'it saw where the camera had come to');
  assert.equal(seen[2], cam.matrixWorld.elements[12]);
});

test('a frame says so while a fitting let go settles into its place', () => {
  const { draw, renderState } = view();
  renderState.settling = [{ group: new THREE.Group(), dx: 10, dy: 0, lift: 2, start: 1000 / 60 * 2 }] as never;
  assert.equal(draw(20), true);
  assert.equal(draw(2), false);
});

test('a frame says what the moods of the scene answer, and each of them has its turn', () => {
  const { draw, hooks } = view(), ran: string[] = [];
  let fading = true;
  hooks.add(() => { ran.push('fades'); return fading; }).add(() => { ran.push('stands'); return false; });
  assert.equal(draw(), true);
  fading = false;
  assert.equal(draw(), false);
  assert.deepEqual(ran, ['fades', 'stands', 'fades', 'stands']);
});

test('a frame says so until every image has arrived, or cannot be had', () => {
  const { draw, page, asked } = view(), arrived: unknown[] = [];
  loadImage(page, 'oak.webp', image => arrived.push(image)); loadImage(page, 'ash.webp', image => arrived.push(image));
  assert.equal(draw(300), true);
  asked[0]!.onload();
  assert.equal(draw(), true);
  asked[1]!.onerror();
  assert.equal(draw(), false);
  assert.deepEqual(arrived, [asked[0], null]);
});

test('clothes sway while the view is drawn and hang still, as they were made, before it rests', () => {
  const { draw, renderState } = view(), pivot = new THREE.Group();
  renderState.garments = [{ pivot, sp: { tiltZ: .02, rotY: 1.4, omega: 3, ph1: 1, ph2: 2 } }] as never;
  draw(60);
  assert.notEqual(pivot.rotation.z, .02);
  assert.equal(draw(1, false), false, 'by themselves they do not keep the view drawing');
  draw(60, true);
  assert.deepEqual([pivot.rotation.x, pivot.rotation.y, pivot.rotation.z].map(Math.abs), [0, 1.4, .02]);
});

test('clothes hang still for who asks for less motion', () => {
  const { draw, renderState } = view({ reduced: true }), pivot = new THREE.Group();
  renderState.garments = [{ pivot, sp: { tiltZ: .02, rotY: 1.4, omega: 3, ph1: 1, ph2: 2 } }] as never;
  draw(60);
  assert.equal(pivot.rotation.z, .02);
});

test('the outline of what Finish colours says that it fades until it is gone', () => {
  const { draw, hooks, scene } = view(), piece = new THREE.Group(), board = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial());
  piece.userData.wardrobe = 1; board.material.userData.finishZone = 'carcass'; piece.add(board); scene.add(piece);
  const panel = { dataset: { zone: 'carcass', pulse: '1' } }, at: Record<string, unknown> = {
    '#app': { classList: { contains: () => true } }, '#left': { dataset: { contextSection: 'fronts' } }, '#fins': { querySelector: () => panel, querySelectorAll: () => [] } };
  bindFinishFocus({ dom: { $: (name: string) => at[name] }, renderState: { wardrobeGroups: [piece], buildStamp: 1 }, resources: { frameHooks: hooks, scene },
    model: { scene: { wardrobes: [{}], activeWardrobe: 1 } }, lifetime: createEditorLifetime() } as unknown as Parameters<typeof bindFinishFocus>[0]);
  assert.equal(draw(85), true);
  assert.equal(draw(20), false);
  panel.dataset.pulse = '2';
  assert.equal(draw(), true, 'another part is outlined');
});
