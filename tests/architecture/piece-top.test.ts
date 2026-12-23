/**
 * A piece's own top (furniture/domain/wardrobe/top-values.ts): cut from a thicker board, standing out past the fronts and the sides,
 * its edge shaped. The piece keeps its outer size, the inside gives what a thicker top takes, the fronts end under a top
 * that stands out over them on one line, and what cannot be built is refused with the reason.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { PLATFORM_STUDIO as S } from '../helpers/platform-catalog';
import { worked } from '../helpers/worked';
import { createMethodChoices } from '../../src/furniture/application/commands/method-commands';
import { createDesignCommands } from '../../src/planner/application/commands/design-commands';
import { createSceneCommands } from '../../src/layout/application/commands/scene-commands';
import { createEditorMapper } from '../../src/saving/application/editor-mapper';
import { createMisfit } from '../../src/build/application/projects/misfit';
import { type EditorScene, startingScene } from '../../src/editing/application/projects/editor-scene';
import { withMethod, methodRefusal } from '../../src/furniture/domain/construction/piece-methods';
import { cabinetBoards } from '../../src/furniture/domain/boards/cabinet-boards';
import { PIECE_PRESETS, presetChoice } from '../../src/furniture/domain/piece-presets';
import { fitDefects } from '../../src/build/domain/fit/fit-proof';
import { makePiece } from '../../src/build/domain/make-parts';
import { verifyPiece } from '../../src/build/domain/make-verify';
import { createProject } from '../../src/design/domain/project/project';
import { frontStacks, sizingOf } from '../../src/furniture/domain/wardrobe/drawer-stacks';
import type { EditorDesign } from '../../src/design/domain/wardrobe/editor-design';
import { withTop, type TopChange } from '../../src/furniture/domain/wardrobe/top-change';
import { insetAt } from '../../src/furniture/domain/wardrobe/top-edge';
import { topOverFrontsProblem } from '../../src/furniture/domain/wardrobe/top-over-fronts';
import { topThicknessMm } from '../../src/furniture/domain/wardrobe/top-values';
import { createProjectCodec } from '../../src/saving/infrastructure/serialization/project-codec';

/** A new piece of a preset, or a wardrobe, in a room of its own. */
function pieceOf(preset?: string, change?: (design: EditorDesign) => void) {
  const scene = startingScene() as EditorScene, commands = createSceneCommands(() => scene, { studioCtx: S, report: () => {} });
  commands.addCabinet(false, 'regular', undefined, preset ? presetChoice(S, preset as never) : undefined);
  scene.wardrobes = scene.wardrobes.slice(-1);
  change?.(scene.wardrobes[0]!.state as EditorDesign);
  return { scene, design: scene.wardrobes[0]!.state as EditorDesign };
}
const topped = (design: EditorDesign, change: TopChange, edge?: string): EditorDesign => {
  const done = withTop(S, design, change);
  assert.ok('design' in done, 'refusal' in done ? done.refusal : '');
  if (!edge) return done.design;
  const shaped = withMethod(done.design, 'top-edge', edge);
  assert.equal(methodRefusal(shaped, 'top-edge'), undefined);
  return shaped;
};
const refusal = (design: EditorDesign, change: TopChange) => { const done = withTop(S, design, change); return 'refusal' in done ? done.refusal : ''; };
const made = (design: EditorDesign) => makePiece(S, { pieces: [{ id: 1, name: '', x: 0, y: 0, z: 0, angle: 0, design }] } as never, 1)!;
const boards = (design: EditorDesign) => cabinetBoards(S, design);
const top = (design: EditorDesign) => boards(design).filter(b => b.role === 'top');
const fronts = (design: EditorDesign) => boards(design).filter(b => b.stock === 'front' || b.stock === 'door');
const near = (a: number, b: number, what = '', slack = 1e-6) => assert.ok(Math.abs(a - b) <= slack, `${what}: ${a} is not ${b}`);

const COMBOS: readonly (readonly [TopChange, string?])[] = [
  [{ thicknessMm: 25, frontMm: 10 }], [{ frontMm: 0, sideMm: 10 }, 'rounded'], [{ thicknessMm: 38, frontMm: 20, sideMm: 20 }, 'slanted'], [{ thicknessMm: 25 }],
];
for (const preset of [...PIECE_PRESETS.map(p => p.id), undefined]) test(`a top of its own is built as it is set, and the piece still opens · ${preset ?? 'wardrobe'}`, () => {
  const { design } = pieceOf(preset, preset ? undefined : d => { d.doors = 'hinged'; }), was = sizingOf(design, frontStacks(S, design));
  for (const [change, edge] of COMBOS) {
    const name = JSON.stringify([change, edge]), done = withTop(S, design, change);
    // Low drawers cannot give up 20 mm and stay in proportion: said, not built.
    if ('refusal' in done) { assert.equal(preset, 'storage-bench'); assert.equal(change.thicknessMm, 38); continue; }
    const next = topped(design, change, edge), all = boards(next), [lid] = top(next);
    assert.deepEqual(verifyPiece(S, made(next)).map(d => d.what), [], name);
    near(Math.max(...all.map(b => b.y1)), design.h, `${name} outer height`);
    near(Math.max(...all.map(b => b.y1)) - lid!.y0, (change.thicknessMm ?? topThicknessMm(S, design)) / 10, `${name} thickness`);
    near(lid!.x0, -(change.sideMm ?? 0) / 10, `${name} left end`); near(Math.max(...top(next).map(b => b.x1)), design.w + (change.sideMm ?? 0) / 10, `${name} right end`);
    if (change.frontMm !== undefined) {
      const face = Math.max(design.d, ...fronts(next).map(b => b.z1));
      near(lid!.z1, face + change.frontMm! / 10, `${name} front edge`);
      const reaching = fronts(next).filter(b => b.y1 > lid!.y0 - 1);
      assert.ok(reaching.every(b => b.y1 < lid!.y0 - .05), `${name}: a front ends under it`);
      assert.ok(new Set(reaching.map(b => b.y1.toFixed(2))).size <= 1, `${name}: on one line`);
    } else near(lid!.z1, design.d, `${name} flush`);
    assert.equal(sizingOf(next, frontStacks(S, next)), was, `${name}: drawers in proportion`);
  }
});

test('what a thicker top takes comes off the inside, shared by the drawers that reach it, and comes back', () => {
  const { design } = pieceOf('sideboard'), thick = topped(design, { thicknessMm: 38 }), back = topped(thick, { thicknessMm: null });
  const column = (d: EditorDesign) => d.secs.map(items => items.reduce((sum, it) => sum + it.h, 0));
  column(design).forEach((h, i) => { if (h) near(column(thick)[i]!, h - 2, `bay ${i}`, .1); });
  back.secs.forEach((items, i) => items.forEach((it, j) => near(it.h, design.secs[i]![j]!.h, `drawer ${i}.${j}`, .1)));
  for (const stack of frontStacks(S, thick)) near(Math.max(...stack.fronts), Math.min(...stack.fronts), 'equal fronts', .101);
});
test('a top is refused, with the reason, where the inside cannot give it', () => {
  const { design } = pieceOf('storage-bench');
  assert.match(refusal(design, { thicknessMm: 38 }), /drawers are too low/i);
});
test('a stock-backed carcass takes a top in a thickness its material is sold in, and no other', () => {
  const { design } = pieceOf('chest');
  design.construction = { joints: 'confirmat', back: 'nailed', stockBacked: ['carcass'] } as never;
  assert.match(refusal(design, { thicknessMm: 38 }), /not sold 38 mm thick/);
});

test('a top stands out only over its sides, level, and in one length', () => {
  const { design } = pieceOf('sideboard'), choose = createMethodChoices({ studioCtx: S }).chooseMethod;
  const between = choose(design, 'carcass', 'sides-through');
  assert.ok('design' in between);
  assert.match(refusal(between.design, { frontMm: 10 }), /sides stand up beside the top/i);
  assert.match(refusal(between.design, { sideMm: 10 }), /sides stand up beside the top/i);
  const thick = topped(between.design, { thicknessMm: 25 }), [lid] = top(thick);
  near(lid!.y1 - lid!.y0, 2.5); near(lid!.x0, 1.8); assert.deepEqual(verifyPiece(S, made(thick)), []);
  // Saved while the top could stand out, it waits: the carcass goes together with the sides through, and comes back.
  const out = topped(design, { frontMm: 10, sideMm: 10 }), through = choose(out, 'carcass', 'sides-through');
  assert.ok('design' in through);
  near(top(through.design)[0]!.z1, design.d); assert.deepEqual(verifyPiece(S, made(through.design)), []);
  const over = choose(through.design, 'carcass', 'top-over-sides');
  assert.ok('design' in over); near(top(over.design)[0]!.x0, -1);
  const wide = pieceOf(undefined, d => { d.w = 400; d.n = 4; }).design;
  assert.match(refusal(wide, { frontMm: 10 }), /cut in two/);
  const sloped = pieceOf(undefined, d => { d.shape = { version: 1, template: 'sloped', top: [{ x: 0, y: d.h }, { x: d.w, y: d.h - 40 }] } as never; }).design;
  assert.match(refusal(sloped, { frontMm: 10 }), /level top/);
});
test('sliding doors run behind the carcass edge, so the top stands out from there', () => {
  const { design } = pieceOf();
  assert.ok(createDesignCommands(S, worked(() => design), {}, { fittings: undefined, items: S, limits: S.limits }).setSlidingDoors({}));
  const next = topped(design, { thicknessMm: 25, frontMm: 20 });
  near(top(next)[0]!.z1, design.d + 2); assert.deepEqual(verifyPiece(S, made(next)), []); assert.deepEqual(fitDefects(S, made(next)), []);
});
test('a front a top standing out would cover the grip of, or stop from lifting, is refused either way round', () => {
  const { scene, design } = pieceOf('sideboard'), out = topped(design, { frontMm: 10 });
  const pulls = { ...design, materials: { ...design.materials, handleKind: 'profile' } } as EditorDesign;
  assert.match(refusal(pulls, { frontMm: 10 }), /pulls in their upper edge/);
  assert.ok('design' in withTop(S, pulls, { thicknessMm: 25 }), 'a thick top that ends flush covers none');
  // A grip cut into the face brings its own finger room: enough of it stands under a top, a shallow one does not.
  const rail = { ...design, fronts: { ...design.fronts, style: 'rail' } } as EditorDesign;
  assert.ok('design' in withTop(S, rail, { frontMm: 10 }));
  const chosen = { ...out, materials: { ...out.materials, handleKind: 'profile' } } as EditorDesign;
  assert.ok(topOverFrontsProblem(S, chosen));
  const at = (state: EditorDesign): EditorScene => ({ ...scene, wardrobes: [{ ...scene.wardrobes[0]!, state: state as never }] });
  assert.match(createMisfit({ studioCtx: S }).newMisfit(at(out), at(chosen))!.what, /cover the pulls/);
  const flap = pieceOf('wall-cupboard', d => { d.fronts = { ...d.fronts, leaves: { '0.0': { type: 'lift-up', leaves: 1 } } } as never; }).design;
  assert.match(refusal(flap, { frontMm: 0 }), /lifts up/);
  // A door lower than its handle is long has it past its upper edge, where the top would be.
  const low = pieceOf('drinks-cabinet', d => { d.h = 65; }).design;
  assert.match(refusal(low, { thicknessMm: 38, frontMm: 20 }), /handle longer than its door/);
  assert.ok('design' in withTop(S, low, { thicknessMm: 38 }), 'nothing of a flush top is in front of it');
});

test('the edge is shaped where it can be seen: along the front, and round the ends that stand out', () => {
  const { design } = pieceOf('sideboard'), edge = (change: TopChange, key: string) => top(topped(design, change, key))[0]!;
  assert.equal(top(topped(design, { thicknessMm: 38, frontMm: 20 }))[0]!.profile, undefined, 'square is the board as it is cut');
  const slanted = edge({ thicknessMm: 38, frontMm: 20, sideMm: 10 }, 'slanted').profile!;
  // 12 mm to see, the underside cut from there back to the front under it, and to the sides under its ends.
  near(insetAt(slanted.front, 0), 2); near(insetAt(slanted.front, 2.6), 0); near(insetAt(slanted.front, 3.8), 0); near(insetAt(slanted.left, 0), 1); near(insetAt(slanted.right, 0), 1);
  const rounded = edge({ thicknessMm: 25, frontMm: 10 }, 'rounded').profile!;
  near(insetAt(rounded.front, 2.5), .8); near(insetAt(rounded.front, 0), .8); assert.equal(rounded.left, undefined, 'an end flush with its side is a joint');
  assert.equal(edge({ thicknessMm: 25 }, 'rounded').profile, undefined, 'the fronts stand over a flush top\'s edge');
  const open = pieceOf('bookcase').design, flush = top(topped(open, { thicknessMm: 25 }, 'rounded'))[0]!.profile!;
  near(insetAt(flush.front, 2.5), .8); near(insetAt(flush.front, 0), 0, 'its lower corner stands on the sides');
  assert.match(methodRefusal(withMethod(design, 'top-edge', 'rounded'), 'top-edge')!, /stands out or has its own thickness/);
  assert.match(methodRefusal(withMethod(topped(design, { thicknessMm: 38 }), 'top-edge', 'slanted'), 'top-edge')!, /stands out past/);
});

test('a thick top is held from below: no screw head in it, dowels where a connector screw would not reach through', () => {
  const { design } = pieceOf('sideboard'), held = (d: EditorDesign) => { const mp = made(d), lids = new Set(mp.boards.flatMap((b, i) => b.name === 'Top' ? [i] : []));
    return new Set(mp.fittings.filter(f => f.boards.some(i => lids.has(i)) && (f.kind === 'confirmat' || f.kind === 'dowel')).map(f => f.kind)); };
  assert.deepEqual([...held(topped(design, { thicknessMm: 25 }))], ['confirmat']);
  assert.deepEqual([...held(topped(design, { thicknessMm: 38 }))], ['dowel']);
  for (const joints of ['cam', 'dowel', 'domino', 'biscuit', 'cabineo', 'clamex']) {
    const next = topped({ ...design, construction: { joints, back: 'nailed' } as never }, { thicknessMm: 38, frontMm: 20, sideMm: 20 });
    assert.deepEqual(verifyPiece(S, made(next)).map(d => d.what), [], joints);
  }
});

test('a top is saved with its piece and read back as it was', () => {
  const { scene, design } = pieceOf('sideboard');
  Object.assign(design, topped(design, { thicknessMm: 38, frontMm: 20, sideMm: 10 }, 'slanted'));
  const codec = createProjectCodec({ studioCtx: S }), mapper = createEditorMapper({ studioCtx: S });
  const read = mapper.projectToScene(codec.deserializeProject(codec.serializeProject(mapper.sceneToProject(createProject('t', 'T'), scene))))!.wardrobes[0]!.state as EditorDesign;
  assert.deepEqual(boards(read), boards(design));
});
