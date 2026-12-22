// A front with a damper is caught near the end of its way shut and let in slowly; one without goes shut as it always has.
// And the one front that opens a little and shuts by itself, to show a level a person has just taken.
import { PLATFORM_STUDIO } from '../helpers/platform-catalog';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Group } from 'three';
import { createFrontAnimation, registerFront } from '../../src/presentation/viewport/front-animation';
import { createFrontMotionState } from '../../src/presentation/viewport/front-motion-state';
import type { EditorDesign } from '../../src/domain/wardrobe/editor-design';

const STEP = 1 / 60;
/** Drawers side by side with nothing in their way, some with a damper, moved frame by frame. */
function drawers(...damped: boolean[]) {
  const cabinet = new Group(), motion = createFrontMotionState(), animate = createFrontAnimation(PLATFORM_STUDIO, motion);
  const items = damped.map((_, i) => ({ k: 'drawer', id: `d${i}` }));
  let pivots = damped.map((damper, i) => {
    const pivot = new Group();
    pivot.userData = { wardrobe: 1, item: items[i], damped: damper };
    cabinet.add(pivot);
    registerFront(pivot, cabinet, { kind: 'slide', by: 40 }, [{ x0: i * 50 - 90, x1: i * 50 - 50, y0: 20, y1: 40, z0: 26, z1: 28 }]);
    return pivot;
  });
  const design = { n: 1, w: 200, h: 80, d: 50, secs: [items], wt: [1], dividers: [], doors: 'none' } as unknown as EditorDesign;
  const input = { poseKey: '', pieces: [{ id: 1, name: '', x: 0, y: 0, z: 0, angle: 0, design }] } as never;
  const frame = (advance = STEP) => animate(pivots, input, advance), at = () => pivots.map(p => Math.round(p.position.z / 40 * 1e9) / 1e9), keys = items.map(item => motion.itemKey(1, item as never));
  /** Every place the fronts pass until they rest. */
  const run = () => { const path: number[][] = []; do { frame(); path.push(at()); } while (motion.request() && path.length < 1000); return path; };
  /** The pieces drawn anew, as every change draws them. */
  const redraw = () => { pivots = [...pivots]; frame(); };
  frame();
  return { motion, frame, at, keys, run, redraw };
}

test('a drawer with a damper is slower over its last stretch and rests shut; the one beside it shuts as before', () => {
  const d = drawers(true, false), alone = drawers(false);
  for (const { motion, keys, frame } of [d, alone]) { motion.start(keys, 1); frame(1); frame(1); }
  assert.deepEqual(d.at(), [1, 1]);
  d.motion.start(d.keys, 0); alone.motion.start(alone.keys, 0);
  const path = d.run(), before = alone.run();
  assert.deepEqual(before.map(([z]) => z), path.slice(0, before.length).map(([, z]) => z), 'the undamped one goes as it goes alone');
  assert.deepEqual(path.at(-1), [0, 0]);
  const shut = (i: number) => path.findIndex(row => row[i]! < 1e-6);
  assert.ok(shut(0) > shut(1) * 1.3, `${shut(0)} frames against ${shut(1)}`);
  for (let i = 1; i < path.length; i++) assert.ok(path[i]![0]! <= path[i - 1]![0]!, 'it never goes back out');
  const near = path.findIndex(row => row[0]! < .1);
  assert.deepEqual(path.slice(0, 20), path.slice(0, 20).map(([, z]) => [z, z]), 'and until the damper takes hold it goes with the other');
  assert.ok(path[near - 1]![0]! - path[near]![0]! < .02, 'where a push ends it is already slow');
});

test('opening is the same with a damper or without, and with reduced motion a front is there at once', () => {
  const d = drawers(true, false);
  d.motion.start(d.keys, 1);
  for (const [damped, plain] of d.run()) assert.equal(damped, plain);
  d.motion.start(d.keys, 0);
  d.frame(1);
  assert.deepEqual(d.at(), [0, 0]);
  assert.equal(d.motion.request(), null);
});

test('a peek opens one front a little and shuts it, once, and only where all is still', () => {
  const { motion, keys, at, frame, run, redraw } = drawers(true, true), peek = () => motion.peek(() => ['1:door:none', ...keys]);
  peek(); frame();
  assert.equal(motion.request(), null, 'it waits for the piece to be drawn anew');
  redraw();
  const path = run(), most = Math.max(...path.map(row => row[0]!));
  assert.ok(most > .15 && most < .5, `opens ${most}`);
  assert.deepEqual([path.at(-1), Math.max(...path.map(row => row[1]!))], [[0, 0], 0], 'the first front there is, and no other');
  redraw();
  assert.equal(motion.request(), null, 'once');
  // Not over fronts a person has open or is moving.
  motion.start([keys[1]!], 1); run();
  peek(); redraw();
  assert.equal(motion.request(), null);
  motion.start([keys[1]!], 0); run();
  // A press on the view ends it: the front is shut at once.
  peek(); redraw();
  for (let i = 0; i < 12; i++) frame();
  assert.ok(at()[0]! > 0);
  motion.endPeek(); frame();
  assert.deepEqual([at(), motion.request()], [[0, 0], null]);
});
