import { PLATFORM_STUDIO } from '../helpers/platform-catalog';
import test from 'node:test';
import assert from 'node:assert/strict';
import { constructionCases } from './construction-cases';
import { alone } from './rule-fixtures';
import { createInitialDesign } from '../../src/furniture/domain/wardrobe/default-design';
import { withMethod } from '../../src/furniture/domain/construction/piece-methods';
import { hardware } from '../../src/catalogue/domain/hardware/hardware-registry';
import {
  CABINEO_POCKET, CABINEO_SCREW_LINE_MM, CLAMEX_ACCESS, CLAMEX_GROOVE, CLAMEX_MOUTH_MM,
} from '../../src/catalogue/domain/hardware/knockdown-hardware';
import { assemblyPlan } from '../../src/build/domain/assembly-plan';
import { boresClash } from '../../src/furniture/domain/boards/bore-clearance';
import { CONNECTORS } from '../../src/build/domain/make-connectors';
import { jointMaking } from '../../src/catalogue/domain/construction/joint-methods';
import { type MakePiece, makePiece } from '../../src/build/domain/make-parts';
import { verifyPiece } from '../../src/build/domain/make-verify';
import { compilePartProgram } from '../../src/build/domain/factory/part-program';
import type { EditorDesign } from '../../src/design/domain/wardrobe/editor-design';

/**
 * Knock-down connectors tightened from inside once the boards meet, with no glue: a Cabineo (Lamello) pressed into a
 * pocket in one board and screwed into the other, and a Clamex P-14 (Lamello), a half in a P-System groove in each
 * board, its lever closed through a small hole. Their sizes are Lamello's; where one cannot go the joint takes a
 * confirmat, as the method says.
 */

const make = (design: EditorDesign) => makePiece(PLATFORM_STUDIO, alone(design), 1)!;
const wardrobe: EditorDesign = { ...createInitialDesign(), w: 160, h: 220, d: 60, n: 2, wt: [1, 1], doors: 'hinged',
  secs: [[{ k: 'shelf', h: 40 }, { k: 'shelf', h: 40 }], [{ k: 'shelf', h: 40 }, { k: 'long', h: 150 }]] } as EditorDesign;
const joined = (joints: 'cabineo' | 'clamex', design = wardrobe) => make({ ...design, construction: { joints, back: 'nailed' } });
const own = (mp: MakePiece, kind: string) => mp.fittings.map((f, i) => [f, i] as const).filter(([f]) => f.kind === kind);
const near = (a: number, b: number) => Math.abs(a - b) < 1e-6;

test('Cabineo · a pocket in the edge board by its end, the screw 5 mm under its face into the other board, and the piece builds', () => {
  const mp = joined('cabineo'), fittings = own(mp, 'cabineo');
  assert.deepEqual(verifyPiece(PLATFORM_STUDIO, mp), []);
  assert.ok(fittings.length > 10, 'the carcass is joined with them');
  for (const [f, i] of fittings) {
    const pocket = mp.holes.find(h => h.of === i && h.kind === 'pocket')!, screw = mp.holes.find(h => h.of === i && h.kind === 'pilot')!;
    assert.equal(pocket.board, f.boards[1], 'the pocket is in the board whose end meets the other');
    assert.equal(screw.board, f.boards[0], 'the screw goes into the face board');
    assert.deepEqual(pocket.slot!.bores, [-CABINEO_POCKET.pitchMm, 0, CABINEO_POCKET.pitchMm], 'three bores 11.2 mm apart');
    assert.equal(pocket.d, CABINEO_POCKET.boreMm);
    assert.equal(pocket.depth, CABINEO_POCKET.depthMm);
    const along = pocket.slot!.along, joint = screw.at[along]!;
    assert.ok(near(Math.abs(pocket.at[along]! - joint) * 10, CABINEO_POCKET.firstMm + CABINEO_POCKET.pitchMm), 'the first bore 3.6 mm from the joint');
    assert.ok(near(Math.abs(screw.at[pocket.axis]! - pocket.at[pocket.axis]!) * 10, CABINEO_SCREW_LINE_MM), 'the screw 5 mm under the pocket\'s face');
  }
  // A partition joined from both faces takes the short screw; every other board the corner one.
  const sizes = new Set(fittings.map(([f]) => f.size + ' ' + mp.boards[f.boards[0]!]!.name.replace(/ .*/, '')));
  assert.ok(sizes.has('8 Partition') && sizes.has('12 Side') && !sizes.has('12 Partition') && !sizes.has('8 Side'), [...sizes].join(', '));
  assert.ok(mp.holes.filter(h => h.kind === 'pilot' && fittings.some(([, i]) => h.of === i)).every(h => h.depth === Number(mp.fittings[h.of!]!.size)),
    'the hole as deep as the screw: 12 mm at a corner, 8 mm in a centre panel');
});

test('Clamex P-14 · a P-System groove in each board, the access hole 7.5 mm from the joint reaching the edge board\'s groove', () => {
  const mp = joined('clamex'), fittings = own(mp, 'clamex');
  assert.deepEqual(verifyPiece(PLATFORM_STUDIO, mp), []);
  assert.ok(fittings.length > 10, 'the carcass is joined with them');
  for (const [f, i] of fittings) {
    const slots = mp.holes.filter(h => h.of === i && h.slot), access = mp.holes.find(h => h.of === i && h.kind === 'access')!;
    assert.deepEqual(slots.map(h => h.board), f.boards, 'a groove in each board');
    assert.ok(slots.every(h => h.d === CLAMEX_GROOVE.widthMm && h.depth === CLAMEX_GROOVE.depthMm && h.slot!.length === CLAMEX_MOUTH_MM));
    assert.equal(access.board, f.boards[1], 'the lever is closed from the board whose end meets the other');
    assert.ok(near(Math.abs(access.at[slots[0]!.axis]! - slots[0]!.at[slots[0]!.axis]!) * 10, CLAMEX_ACCESS.fromJointMm), '7.5 mm from the joint');
    assert.ok(boresClash(mp.boards[access.board]!, slots[1]!, access, 0), 'the access hole reaches the groove');
  }
  assert.ok(Math.abs(CLAMEX_MOUTH_MM - 69.6) < 0.1, 'the mouth a Ø100.4 mm cutter leaves at 14 mm deep, as Lamello gives it');
});

test('Cabineo and Clamex · a joint they cannot make takes a confirmat: too thin a board, too short a joint', () => {
  const board = (t: number) => ({ x0: 0, x1: t, y0: 0, y1: 50, z0: 0, z1: 60 }) as never;
  const fits = (key: string, face: number, edge: number, length: number, twoSided = false) => CONNECTORS[key]!.fits!(
    { joint: { face: 0, edge: 1, axis: 0, plane: face, side: 1 } as never, across: 0, run: 2, face: board(face), edge: board(edge), twoSided }, length);
  assert.equal(fits('cabineo', 1.3, 1.2, 4), true, 'a Cabineo 12 at a corner from 13 mm, its pocket in a 12 mm board');
  assert.equal(fits('cabineo', 1.2, 1.8, 30), false, 'not in a face board under 13 mm');
  assert.equal(fits('cabineo', 1.8, 1.1, 30), false, 'nor with its pocket in a board under 12 mm');
  assert.equal(fits('cabineo', 1.5, 1.8, 30, true), false, 'a centre panel joined from both faces needs 16 mm');
  assert.equal(fits('cabineo', 1.6, 1.8, 30, true), true);
  assert.equal(fits('cabineo', 1.8, 1.8, 3.9), false, '20 mm from each end of the joint');
  assert.equal(fits('clamex', 1.5, 1.5, 7.4), true, 'a Clamex P-14 in a butt joint from 15 mm, 37 mm from each end');
  assert.equal(fits('clamex', 1.4, 1.8, 30), false);
  assert.equal(fits('clamex', 1.8, 1.4, 30), false);
  assert.equal(fits('clamex', 1.8, 1.8, 7.3), false);
  for (const key of ['cabineo', 'clamex']) {
    assert.equal(jointMaking(key).instead, 'confirmat', `${key}: a confirmat where it cannot go`);
    assert.equal(jointMaking(key).glued, false, `${key}: no glue, no case clamp`);
    assert.equal(jointMaking(key).closes, 'inside', `${key}: tightened from inside once the boards meet`);
  }
});

test('Cabineo and Clamex · tightened from inside, with their tools; no glue and no clamp', () => {
  for (const joints of ['cabineo', 'clamex'] as const) {
    const mp = joined(joints), plan = assemblyPlan(mp);
    assert.ok(!plan.steps.some(s => s.checks.some(c => /case clamp/.test(c.text))), `${joints}: not clamped`);
    assert.ok(!plan.tools.some(t => t.startsWith('Wood glue')), `${joints}: no glue`);
    assert.ok(plan.tools.includes(hardware(joints)!.assembly.tightenWith!), `${joints}: what it is tightened with`);
  }
  assert.ok(assemblyPlan(joined('clamex')).tools.includes(hardware('clamex')!.assembly.cutWith!), 'Clamex: the joiner that cuts the grooves');
  assert.ok(assemblyPlan(joined('cabineo')).tools.some(t => /Drill with bits Ø .*\b15\b/.test(t)), 'Cabineo: a Ø15 mm bit for its pockets');
});

test('Cabineo · its pocket is drilled bore by bore on the machine; a Clamex groove is cut at the bench', () => {
  const mp = joined('cabineo'), pockets = mp.holes.filter(h => h.kind === 'pocket');
  const part = mp.parts.find(p => p.ids.some(i => pockets.some(h => h.board === i)))!;
  const ops = compilePartProgram(PLATFORM_STUDIO, mp, part).operations;
  const drilled = ops.filter(op => op.kind === 'drill' && op.purpose === 'pocket');
  const count = pockets.filter(h => part.ids[0] === h.board).length;
  assert.equal(drilled.length, 3 * count, 'three bores for each pocket');
  assert.ok(drilled.every(op => op.kind === 'drill' && op.diameterMm === CABINEO_POCKET.boreMm && op.depthMm === CABINEO_POCKET.depthMm));
  assert.ok(!ops.some(op => op.kind === 'slot' && op.purpose === 'joint'), 'no joint slot for a pocket');
  const clamex = joined('clamex'), grooved = clamex.parts.find(p => p.ids.some(i => clamex.holes.some(h => h.slot && h.board === i)))!;
  assert.match(compilePartProgram(PLATFORM_STUDIO, clamex, grooved).note ?? '', /joint slots cut with the joiner at the bench/);
});

test('Cabineo and Clamex · a pocket or groove keeps clear of a runner\'s screws, and the drinks cabinet builds', () => {
  const cabinet = constructionCases.find(([name]) => name === 'piece-preset-drinks-cabinet')![1];
  for (const joints of ['cabineo', 'clamex'] as const) {
    const mp = makePiece(PLATFORM_STUDIO, alone(withMethod(cabinet, 'joints', joints)), 1)!;
    assert.deepEqual(verifyPiece(PLATFORM_STUDIO, mp), [], joints);
    for (const s of mp.holes.filter(h => h.slot)) for (const h of mp.holes) {
      if (h === s || h.board !== s.board || h.of === s.of) continue;
      assert.equal(boresClash(mp.boards[s.board]!, s, h)?.kind === 'clash', false, `${joints}: clear of every other hole`);
    }
  }
});

test('Cabineo and Clamex · the drilling check names a hole off its line and an access hole that misses its groove', () => {
  const cab = joined('cabineo'), i = cab.fittings.findIndex(f => f.kind === 'cabineo');
  const moved = cab.holes.map(h => h.of === i && h.kind === 'pilot' ? { ...h, at: h.at.map((v, k) => k === h.axis ? v : v + 3) as unknown as typeof h.at } : h);
  assert.ok(verifyPiece(PLATFORM_STUDIO, { ...cab, holes: moved }).some(d => d.kind === 'connector' && /off its screw's line/.test(d.what)));
  const clx = joined('clamex'), k = clx.fittings.findIndex(f => f.kind === 'clamex');
  const shallow = clx.holes.map(h => h.of === k && h.kind === 'access' ? { ...h, depth: 2 } : h);
  assert.ok(verifyPiece(PLATFORM_STUDIO, { ...clx, holes: shallow }).some(d => d.kind === 'connector' && /does not reach its clamex/.test(d.what)));
});
