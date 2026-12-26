import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PLATFORM_STUDIO } from '../helpers/platform-catalog';
import { asAgent, tap } from '../helpers/comfort';
import { nothingChosen, type EditorScene } from '../../src/editing/application/projects/editor-scene';
import { drawingInputOf } from '../../src/layout/application/scene-input';
import { buildModel } from '../../src/build/domain/build-model';
import { evaluate } from '../../src/checks/domain/rules/rule-packs';
import { createEditorState } from '../../src/furniture/application/projects/editor-state';
import { MAX_BAYS } from '../../src/design/domain/wardrobe/bays';
import { planBayParts } from '../../src/furniture/domain/geometry/wardrobe-rules/bay-split';
import { sectionWidths } from '../../src/furniture/domain/wardrobe/shape/wardrobe-shape';
import type { EditorDesign } from '../../src/design/domain/wardrobe/editor-design';

/** Split the bay in Design check: one tap solves what it is offered for, however wide the bay is. */
type Items = EditorDesign['secs'][number];
const shelves: Items = [{ k: 'shelf', h: 100, purpose: 'linen' }, { k: 'shelf', h: 35, purpose: 'linen' }];

/** A piece `w` cm wide and open at the front, its bays holding `secs`, alone in a room. */
function scene(w: number, ...secs: Items[]): EditorScene {
  const state = createEditorState(PLATFORM_STUDIO);
  Object.assign(state, { w, h: 230, d: 60, n: secs.length, doors: 'none', wt: Array<number>(MAX_BAYS).fill(100), dividers: [],
    secs: [...secs, ...Array.from({ length: MAX_BAYS - secs.length }, () => [])] });
  return { wardrobes: [{ id: 1, name: 'Shelf', x: 0, y: 0, z: 0, angle: 0, state, chosen: nothingChosen() }], activeWardrobe: 1, nextWardrobeId: 2 };
}
const findings = (s: EditorScene) => evaluate(PLATFORM_STUDIO, buildModel(PLATFORM_STUDIO, drawingInputOf(s))).findings;
const spans = (s: EditorScene) => findings(s).filter(f => f.id.includes('shelf-span'));
const splitOf = (s: EditorScene) => spans(s)[0]!.fixes.find(f => f.action.kind === 'split-bay')?.action;
const bays = (design: EditorDesign) => sectionWidths(PLATFORM_STUDIO, design).slice(0, design.n);

test('a 400 cm shelf of one bay is ready to build after one tap, in one undo step', () => {
  const wide = scene(400, shelves);
  assert.equal(spans(wide).length, 2);
  const { done, scene: after, undo, said } = tap(wide, splitOf(wide)!), design = after.wardrobes[0]!.state;
  assert.deepEqual([done, undo, said], [true, 1, []]);
  assert.deepEqual(findings(after).filter(f => f.severity !== 'advice').map(f => f.title), [], 'nothing is left to fix, nor a shelf that bends');
  assert.ok(Math.max(...bays(design)) <= 80 && Math.max(...bays(design)) - Math.min(...bays(design)) < 1, `equal bays: ${bays(design).join(', ')}`);
  for (const bay of design.secs.slice(0, design.n)) assert.deepEqual(bay.map(it => it.k), ['shelf', 'shelf'], 'every bay has the shelves');
  assert.equal(design.w, 400, 'the piece keeps its width');
});

test('no more partitions go in than it takes, and only in the bay it is about', () => {
  const light: Items = [{ k: 'shelf', h: 25 }], one = scene(120, light), done = tap(one, splitOf(one)!);
  assert.equal(done.scene.wardrobes[0]!.state.n, 2);
  assert.deepEqual(splitOf(one), { kind: 'split-bay', piece: 1, bay: 0 });
  const two = scene(400, light, light), after = tap(two, splitOf(two)!).scene;
  assert.equal(spans(after).length, 1, 'the other bay is as it was, with its own finding');
  const last = tap(after, splitOf(after)!).scene;
  assert.deepEqual(spans(last), []);
});

test('an assistant gets the same split as the button', () => {
  const wide = scene(400, shelves), action = splitOf(wide)!, { scene: made, problems } = asAgent(wide, action);
  assert.deepEqual(problems, []);
  assert.deepEqual(bays(made!.wardrobes[0]!.state), bays(tap(wide, action).scene.wardrobes[0]!.state));
});

test('where no split solves it, it says why in place of a button', () => {
  const full = scene(550, shelves, shelves, shelves, shelves, shelves, shelves), [finding] = spans(full);
  assert.equal(finding!.fixes.some(f => f.action.kind === 'split-bay'), false);
  assert.match(finding!.why, /A partition from top to bottom does not go here: A piece has at most 6 bays\.$/);
  const narrow = planBayParts(PLATFORM_STUDIO, scene(124, [{ k: 'short', h: 106 }]).wardrobes[0]!.state, 0, 3);
  assert.deepEqual(narrow, { ok: false, reason: 'Short hang needs 45 cm; each of the 3 bays would be 38.9 cm' });
});

test('doors too wide for one opening are all right after one tap, however wide the bay is', () => {
  for (const [w, bays] of [[200, 2], [280, 3], [400, 4]] as const) {
    const wide = scene(w, []), design = wide.wardrobes[0]!.state;
    Object.assign(design, { doors: 'hinged' });
    const leaves = (s: EditorScene) => findings(s).filter(f => f.id.includes('leaf-width')), split = leaves(wide)[0]!.fixes.find(f => f.action.kind === 'split-bay');
    const after = tap(wide, split!.action).scene;
    assert.equal(after.wardrobes[0]!.state.n, bays, `${w} cm`);
    assert.deepEqual(leaves(after), [], `${w} cm: no door is too wide after it`);
  }
});

test('where some partitions go in but not enough of them, it says so', () => {
  const wide = scene(600, [], [], [], [], []), design = wide.wardrobes[0]!.state;
  Object.assign(design, { doors: 'hinged', wt: [86, 86, 86, 86, 256, 100] });
  const [finding] = findings(wide).filter(f => f.id.includes('leaf-width'));
  assert.equal(finding!.fixes.some(f => f.action.kind === 'split-bay'), false);
  assert.match(finding!.why, /\. The partitions it takes do not fit here: A piece has at most 6 bays\.$/);
});
