// A front with a damper is caught near the end of its way shut and let in slowly; one without goes shut as it always has.
import { PLATFORM_STUDIO } from '../helpers/platform-catalog';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Group } from 'three';
import { createFrontAnimation, registerFront } from '../../src/view-3d/presentation/front-animation';
import { createFrontMotionState } from '../../src/view-3d/presentation/front-motion-state';
import type { EditorDesign } from '../../src/design/domain/wardrobe/editor-design';

const STEP = 1 / 60;
/** Drawers side by side with nothing in their way, some with a damper, moved frame by frame. */
function drawers(...damped: boolean[]) {
  const cabinet = new Group(), motion = createFrontMotionState(), animate = createFrontAnimation(PLATFORM_STUDIO, motion);
  const items = damped.map((_, i) => ({ k: 'drawer', id: `d${i}` }));
  const pivots = damped.map((damper, i) => {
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
  frame();
  return { motion, frame, at, keys, run };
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
