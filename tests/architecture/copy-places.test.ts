import { PLATFORM_STUDIO } from '../helpers/platform-catalog';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createEditorModel } from '../../src/ideas/application/projects/session-start';
import { createEditorState } from '../../src/furniture/application/projects/editor-state';
import { createDesignCommands } from '../../src/planner/application/commands/design-commands';
import { createSceneCommands } from '../../src/layout/application/commands/scene-commands';
import { createWardrobeGeometry } from '../../src/furniture/domain/geometry/wardrobe-geometry';
import { SHAPE_TEMPLATES, createFromTemplate } from '../../src/furniture/domain/wardrobe/shape/shape-templates';

import { FITTINGS } from '../../src/design/domain/wardrobe/fittings';
import type { EditorDesign, EditorDivider, EditorItem } from '../../src/design/domain/wardrobe/editor-design';
import { plinthOf, wardrobePanelThickness } from '../../src/furniture/domain/wardrobe/carcass';
import { rectangleStudio } from '../../src/design/domain/studio/studio-templates';
import { studioContext } from '../../src/catalogue/domain/studio-context';
import { platformCatalog } from '../../src/setup/domain/platform-catalog';
import { pieceOf } from '../helpers/worked';
import { chooseInside } from '../../src/editing/application/projects/editor-scene';

/** Duplicate puts a copy where its original's way of standing is repeated, never somewhere unrelated (copy-places.ts). */
const port = studioContext(platformCatalog());
function piece(n: number, secs: EditorItem[][] = [], over: Partial<EditorDesign> = {}) {
  const s: EditorDesign = Object.assign(createEditorState(port), { w: n * 90, h: 230, n, wt: Array(n).fill(1), secs: Array.from({ length: n }, (_, i) => secs[i] ?? []),
    dividers: [], doors: 'none' as const }, over), on = pieceOf(s);
  const said: string[] = [];
  const commands = createDesignCommands(PLATFORM_STUDIO, () => on, { report: (m: string) => { said.push(m); } }, { fittings: undefined, items: port, limits: port.limits });
  const g = createWardrobeGeometry(PLATFORM_STUDIO, () => s);
  const shelf = (i: number, y: number, more: Partial<EditorDivider> = {}) => {
    const w = g.widths()[i]!;
    s.dividers.push({ i, orientation: 'horizontal', x0: 0, x1: w, y, area: { x0: 0, x1: w, y0: 0, y1: 200 }, ...more });
  };
  const upright = (i: number, x: number, y0: number, y1: number) => { s.dividers.push({ i, orientation: 'vertical', x, y0, y1, want: y1 }); };
  const copyBoard = (index: number) => { chooseInside(on, { divider: index, item: -1 }); commands.duplicateDivider(); return s.dividers[on.chosen.divider]!; };
  const copyFitting = (i: number, j: number) => { chooseInside(on, { bay: i, item: j, divider: -1 }); commands.duplicateItem(); const { bay, item } = on.chosen, q = g.computeLayout(bay)[item]!; return { bay, y: q.relY0, h: q.h, x: q.x0, w: q.w }; };
  const under = (index: number) => g.dividerMeasurements(index)!.before;
  return { s, on, g, said, shelf, upright, copyBoard, copyFitting, under };
}
/** One bay, three bays, and a piece of every shape (a sloped, stepped or under-stairs top). */
const LAYOUTS: (() => ReturnType<typeof piece>)[] = [() => piece(1), () => piece(3), ...SHAPE_TEMPLATES.map(q => q.id).filter(id => id !== 'regular').map(template => () => {
  const s = createEditorState(port), made = createFromTemplate(template, { studioCtx: PLATFORM_STUDIO, w: 270, h: 230, maxN: 6, thickness: wardrobePanelThickness(PLATFORM_STUDIO, s), plinth: plinthOf(s) });
  return piece(made.n, [], { w: 270, shape: made.shape, n: made.n, wt: made.wt });
})];
const near = (a: number, b: number, what = '') => assert.ok(Math.abs(a - b) < .06, `${what} ${a} ≈ ${b}`);

test('a shelf copies up with the clear distance it has under it, again and again', () => {
  const p = piece(3);
  p.shelf(0, 30);
  const gap = p.under(0);
  for (let n = 1; n <= 4; n++) { assert.equal(p.copyBoard(n - 1).i, 0); near(p.under(n), gap, `shelf ${n + 1}`); }
  // The lowest one again: past the row it started, not on top of it.
  assert.ok(p.copyBoard(0).y! > p.s.dividers[4]!.y!);
  near(p.under(5), gap);
});

test('a shelf with no room to repeat over it goes to the next bay at its own height, then the one after', () => {
  const p = piece(3);
  p.shelf(0, 150);
  assert.deepEqual([p.copyBoard(0), p.copyBoard(1)].map(d => [d.i, d.y]), [[1, 150], [2, 150]]);
  near(p.s.dividers[1]!.x1!, p.g.widths()[1]!);
  assert.equal(p.on.chosen.bay, 2, 'the copy is chosen, in its own bay');
});

test('the other side of a partition is next door: same bay, same height, filling that side', () => {
  const p = piece(2), w = p.g.widths()[0]!;
  p.upright(0, w / 2, 0, p.g.ceilingTop(0, 0, w));
  p.shelf(0, 150, { x1: w / 2 - .9 });
  const copy = p.copyBoard(1);
  assert.deepEqual([copy.i, copy.y], [0, 150]);
  near(copy.x0!, w / 2 + .9); near(copy.x1!, w);
});

test('in a single bay a shelf in the middle halves the room nearest it', () => {
  const p = piece(1);
  p.shelf(0, 115);
  const copy = p.copyBoard(0), m = p.g.dividerMeasurements(1)!;
  assert.ok(copy.y! > 115);
  assert.ok(Math.abs(m.before - m.after) < .11, 'the same room under it and over it, to the millimetre');
});

test('a shelf made shorter keeps its length and the side it stands against; pins stay where they can', () => {
  const p = piece(1);
  p.shelf(0, 30, { x1: 50 });
  assert.deepEqual([p.copyBoard(0).x0, p.s.dividers[1]!.x1], [0, 50]);
  const q = piece(2);
  q.shelf(0, 30, { held: 'pins' });
  assert.equal(q.copyBoard(0).held, 'pins');
});

test('a partition repeats its distance from the left, and its place in the next bay', () => {
  const p = piece(1, [], { w: 150 }), top = p.g.ceilingTop(0, 0, 100);
  p.upright(0, 40, 0, top);
  near(p.copyBoard(0).x!, 80.9);
  const q = piece(2), w = q.g.widths()[0]!;
  q.upright(0, w / 2, 0, top);
  const copy = q.copyBoard(0);
  assert.equal(copy.i, 1); near(copy.x!, w / 2); near(copy.y1!, top);
});

test('drawers stack on the drawers over them; a fitting with room under it keeps that room', () => {
  const drawer = { k: 'drawer', h: 22 } as EditorItem, p = piece(2, [[{ ...drawer }, { ...drawer }, { ...drawer }]]);
  assert.deepEqual(p.copyFitting(0, 0), { bay: 0, y: 66, h: 22, x: 0, w: p.g.widths()[0]! });
  assert.deepEqual([p.on.chosen.item, p.s.secs[0]!.length], [3, 4], 'listed bottom to top');
  const q = piece(2, [[{ ...drawer, y: 40 }]]);
  assert.equal(q.copyFitting(0, 0).y, 102, 'forty under it, forty under the copy');
});

test('a rail with nothing over it goes to the next bay at the same height, whole', () => {
  const p = piece(3, [[{ k: 'short', h: 100, y: 110 } as EditorItem]]);
  for (const bay of [1, 2]) { const copy = p.copyFitting(bay - 1, 0); assert.deepEqual([copy.bay, copy.y, copy.h], [bay, 110, 100]); }
  const full = piece(1, [[{ k: 'long', h: 160 } as EditorItem]]), before = JSON.stringify(full.s.secs);
  full.copyFitting(0, 0);
  assert.equal(JSON.stringify(full.s.secs), before);
  assert.deepEqual(full.said, ['No room in this piece for another of this item']);
});

test('something standing on a shelf is copied onto the next shelf up, standing the same way', () => {
  const p = piece(1, [[{ k: 'shoe', h: 25, y: 0 } as EditorItem]]);
  p.shelf(0, 30); p.shelf(0, 80);
  const copy = p.copyFitting(0, 0);
  near(copy.y, p.g.dividerRect(p.s.dividers[0]!).y1);
});

test('a copy is made lower only where nothing takes it whole, and says so', () => {
  const p = piece(1, [[{ k: 'folded', h: 40 } as EditorItem, { k: 'long', h: 150, y: 70 } as EditorItem]], { h: 235 });
  const free = p.g.itemFreeAbove(0, 0), copy = p.copyFitting(0, 0);
  near(copy.h, free);
  assert.match(p.said[0]!, /^The copy is \d+(\.\d+)? cm high/);
});

test('every kind, in every shape, copied over and over: whole, in place, and nothing else moves', () => {
  let copies = 0;
  for (const make of LAYOUTS) for (const { key: k } of FITTINGS) for (const [w, y] of [[undefined, 0], [undefined, 35], [40, 0]] as const) {
    const p = make(), item = { ...p.g.newItem(k, p.g.usualHeight(k)), y, ...(w ? { w, ax: 'l' } : {}) } as EditorItem;
    p.s.secs[0] = [item];
    if (!p.g.sectionLayoutValid(0)) continue;
    if (p.s.n > 1) p.shelf(1, 60);
    for (let n = 0; n < 8; n++) {
      const before = p.s.secs.map(sec => [...sec]), was = p.g.computeLayout.bind(null), places = p.s.secs.map((_, i) => was(i));
      const h = p.s.secs[p.on.chosen.bay]![Math.max(0, p.on.chosen.item)]!.h, said = p.said.length;
      const copy = p.copyFitting(p.on.chosen.bay, Math.max(0, p.on.chosen.item));
      if (p.said.length > said && /^No room/.test(p.said[said]!)) break;
      copies++;
      assert.ok(copy.h === h || /^The copy is/.test(p.said[said] ?? ''), `${k}: keeps its height`);
      p.s.secs.forEach((sec, i) => {
        assert.ok(p.g.sectionLayoutValid(i), `${k} bay ${i}`);
        const now = p.g.computeLayout(i);
        before[i]!.forEach((it, j) => near(now[sec.indexOf(it)]!.relY0, places[i]![j]!.relY0, `${k} stays`));
      });
    }
  }
  assert.ok(copies > 100, `${copies} copies`);
});

test('boards copied over and over stay valid and inside their openings, under a slope too', () => {
  let sloped = 0;
  for (const [n, make] of LAYOUTS.entries()) for (const y of [20, 75, 140, 190]) {
    const p = make();
    p.shelf(0, y);
    if (!p.g.dividerValid(p.s.dividers[0]!, 0)) continue;
    if (n > 1) sloped++;
    for (let c = 0; c < 12 && !p.said.length; c++) p.copyBoard(p.s.dividers.length - 1);
    p.s.dividers.forEach((d, j) => assert.ok(p.g.dividerValid(d, j), `${n} ${y} ${j}`));
    assert.ok(p.s.dividers.length > 1, `${n} ${y}`);
  }
  assert.ok(sloped > 4);
});

test('a wardrobe is copied beside itself, then along its own wall, before another wall is used', () => {
  const model = createEditorModel(port, { wardrobes: [], activeWardrobe: 0, nextWardrobeId: 1, studio: rectangleStudio(500, 700) });
  const commands = createSceneCommands(() => model.scene, { studioCtx: port });
  const first = commands.addCabinet(false, undefined, undefined, { placementWall: 'w1', w: 120 })!;
  const copies = [commands.addCabinet(true)!, commands.addCabinet(true)!];
  for (const copy of copies) assert.deepEqual([copy.z, copy.angle], [first.z, first.angle], 'on the same wall');
  assert.deepEqual(copies.map(c => c.x - first.x), [120, -120]);
  // With no room around them, beside it the same way round.
  const open = createEditorModel(port), scene = createSceneCommands(() => open.scene, { studioCtx: port });
  const own = open.scene.wardrobes[0] ?? scene.addCabinet()!;
  const copy = scene.addCabinet(true)!;
  assert.deepEqual([copy.x - own.x, copy.z, copy.angle], [own.state.w + 15, own.z, own.angle]);
});
