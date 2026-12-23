// A fitting carried by the pointer over the piece's front: where it would go and what the notice, the pointer and the labels say
// of it, for a move and for a swap, inside the piece, over the gaps between its sections and outside. The piece and its rules
// are the real ones; its front is a centimetre a pixel.
import assert from 'node:assert/strict';
import test from 'node:test';
import type * as THREE from 'three';
import { createEditorModel } from '../../src/ideas/application/projects/session-start';
import { createWardrobeGeometry } from '../../src/furniture/domain/geometry/wardrobe-geometry.js';
import type { ItemKind } from '../../src/design/domain/wardrobe/wardrobe';
import { createEditorGestures } from '../../src/editor/presentation/editor-gestures.js';
import { createInteractionState } from '../../src/editing/presentation/interaction-state.js';
import { PLATFORM_STUDIO } from '../helpers/platform-catalog';
import { chooseInside } from '../../src/editing/application/projects/editor-scene';

type At = { shiftKey?: boolean; altKey?: boolean; pointerType?: string };
type Carried = Omit<ReturnType<typeof createInteractionState>, 'drag'> & { drag: { from: { i: number; j: number }; offsetX: number; offsetY: number; started: boolean } | null };

/** Two sections of 90: in the first a narrow drawer at its floor and folded clothes over it, in the second a drawer. `held` is
 * the fitting carried: by a drag taken at its middle, or by taps. The pointer is given from the floor inside the first section. */
function carrying(held: number, how: 'drag' | 'taps' | 'swap' = 'drag', perPixel = 1) {
  const model = createEditorModel(PLATFORM_STUDIO), state = model.activeCabinet().state;
  chooseInside(model.activeCabinet(), { item: held });
  Object.assign(state, { w: 185.4, h: 200, d: 60, n: 2, doors: 'none', dividers: [], secs: [
    [{ k: 'drawer', h: 22, y: 0, x: 0, w: 40 }, { k: 'folded', h: 28, y: 60, x: 0, w: 90 }], [{ k: 'sdrawer', h: 14, y: 0, x: 45, w: 45 }], [], [], [], []] });
  const geometry = createWardrobeGeometry(PLATFORM_STUDIO, () => state), interaction = createInteractionState() as Carried, item = geometry.itemGeom(0, held)!;
  if (how === 'drag') interaction.drag = { from: { i: 0, j: held }, offsetX: 0, offsetY: 0, started: true };
  else interaction.moveMode = (how === 'swap' ? 'swap' : 'move') as never;
  const classes = new Set<string>(), status = { hidden: true, innerHTML: '', classList: { toggle: (name: string, on: boolean) => { if (on) classes.add(name); else classes.delete(name); } } };
  const cv = { style: { cursor: '' } }, labels = new Map<string, { at: number[]; text: string }>(), camera = { camGoal: {} as object | null }, shown = { outline: {} as Record<string, unknown>, held: false, clear: false };
  const left = -state.w / 2 + 1.8, floor = geometry.interiorFloor();
  const gestures = createEditorGestures({
    studioCtx: PLATFORM_STUDIO, model, geometry, interactionState: interaction, cameraState: camera, camera: { camRelease: () => { camera.camGoal = null; } }, dom: { $: () => status }, resources: { cv },
    picking: { frontPoint: (e: { clientX: number; clientY: number }) => Number.isNaN(e.clientX) ? null : { x: e.clientX * perPixel, y: e.clientY * perPixel } },
    rendering: { holdOverlay: (on: boolean) => { shown.held = on; }, clearPreview: () => { shown.outline = {}; }, updatePreviewOutlines: (outline: Record<string, unknown>) => { shown.outline = outline; },
      drawClearances: (_plan: unknown, _item: unknown, keep: Set<string>) => { shown.clear = true; keep.add('left'); },
      dropPreviewLabels: (keep: Set<string>) => { for (const name of [...labels.keys()]) if (!keep.has(name)) labels.delete(name); },
      setPreviewLabel: (name: string, at: THREE.Vector3, text: string) => { labels.set(name, { at: at.toArray(), text }); } },
  } as unknown as Parameters<typeof createEditorGestures>[0]);
  /** What is seen with the pointer there: the notice, the pointer's shape, and where the fitting would stand. */
  const over = (x: number, y: number, e: At = {}): { says: string; bad: boolean; pointer: string; section?: number; x?: number; y?: number; swapsWith?: number[] } => {
    shown.clear = false;
    gestures.previewAt({ clientX: (x + left) / perPixel, clientY: (y + floor) / perPixel, pointerType: 'mouse', ...e } as never);
    const plan = interaction.previewPlan as unknown as { valid: boolean; to: number; index: number; swap?: boolean; layouts?: Record<number, { x0: number; y0: number }[]> };
    const place = plan.valid && !plan.swap ? plan.layouts![plan.to]![plan.index]! : null, tenth = (n: number) => Math.round(n * 10) / 10 + 0;
    return { says: [...status.innerHTML.matchAll(/<span class="pill">([^<]*)/g)].map(m => m[1]).join(' · '), bad: classes.has('bad'), pointer: cv.style.cursor,
      ...place ? { section: plan.to, x: tenth(place.x0), y: tenth(place.y0 - floor) } : plan.swap ? { swapsWith: [plan.to, plan.index] } : {} };
  };
  return { over, interaction, camera, status, labels, shown, state, item, floor, gestures };
}

test('a fitting carried freely stands where the pointer has it, and the notice says how to end it', () => {
  const c = carrying(0);
  const { says, ...where } = c.over(50.3, 150);
  assert.deepEqual(where, { bad: false, pointer: 'grabbing', section: 0, x: 30.3, y: 139 });
  assert.match(says, /Release · Place · Esc · Cancel$/);
  assert.deepEqual([c.status.hidden, c.shown.held, c.shown.clear, c.camera.camGoal], [false, true, true, null]);
  assert.match(carrying(0, 'taps').over(50, 150).says, /Click · Place · Esc · Cancel$/);
  // Taken off its middle, it keeps that place under the pointer.
  c.interaction.drag!.offsetX = 7; c.interaction.drag!.offsetY = -4;
  assert.deepEqual([c.over(40.3, 150).x, c.over(40.3, 150).y], [13.3, 143]);
});
test('it lines up with what stands in the piece within a few pixels, holds on, and stays free with Alt', () => {
  const at = (x: number, e?: At, perPixel = .1) => { const c = carrying(0, 'drag', perPixel); return c.over(x, 150, e).x; };
  assert.deepEqual([at(20.5), at(20.5, { altKey: true })], [0, .5], 'at the left side');
  assert.deepEqual([at(21.2), at(21.2, { pointerType: 'touch' })], [1.2, 0], 'a finger from farther');
  assert.equal(at(21.9, {}, 1), 0, 'and the farther off the piece is seen');
  const c = carrying(0, 'drag', .1);
  c.over(20.5, 150);
  assert.deepEqual([c.over(21.1, 150).x, c.over(21.6, 150).x, c.over(21.1, 150).x], [0, 1.6, 1.1]);
  const taps = carrying(0, 'taps', .1);
  taps.over(20.5, 150);
  assert.equal(taps.over(21.1, 150).x, 1.1, 'a fitting carried by taps holds nothing');
});
test('it goes to the section the pointer is over, or the nearest one from a gap; at the borders it stops', () => {
  const c = carrying(0), { h } = c.item;
  assert.equal(c.over(90.8, 100).section, 0);
  assert.equal(c.over(91.2, 100).section, 1);
  assert.deepEqual([c.over(-29, 100).x, c.over(210, 100).section, c.over(210, 100).x], [0, 1, 50]);
  assert.equal(c.over(20, -29).says.includes('Outside'), false);
  assert.ok(h > 0);
});
test('more than 30 outside the piece it goes nowhere: letting go there ends the move', () => {
  for (const [x, y] of [[-31, 100], [213, 100], [50, -31], [50, 230], [NaN, 100]] as const) {
    const c = carrying(0), seen = c.over(x, y);
    assert.deepEqual([seen.bad, seen.pointer, seen.section, c.labels.size, c.shown.outline.to], [true, 'not-allowed', undefined, 0, -1], `${x},${y}`);
    assert.equal((c.interaction.previewPlan as unknown as { reason: string }).reason, 'Outside the wardrobe: releasing here cancels the move.');
  }
});
test('where it does not go, a label at the pointer says why, and it goes away again', () => {
  const c = carrying(1, 'swap'), seen = c.over(120, 5);
  assert.deepEqual([seen.bad, seen.says], [true, 'Overlap · Check placement']);
  const label = c.labels.get('reason')!;
  assert.equal(label.text, seen.says);
  assert.deepEqual(label.at.map(n => Math.round(n * 10) / 10), [29.1, Math.round((c.floor + 5 + 14 + 8) * 10) / 10, 34]);
  assert.ok(!c.over(45, 5).bad);
  assert.equal(c.labels.has('reason'), false);
});

test('a swap wants another fitting under the pointer that the carried one is beside', () => {
  const c = carrying(0, 'swap');
  assert.deepEqual(c.over(20, 70).swapsWith, [0, 1]);
  assert.deepEqual(c.over(150, 5).swapsWith, [1, 0]);
  for (const [x, y] of [[20, 5], [20, 150], [95, 5]] as const) {
    const seen = c.over(x, y);
    assert.deepEqual([seen.bad, seen.swapsWith], [true, undefined], `${x},${y}`);
    assert.match(seen.says, /^Pick swap item · Check fit/);
  }
  assert.deepEqual(carrying(0).over(20, 70, { shiftKey: true }).swapsWith, [0, 1], 'a drag swaps with Shift');
});

test('nothing is shown for a fitting that is no more', () => {
  const c = carrying(0);
  c.state.secs[0] = [];
  c.status.hidden = true;
  c.gestures.previewAt({ clientX: 0, clientY: 50 } as never);
  assert.deepEqual([c.status.hidden, c.shown.held, c.interaction.previewPlan], [true, false, null]);
});
test('each kind of fitting is carried by its own size', () => {
  const kinds: ItemKind[] = ['drawer', 'folded', 'short'];
  for (const k of kinds) {
    const c = carrying(0); c.state.secs[0]![0]!.k = k;
    c.over(50, 150);
    assert.equal(c.shown.outline.itemWidth, 40, k);
  }
});
