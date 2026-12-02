import { test } from 'node:test';
import assert from 'node:assert/strict';
import { wheelZoom } from '../../src/presentation/viewport/wheel-zoom';
import { bindCanvasWheel } from '../../src/presentation/editor/bindings/canvas.js';

const event = (deltaY: number, deltaMode = 0, ctrlKey = false) => ({ deltaY, deltaMode, ctrlKey });
const near = (a: number, b: number) => assert.ok(Math.abs(a - b) < 1e-10, `${a} != ${b}`);

test('fine scroll gives nearly three times the travel and a shorter easing time in either direction', () => {
  for (const delta of [1, 3, 10]) {
    const zoom = wheelZoom(event(delta), 800)!, reverse = wheelZoom(event(-delta), 800)!;
    assert.ok(Math.log(zoom.factor) / (delta * .0015) > 2.5);
    assert.ok(Math.log(10) / zoom.response < .052, '90% of the requested travel arrives within 52 ms');
    near(zoom.factor * reverse.factor, 1);
    near(zoom.response, reverse.response);
  }
});

test('faster scrolling always travels further, smoothly meeting normal wheel sensitivity', () => {
  let previous = 1;
  for (let delta = .25; delta <= 100; delta += .25) {
    const zoom = wheelZoom(event(delta), 800)!;
    assert.ok(zoom.factor > previous, `${delta} px must not zoom less than a smaller movement`);
    previous = zoom.factor;
  }
  for (const delta of [100, 120, 400, -100, -400]) {
    const zoom = wheelZoom(event(delta), 800)!;
    near(zoom.factor, Math.exp(Math.max(-.35, Math.min(.35, delta * .0015))));
    assert.equal(zoom.response, 18);
  }
});

test('line/page scrolling and Ctrl-wheel retain their existing response; empty or invalid input is ignored', () => {
  near(wheelZoom(event(3, 1), 800)!.factor, Math.exp(48 * .0015));
  near(wheelZoom(event(-1, 2), 800)!.factor, Math.exp(-.35));
  near(wheelZoom(event(3, 0, true), 800)!.factor, Math.exp(3 * .0015));
  assert.equal(wheelZoom(event(3, 0, true), 800)!.response, 18);
  for (const delta of [0, NaN, Infinity, -Infinity]) assert.equal(wheelZoom(event(delta), 800), null);
});

test('canvas scrolling keeps pointer focus, ignores horizontal-only input and cannot interrupt a drag', () => {
  let handler: (e: ReturnType<typeof event> & { preventDefault(): void }) => void = () => {};
  let cancelled = 0;
  const calls: unknown[][] = [], interactionState: { drag: null | { started: boolean } } = { drag: null };
  bindCanvasWheel({ dom: {}, resources: { cv: { clientHeight: 800 } }, interactionState,
    camera: { cameraZoom: (...args: unknown[]) => calls.push(args) }, interactions: { cancelMovement: () => cancelled++ },
    lifetime: { listen: (_target: unknown, _name: string, fn: typeof handler) => { handler = fn; } } } as never);
  handler({ ...event(0), preventDefault() {} });
  assert.equal(cancelled, 0); assert.equal(calls.length, 0);
  const scroll = { ...event(-3), preventDefault() {} };
  handler(scroll);
  assert.equal(cancelled, 1); assert.equal(calls[0]![1], scroll);
  assert.ok(Number(calls[0]![2]) > 50);
  interactionState.drag = { started: true };
  handler(scroll);
  assert.equal(cancelled, 1); assert.equal(calls.length, 1);
});
