// What stands on the page beside the 3D view's picture: put in its place after each drawing, and in no frames of its own.
import { page } from '../helpers/browser-page';
import test from 'node:test';
import assert from 'node:assert/strict';
import { createPieceMarks } from '../../src/kit/presentation/piece-marks';
import { createDoorMarks } from '../../src/doors/presentation/door-marks';
import { createMeasureTool } from '../../src/editor/presentation/measure-tool';
import { createEditorLifetime } from '../../src/kit/presentation/viewport/editor-lifetime.js';

/** A view whose picture shows everything `at` px further to the right, and what follows it. */
function view() {
  const box = page.window.document.createElement('div'), followers = new Set<() => boolean>(), before = page.goesOn.timers;
  page.window.document.body.append(box);
  let at = 0;
  return { box, followers, x: (x: number) => x + at,
    turn(by: number) { at += by; },
    /** Puts all in its place, as after a drawing; answers whether any of it moved. */
    placed: () => [...followers].map(place => place()).some(Boolean),
    ownFrames: () => page.goesOn.timers - before };
}
/** They move with the picture and stand still with it; put away, they follow no more. */
function follows({ followers, turn, placed, ownFrames }: ReturnType<typeof view>, putAway: () => void) {
  assert.equal(followers.size, 1);
  placed();
  assert.equal(placed(), false);
  turn(10);
  assert.equal(placed(), true);
  assert.equal(placed(), false);
  assert.equal(ownFrames(), 0);
  putAway();
  assert.equal(followers.size, 0);
}

test('the ticks on picked pieces follow the picture', () => {
  const on = view(), marks = createPieceMarks(on.box, () => ({ x: on.x(100), y: 80 }), on.followers);
  marks.show([1, 2]);
  follows(on, () => { marks.show([]); });
});

test('the marks of Fronts follow the picture', () => {
  const on = view(), nothing = () => {}, area = { x0: 0, x1: 100, y0: 0, y1: 200 };
  const marks = createDoorMarks({ view: on.box, followers: on.followers, frontScreen: (x, y) => ({ x: on.x(x), y: 300 - y, behind: false }), size: () => ({ w: 100, h: 200, d: 60 }), foot: () => 0,
    choose: nothing, board: nothing, slide: nothing, drag: nothing, step: nothing });
  marks.show({ columns: [{ key: 'a', area, top: [{ x: 0, y: 200 }, { x: 100, y: 200 }], open: true, chosen: false }], misfits: [], faults: [], placing: null } as Parameters<typeof marks.show>[0]);
  follows(on, () => { marks.show(null); });
});

test('a measure follows the picture', () => {
  const on = view(), lifetime = createEditorLifetime(), spot = (p: { x: number; y: number }) => ({ x: on.x(p.x), y: p.y, behind: false });
  const surface = (e: PointerEvent) => ({ point: { x: e.clientX, y: e.clientY, z: 0 }, normal: { x: 0, y: 0, z: 1 }, corner: null, edge: null });
  const measure = createMeasureTool({ view: on.box, keys: page.window, lifetime, followers: on.followers, closePanel() {},
    picking: { measureAt: surface, screenAt: spot, screenLine: (from, to) => ({ a: spot(from), b: spot(to), cutA: false, cutB: false }), viewCopy: () => 1 } });
  measure.start();
  const pointer = (type: string, x: number) => new page.window.PointerEvent(type, { clientX: x, clientY: 50, pointerType: 'mouse', buttons: 1 });
  assert.ok(measure.grab(pointer('pointerdown', 10)));
  measure.move(pointer('pointermove', 120)); measure.end();
  follows(on, () => { measure.stop(); });
  lifetime.dispose();
});
