import assert from 'node:assert/strict';
import test from 'node:test';
import { Window } from 'happy-dom';
import { keepEarlyLines } from '../../src/website/presentation/early-lines';
import { letPaperScroll } from '../../src/website/presentation/paper-scrolls';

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

test('a finger on the piece draws; on the empty paper round it, it scrolls the page', () => {
  const window = new Window(), doc = window.document as unknown as Document;
  doc.body.innerHTML = '<div><svg><rect class="skc-panel"></rect><rect class="skc-panel"></rect></svg><button></button></div>';
  const card = doc.querySelector('div')!, [left, right] = Array.from(card.querySelectorAll('rect'));
  Object.assign(left!, { getBoundingClientRect: () => ({ left: 100, right: 104, top: 50, bottom: 250 }) });
  Object.assign(right!, { getBoundingClientRect: () => ({ left: 296, right: 300, top: 50, bottom: 250 }) });
  letPaperScroll(card);
  const draws = (x: number, y: number, on: Element = card.querySelector('svg')!) => {
    const touch = Object.assign(new window.Event('touchstart', { bubbles: true, cancelable: true }), { touches: [{ clientX: x, clientY: y }] });
    on.dispatchEvent(touch as unknown as Event);
    return touch.defaultPrevented;
  };
  assert.deepEqual([draws(200, 150), draws(90, 150), draws(200, 40)], [true, true, true], 'in it, or just outside its boards');
  assert.deepEqual([draws(60, 150), draws(340, 150), draws(200, 290)], [false, false, false], 'on the paper');
  assert.equal(draws(200, 150, card.querySelector('button')!), false, 'Undo stays a button');
});
