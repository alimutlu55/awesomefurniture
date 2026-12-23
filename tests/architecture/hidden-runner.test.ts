// The hidden runner under a drawer's bottom, by the two sheets it is set out from: Blum's technical data sheet TD-057/2EN,
// page 6 (MOVENTO 760H, and 766H, which carries more), and its installation sheet LIT.MOV5000.09.16. The numbers below are written out from them, not read
// from the runner's own entry, so a wrong digit there fails here.
import { PLATFORM_STUDIO } from '../helpers/platform-catalog';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createSceneCommands } from '../../src/layout/application/commands/scene-commands';
import { startingScene } from '../../src/saving/application/editor-mapper';
import type { EditorState } from '../../src/editing/application/projects/editor-scene';
import { withMethod } from '../../src/furniture/domain/construction/piece-methods';
import { buildModel } from '../../src/checks/domain/build-model';
import { evaluate, RULE_PACKS } from '../../src/checks/domain/rules/rule-packs';
import { pieceOperations } from '../../src/documents/domain/plan-operations';
import { presetChoice } from '../../src/furniture/domain/piece-presets';
import { RUNNER_ENTRY } from '../../src/catalogue/domain/hardware/hardware-registry';
import { withHardwareVariant } from '../../src/catalogue/domain/hardware/piece-variants';
import { makePiece, type MakePiece } from '../../src/build/domain/make-parts';
import { verifyPiece } from '../../src/build/domain/make-verify';
import { backFaceOf } from '../../src/furniture/domain/wardrobe/carcass';
import type { EditorDesign } from '../../src/design/domain/wardrobe/editor-design';
import { createMakeSheet, partDrilling } from '../../src/documents/presentation/make/make-sheet';
import { alone } from './rule-fixtures';

const HIDDEN = 'hidden-mount', HEAVY = 'hidden-mount-60', ctx = PLATFORM_STUDIO;
type Screws = Readonly<Record<number, readonly number[]>>;
/** Each runner's lengths, how far behind the cabinet's front edge its screws stand in each (the sheet gives no dimension for
 * the one further back and lower), and what a pair carries. */
const SHEET: Readonly<Record<string, { readonly screws: Screws; readonly kg: number }>> = {
  [HIDDEN]: { kg: 40, screws: Object.fromEntries([
    ...[250, 270].map(l => [l, [37, 69, 197]]), ...[300, 320, 350].map(l => [l, [37, 69, 261]]),
    ...[380, 400, 420, 450, 480, 500, 520, 550, 600].map(l => [l, [37, 69, 261, 293]]),
  ]) },
  [HEAVY]: { kg: 60, screws: Object.fromEntries([
    [450, [37, 69, 261, 293]], ...[500, 520, 550, 580, 600].map(l => [l, [37, 69, 261, 293, 357]]),
    ...[650, 700, 750].map(l => [l, [37, 69, 261, 293, 357, 453]]),
  ]) },
};
const { screws: SCREWS } = SHEET[HIDDEN]!;
const mm = (cm: number) => Math.round(cm * 1000) / 100;

const room = () => { const scene = startingScene(); return createSceneCommands(() => scene, { studioCtx: ctx, report: () => {} }); };
const wardrobe = (w: number, items: { k: string; h: number }[], more: Partial<EditorState> = {}): EditorDesign => {
  const design = structuredClone(room().addCabinet(false, 'regular')!.state) as EditorState;
  return { ...design, w, h: 220, d: 60, n: 1, wt: [1], doors: 'none', secs: [items] as EditorDesign['secs'], ...more };
};
const PIECES: readonly (readonly [string, () => EditorDesign])[] = [
  ['a chest of drawers', () => structuredClone(room().addCabinet(false, 'regular', undefined, presetChoice(ctx, 'chest'))!.state) as EditorState],
  ['drawers behind a wardrobe\'s doors', () => wardrobe(100, [{ k: 'drawer', h: 22 }, { k: 'drawer', h: 22 }, { k: 'long', h: 150 }], { doors: 'hinged' })],
  ['a kitchen\'s drawers', () => structuredClone(room().addKitchenUnit('drawers')!.state) as EditorState],
  // The narrowest opening a drawer goes in, and the lowest it is made in there.
  ['the lowest and narrowest drawers', () => wardrobe(28.8, [{ k: 'sdrawer', h: 11 }, { k: 'sdrawer', h: 11 }, { k: 'drawer', h: 15 }])],
  ['a shoe pull-out', () => wardrobe(60, [{ k: 'shoepull', h: 22 }, { k: 'long', h: 150 }])],
];
/** The piece on the hidden runner, its drawer walls this thick and its boxes built this way. */
const PLY: Readonly<Record<number, string>> = { 12: 'riga-wood-riga-lacquer-board-12', 15: 'riga-wood-riga-lacquer' };
function onHidden(design: EditorDesign, wall: number, method: 'dowelled' | 'knock-down', runner = HIDDEN): EditorDesign {
  const ply = PLY[wall], construction = { ...design.construction, ...ply ? { stockBacked: ['drawer'] as const } : { drawerThicknessMm: wall } };
  const walls = { ...design, construction, ...ply ? { materials: { ...design.materials, drawerDecorId: ply } } : {} } as EditorDesign;
  return withMethod(withHardwareVariant(ctx, walls, RUNNER_ENTRY.key, runner), 'drawer-box', method);
}
const made = (design: EditorDesign) => makePiece(ctx, alone(design), 1)!;
/** What the design check says stops the piece or warns of it. */
const stops = (design: EditorDesign) => evaluate(ctx, buildModel(ctx, alone(design)), RULE_PACKS).findings.filter(f => f.severity === 'blocking' || f.severity === 'warning').map(f => `${f.title}: ${f.why}`);

/** Every drawer of a piece against the two sheets. */
function bySheet(mp: MakePiece, wallMm: number, runner = HIDDEN) {
  const { screws: SCREWS } = SHEET[runner]!, LENGTHS = Object.keys(SCREWS).map(Number);
  for (const d of mp.drawers) {
    const boards = d.sides.map(i => mp.boards[i]!), [left, right] = boards as [typeof boards[0], typeof boards[0]], back = mp.boards[d.back]!, bottom = mp.boards[d.bottom]!, front = mp.boards[d.front]!;
    const index = mp.fittings.findIndex(f => f.runner?.moving.includes(d.sides[0])), pair = mp.fittings[index]!, [a, b] = pair.runner!.fixed.map(i => mp.boards[i]!) as [typeof left, typeof left];
    assert.equal(pair.item, runner);
    assert.equal(mm(left.x1 - left.x0), wallMm);
    // Width: the drawer's inside is its opening less 42, the box as far from either side.
    assert.equal(mm(right.x0 - left.x1), mm(b.x0 - a.x1 - 4.2));
    assert.equal(mm(left.x0 - a.x1), 21 - wallMm);
    // Length: 10 shorter than the runner, the longest with 3 mm behind it, its front end on the cabinet's edge or behind the
    // front of a drawer that stands inside.
    const inner = d.applied === null, face = inner ? left.z1 : front.z1, length = Number(pair.size), edge = Math.min(a.z1, b.z1), end = Math.min(face, edge);
    assert.ok(LENGTHS.includes(length), pair.size);
    assert.equal(mm(face - back.z0), length - 10);
    assert.equal(length, LENGTHS.filter(l => l <= mm(end - backFaceOf(ctx, mp.piece.design)) - 3 + 1e-6).at(-1));
    // Height: the bottom's underside is 13 over the sides' lower edge and no less than 28.5 over the board or the front's edge
    // under the drawer, 16 are clear under the box and 7 over it.
    const across = mp.boards.filter(q => q.stock === 'carcass' && q.note !== 'drawer box' && q.y1 - q.y0 < 5 && q.x0 < right.x1 && q.x1 > left.x0);
    const under = Math.max(...across.filter(q => q.y1 <= left.y0).map(q => q.y1), ...[inner ? front.y0 : mp.boards[d.applied!]!.y0]);
    assert.equal(mm(bottom.y0 - left.y0), 13);
    assert.ok(mm(left.y0 - under) >= 16 - 1e-6 && mm(bottom.y0 - under) >= 28.5, `${mm(left.y0 - under)} under the box`);
    for (const over of across.filter(q => q.y0 >= left.y1)) assert.ok(mm(over.y0 - left.y1) >= 7 - 1e-6, `${mm(over.y0 - left.y1)} over the box`);
    // The back: nothing of it below the bottom's underside, and on each side one 6 x 10 hole from behind, 7 in from the side and
    // 11 up, with 8 mm of wood under it. In a 12 mm back 10 mm would leave 2 behind it, so there it goes right through.
    assert.equal(mm(back.y0), mm(bottom.y0));
    assert.ok(mp.boards.every(q => q === left || q === right || q.note !== 'drawer box' || q.y1 <= left.y0 || q.y0 >= left.y1 || q.x1 <= left.x1 || q.x0 >= right.x0 || q.y0 >= bottom.y0 - 1e-6 || q === front), 'no wood where the runner passes');
    const hooks = mp.holes.filter(h => h.board === d.back && h.kind === 'runner').sort((p, q) => p.at[0] - q.at[0]);
    assert.deepEqual(hooks.map(h => [mm(h.at[0]), mm(h.at[1]), mm(h.at[2]), h.axis, h.sign, h.d, h.depth]),
      [left.x1 + .7, right.x0 - .7].map(x => [mm(x), mm(bottom.y0 + 1.1), mm(back.z0), 2, 1, 6, wallMm === 12 ? 0 : 10]));
    for (const h of hooks) assert.ok(mm(h.at[1] - back.y0) - h.d / 2 >= 8 - 1e-6);
    // The bottom: held on all four sides, and screwed to the back.
    assert.deepEqual([...new Set(mp.grooves.filter(g => [d.front, d.back, ...d.sides].includes(g.board) && g.kind !== 'track').map(g => g.board))].sort(), [d.front, d.back, ...d.sides].sort());
    assert.ok(mp.fittings.some(f => f.purpose === 'box-bottom' && f.boards.includes(d.bottom) && f.boards.includes(d.back)));
    // Two locking devices on the front, a left and a right one, each by its maker's template: no holes set out for them.
    const locks = mp.fittings.map((f, i) => ({ f, i })).filter(({ f }) => f.kind === 'drawerCatch' && f.boards[0] === d.front);
    assert.deepEqual(locks.map(({ f }) => f.size).sort(), ['left', 'right']);
    assert.ok(locks.every(({ i }) => !mp.holes.some(h => h.of === i) && mp.fittings.filter(f => f.of === i && f.kind === 'screw').length === 2));
    assert.ok(!mp.fittings.some(f => f.kind === 'drawerLock'), 'no plate or lever of another runner');
    // In the cabinet: every screw 38 over the board under the drawer, where the sheet has it for this length, or 9 or 18 nearer
    // the front, the rail's next holes. Behind an inner drawer's front the first is 18 back, and the next holes lie behind it.
    for (const [post, i, sign] of [[a, pair.runner!.fixed[0]!, -1], [b, pair.runner!.fixed[1]!, 1]] as const) {
      const holes = mp.holes.filter(h => h.board === i && h.kind === 'runner' && h.sign === sign && Math.abs(h.at[1] - pair.at[1]) < 1e-6);
      assert.equal(holes.length, SCREWS[length]!.length);
      for (const h of holes) {
        assert.equal(mm(h.at[1] - left.y0), 38 - 16);
        assert.equal(mp.fittings[h.of!]?.purpose, 'runner-mount');
        assert.equal(mp.fittings[h.of!]?.size, '3.5 × 15');
      }
      const at = holes.map(h => mm(end - h.at[2])).sort((p, q) => p - q);
      SCREWS[length]!.forEach((want, k) => assert.ok((inner ? [18, 27, 36] : [37, 28, 19]).some(first => Math.abs(at[k]! - (want - 37 + first)) < 1e-6), `a screw ${at[k]} in, ${want} on the sheet (${post.name})`));
    }
  }
}

for (const [name, design] of PIECES) for (const [wall, method] of [[12, 'dowelled'], [15, 'dowelled'], [16, 'dowelled'], [16, 'knock-down']] as const)
  test(`${name} on the hidden runner, ${wall} mm walls, ${method}: by the sheet, with nothing found wrong`, () => {
    const was = made(design()), mp = made(onHidden(design(), wall, method));
    assert.ok(was.drawers.length > 0 && mp.drawers.length === was.drawers.length, `${mp.drawers.length} drawers of ${was.drawers.length}`);
    bySheet(mp, wall);
    assert.deepEqual(verifyPiece(ctx, mp).map(v => v.what), []);
    const said = new Set(stops(design()));
    assert.deepEqual(stops(mp.piece.design).filter(what => !said.has(what)), []);
    // 40 kg a pair, and right out.
    const loads = buildModel(ctx, alone(mp.piece.design)).pieces[0]!.loads.filter(l => l.kind === 'runner-load');
    assert.equal(loads.length, mp.drawers.length);
    assert.ok(loads.every(l => l.limit === 40));
    const out = pieceOperations(ctx, mp.piece).map(o => Math.round(Math.max(...o.points.map(p => p.y)) - Math.min(...o.points.map(p => p.y))));
    if (mp.drawers[0]!.applied !== null) for (const f of mp.fittings.filter(f => f.runner)) assert.ok(out.includes(Number(f.size)), `${f.size} mm runners come out ${out.join()}`);
  });

/** Pieces deep enough for the heavier runner's shortest, 450 mm. */
const DEEP: readonly (readonly [string, () => EditorDesign])[] = [
  ['a chest of drawers 50 cm deep', () => ({ ...PIECES[0]![1](), d: 50 })], ...PIECES.slice(1),
  ['drawers in a wardrobe 80 cm deep', () => wardrobe(100, [{ k: 'drawer', h: 22 }, { k: 'drawer', h: 22 }, { k: 'long', h: 150 }], { d: 80 })],
];
for (const [name, design] of DEEP) for (const [wall, method] of [[15, 'dowelled'], [16, 'knock-down']] as const)
  test(`${name} on the hidden runner that carries 60 kg, ${wall} mm walls: by the same sheet`, () => {
    const was = made(design()), mp = made(onHidden(design(), wall, method, HEAVY));
    assert.ok(was.drawers.length > 0 && mp.drawers.length === was.drawers.length, `${mp.drawers.length} drawers of ${was.drawers.length}`);
    bySheet(mp, wall, HEAVY);
    assert.deepEqual(verifyPiece(ctx, mp).map(v => v.what), []);
    const loads = buildModel(ctx, alone(mp.piece.design)).pieces[0]!.loads.filter(l => l.kind === 'runner-load');
    assert.ok(loads.length === mp.drawers.length && loads.every(l => l.limit === 60));
  });

test('beside a glass door\'s hinges the runner is screwed to the strip there, by as many screws, none of them past its end', () => {
  const glass = wardrobe(45, [{ k: 'drawer', h: 22 }, { k: 'long', h: 150 }], { doors: 'glass' }), mp = made(onHidden(glass, 15, 'dowelled'));
  const strip = mp.boards.findIndex(b => b.name === 'Hinge spacer'), pair = mp.fittings.find(f => f.runner)!, end = mp.boards[strip]!;
  assert.ok(pair.runner!.fixed.includes(strip), 'a strip beside the drawer');
  const holes = mp.holes.filter(h => h.board === strip && h.kind === 'runner');
  assert.equal(holes.length, SCREWS[Number(pair.size)]!.length);
  assert.ok(holes.every(h => h.at[2] <= end.z1 - 2 && h.at[2] >= end.z0 + 2), holes.map(h => h.at[2]).join());
  assert.deepEqual(verifyPiece(ctx, mp).map(v => v.what), []);
});

test('a screw with nothing in its way is where the sheet has it, on the cabinet\'s edge and behind an inner front', () => {
  for (const [design, first] of [[PIECES[0]![1](), 37], [wardrobe(60, [{ k: 'drawer', h: 22 }, { k: 'long', h: 150 }]), 18]] as const) {
    const mp = made(onHidden(design, 15, 'dowelled')), pair = mp.fittings.find(f => f.runner)!, post = pair.runner!.fixed[0]!, d = mp.drawers.find(o => pair.runner!.moving.includes(o.sides[0]))!;
    const from = d.applied === null ? mp.boards[d.sides[0]]!.z1 : mp.boards[post]!.z1;
    assert.deepEqual(mp.holes.filter(h => h.board === post && h.kind === 'runner' && Math.abs(h.at[1] - pair.at[1]) < 1e-6).map(h => mm(from - h.at[2])).sort((p, q) => p - q),
      SCREWS[Number(pair.size)]!.map(want => want - 37 + first));
  }
});

test('Make draws the holes of a box\'s back and those in its sides\' ends, on the ends as they are seen', () => {
  const mp = made(onHidden(PIECES[0]![1](), 15, 'dowelled')), { partSheetSvg } = createMakeSheet({ studioCtx: ctx });
  const drawn = (name: string) => { const part = mp.parts.find(p => p.name === name)!; return partSheetSvg(part, String, 'Birch', 1, true, partDrilling(mp, part)); };
  // The back: six dowels' holes in the face its sides stand against, the two hooks' in the other.
  const back = drawn('Box back'), of = (svg: string, mark: RegExp) => [...svg.matchAll(mark)].length;
  assert.deepEqual([of(back, /class="mk-ps-hole"/g), of(back, /class="mk-ps-hole under"/g)], [6, 2]);
  // A side: three dowels in each end, all drawn over the end they go in, not under it.
  const side = drawn('Box side');
  assert.equal(of(side, /class="mk-ps-hole-edge"/g), 6);
  assert.ok(side.indexOf('mk-ps-hole-edge') > side.lastIndexOf('class="mk-ps-edge'), 'the end is not drawn over its holes');
});
