import assert from 'node:assert/strict';
import test from 'node:test';
import { Window } from 'happy-dom';
import { keepEarlyLines } from '../../src/website/presentation/early-lines';

// The first touch on a page loads the Sketch, and on a phone that touch is often the first line: it must not be lost.
const drawing = () => {
  const window = new Window(), doc = window.document as unknown as Document;
  doc.body.innerHTML = '<svg class="sk-svg"></svg>';
  const svg = doc.querySelector('svg') as SVGSVGElement;
  // On screen two pixels are one centimetre; the page has no layout here, so the test says so itself.
  Object.assign(svg, { getScreenCTM: () => ({ inverse: () => .5 }), setPointerCapture: () => {} });
  const pointer = (type: string, x: number, y: number) => svg.dispatchEvent(Object.assign(
    new window.Event(type, { bubbles: true, cancelable: true }), { clientX: x, clientY: y, pointerId: 1, pointerType: 'touch', button: 0 }) as unknown as Event);
  return { svg, pointer };
};
Object.assign(globalThis, { DOMPoint: class {
  constructor(readonly x: number, readonly y: number) {}
  matrixTransform(scale: number) { return { x: this.x * scale, y: this.y * scale }; }
} });

test('a line drawn while the Sketch loads shows as ink and is given to it, y up', async () => {
  const { svg, pointer } = drawing(), early = keepEarlyLines(svg);
  pointer('pointerdown', 100, 20); pointer('pointermove', 100, 60); pointer('pointerup', 100, 200);
  assert.equal(svg.querySelectorAll('path').length, 1, 'its ink');
  assert.deepEqual(await early.take(), [{ path: [{ x: 50, y: -10 }, { x: 50, y: -30 }, { x: 50, y: -100 }], touch: true }]);
});

test('a line still being drawn is waited for; one the phone took over is dropped', async () => {
  const { svg, pointer } = drawing(), early = keepEarlyLines(svg);
  pointer('pointerdown', 0, 0); pointer('pointercancel', 0, 10);
  assert.equal(svg.querySelectorAll('path').length, 0, 'no ink of a dropped line');
  pointer('pointerdown', 0, 0);
  const taken = early.take();
  pointer('pointermove', 40, 0); pointer('pointerup', 80, 0);
  assert.deepEqual((await taken).map(line => line.path.length), [3]);
  pointer('pointerdown', 0, 0); pointer('pointerup', 80, 0);
  assert.equal((await taken).length, 1, 'then the Sketch itself has the pen');
});
