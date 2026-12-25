// The 2D plan on its page (editor/presentation/studio-2d-planner.ts): what is put there follows the furniture, and is put
// there again only when it changed.
import test from 'node:test';
import type { EditorDesign } from '../../src/design/domain/wardrobe/editor-design';
import assert from 'node:assert/strict';
import { wardrobe } from '../helpers/design-setting-samples';
import { PLATFORM_STUDIO } from '../helpers/platform-catalog';
import { rectangleStudio } from '../../src/design/domain/studio/studio-templates';
import { createStudio2DPlanner, type Studio2DPlannerPorts } from '../../src/editor/presentation/studio-2d-planner';

/** An element that keeps its markup, counts how often it is written, and has every element it is asked for. */
class FakeElement {
  writes = 0; hidden = false; readonly style = {};
  private markup = '';
  private readonly parts = new Map<string, FakeElement>();
  get innerHTML() { return this.markup; }
  set innerHTML(markup: string) { this.markup = markup; this.writes++; }
  querySelector(selector: string) { return this.parts.get(selector) ?? this.parts.set(selector, new FakeElement()).get(selector)!; }
  querySelectorAll() { return []; }
  getBoundingClientRect() { return { left: 0, top: 0, right: 800, bottom: 600, width: 800, height: 600 }; }
  get ownerDocument() { return { defaultView: null, getElementById: () => null }; }
  setAttribute() { /* Not looked at here. */ }
  appendChild() { /* Not looked at here. */ }
  append() { /* Not looked at here. */ }
  addEventListener() { /* Not looked at here. */ }
  getContext() { return null; }
}

/** A plan of a room with one piece in it, turned by `angle`. */
function plan(state: EditorDesign, angle = 0) {
  const page = new FakeElement(), made: FakeElement[] = [], piece = { id: 7, name: 'Wardrobe', x: 40, y: 0, z: 10, angle, state };
  const create = () => { const element = new FakeElement(); made.push(element); return element; };
  const scene = { studio: rectangleStudio(500, 400), wardrobes: [piece], activeWardrobe: 7 };
  const before = globalThis.window;
  globalThis.window = {} as never;
  try {
    const planner = createStudio2DPlanner({
      studioCtx: PLATFORM_STUDIO, dom: { $: (selector: string) => page.querySelector(selector), document: { createElement: create, getElementById: () => null } },
      model: { scene, snapshot: () => '', restore: () => undefined }, sceneCommands: {}, history: { begin: () => undefined }, selectionState: {},
      callbacks: { selectionChanged: () => undefined, clearFurnitureFocus: () => undefined }, listen: () => undefined, observe: () => undefined,
    } as unknown as Studio2DPlannerPorts);
    return { planner, piece, furniture: made[0]!.querySelector('#sp2d-svg').querySelector('#sp2d-furniture') };
  } finally { globalThis.window = before; }
}
/** The lines drawn for the partitions, each as the piece's own x of its two ends. */
const partitions = (markup: string, { x, z, angle }: { x: number; z: number; angle: number }) =>
  [...markup.matchAll(/<line x1="([^"]+)" y1="([^"]+)" x2="([^"]+)" y2="([^"]+)" class="sp2d-furn-bay"/g)].map(([, ...ends]) => {
    const [x1, z1, x2, z2] = ends.map(Number) as [number, number, number, number], turn = angle * Math.PI / 180;
    return [[x1, z1], [x2, z2]].map(([px, pz]) => Math.round(((px! - x) * Math.cos(turn) - (pz! - z) * Math.sin(turn)) * 1000) / 1000);
  });

for (const angle of [0, 90, 35]) {
  test(`the plan draws each partition where it stands, also in a piece turned by ${angle}°`, () => {
    const { planner, piece, furniture } = plan({ ...wardrobe(), w: 155.4, n: 2, wt: [2, 1, 1, 1, 1, 1] }, angle);
    planner.render();
    // Sections of 100 and 50 cm between three boards of 1.8 cm: the board between them has its middle at 102.7 cm, and the
    // piece at 77.7.
    assert.deepEqual(partitions(furniture.innerHTML, piece), [[25, 25]]);
  });
}

test('the plan follows a partition that moves, and leaves the furniture alone while it stays the same', () => {
  const { planner, piece, furniture } = plan({ ...wardrobe(), w: 155.4, n: 2, wt: [2, 1, 1, 1, 1, 1] });
  planner.render();
  const was = furniture.innerHTML;
  planner.render(); planner.zoomIn();
  assert.equal(furniture.writes, 1);
  piece.state = { ...piece.state, wt: [1, 1, 1, 1, 1, 1] };
  planner.render();
  assert.equal(furniture.writes, 2);
  assert.notEqual(furniture.innerHTML, was);
  assert.deepEqual(partitions(furniture.innerHTML, piece), [[0, 0]]);
});
