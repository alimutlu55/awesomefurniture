import '../helpers/install-platform';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createEditorState } from '../../src/application/projects/editor-state';
import { createWardrobeGeometry } from '../../src/domain/geometry/wardrobe-geometry.js';
import { PANEL as T } from '../fixtures/platform-carcass';
import { partKey, partWorkBox, PART_CONTEXT_CM, PART_MIN_CM } from '../../src/presentation/editor/part-framing';
import { catalogPort } from '../../src/domain/catalog/catalog-port';
import { platformCatalog } from '../../src/domain/catalog/platform-catalog';
const platformPort = catalogPort(platformCatalog());

/** On a phone a chosen part is framed close with its gaps: the box the camera fits. */
function wardrobe(angle = 0) {
  const state = { ...createEditorState(platformPort), w: 200, h: 230, d: 60, n: 2, doors: 'none', open: true } as ReturnType<typeof createEditorState>;
  state.secs = [[], [{ k: 'drawer', h: 20, y: 0 }]] as typeof state.secs;
  const geometry = createWardrobeGeometry(() => state), ws = geometry.widths();
  state.dividers = [{ i: 0, orientation: 'horizontal', x0: 0, x1: ws[0]!, y: 40 }, { i: 0, orientation: 'horizontal', x0: 0, x1: ws[0]!, y: 80 },
    { i: 0, orientation: 'horizontal', x0: 0, x1: ws[0]!, y: 120 }] as typeof state.dividers;
  return { cabinet: { id: 1, x: 50, y: 0, z: -20, angle, state }, geometry, ws };
}
const close = (a: number, b: number, what: string) => assert.ok(Math.abs(a - b) < 1e-6, what + ': ' + a + ' vs ' + b);

test('nothing chosen, nothing framed', () => {
  const { cabinet, geometry } = wardrobe();
  assert.equal(partKey(cabinet), null);
  assert.equal(partWorkBox(cabinet, geometry), null);
});

test('a shelf is framed with the gaps above and below it, across its bay, at the front', () => {
  const { cabinet, geometry, ws } = wardrobe();
  cabinet.state.divider = 1; cabinet.state.sel = 0;
  assert.equal(partKey(cabinet), '1:board:1');
  const box = partWorkBox(cabinet, geometry)!, gap = 40 - 2 * (T / 2);
  close(box.h, T + 2 * gap, 'the board and both gaps (each under the cap)');
  close(box.w, ws[0]!, 'the width of its bay');
  close(box.y, geometry.interiorFloor() + 80, 'centred on the board');
  close(box.x, 50 + (T + ws[0]! / 2) - 100, 'over its bay');
  assert.ok(box.z > -20 + 30 - box.d - 1e-6 && box.z < -20 + 30, 'at the front of the cabinet: ' + box.z);
});

test('a fitting with a tall space above keeps only part of it, so it stays large on screen', () => {
  const { cabinet, geometry } = wardrobe();
  cabinet.state.sel = 1; cabinet.state.item = 0;
  assert.equal(partKey(cabinet), '1:item:1:0');
  const m = geometry.itemMeasurements(1, 0)!, g = geometry.itemGeom(1, 0)!, box = partWorkBox(cabinet, geometry)!;
  assert.ok(m.gapAbove > PART_CONTEXT_CM, 'the space above is tall: ' + m.gapAbove);
  close(box.h, g.y1 - g.y0 + Math.min(m.gapBelow, PART_CONTEXT_CM) + PART_CONTEXT_CM, 'its own height, its gap below and the capped gap above');
  assert.ok(box.w >= PART_MIN_CM && box.h >= PART_MIN_CM);
});

test('a turned cabinet turns the box with it', () => {
  const straight = wardrobe(0), turned = wardrobe(90);
  for (const w of [straight, turned]) { w.cabinet.state.divider = 1; w.cabinet.state.sel = 0; }
  const a = partWorkBox(straight.cabinet, straight.geometry)!, b = partWorkBox(turned.cabinet, turned.geometry)!;
  // A quarter turn: across the front becomes along -z, out of the front becomes +x.
  close(b.x - 50, a.z + 20, 'out of the front');
  close(b.z + 20, -(a.x - 50), 'across the front');
  close(b.y, a.y, 'the same height');
});
