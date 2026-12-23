import { PLATFORM_STUDIO } from '../helpers/platform-catalog';
import test from 'node:test';
import assert from 'node:assert/strict';
import { constructionCases } from './construction-cases';
import { alone } from './rule-fixtures';
import { createInitialDesign } from '../../src/furniture/domain/wardrobe/default-design';
import { withMethod } from '../../src/furniture/domain/construction/piece-methods';
import { hardware } from '../../src/catalogue/domain/hardware/hardware-registry';
import { BISCUIT_DEPTH_MM, BISCUIT_MOUTH_MM, DOMINO_DEPTH_STOPS_MM, DOMINO_TENON } from '../../src/catalogue/domain/hardware/joiner-hardware';
import { assemblyPlan } from '../../src/build/domain/assembly-plan';
import { boresClash } from '../../src/furniture/domain/boards/bore-clearance';
import { CONNECTORS, dominoDepths } from '../../src/build/domain/make-connectors';
import { jointMaking } from '../../src/catalogue/domain/construction/joint-methods';
import { drillingSignature } from '../../src/build/domain/make-assembly';
import { type MakePiece, makePiece } from '../../src/build/domain/make-parts';
import { verifyPiece } from '../../src/build/domain/make-verify';
import { compilePartProgram } from '../../src/build/domain/factory/part-program';
import { partProgramToMpr } from '../../src/documents/domain/factory/cam/mpr-post';
import { partProgramToCix } from '../../src/documents/domain/factory/cam/cix-post';
import { partProgramToDxf } from '../../src/build/domain/factory/cam/dxf-post';
import type { EditorDesign } from '../../src/design/domain/wardrobe/editor-design';

/**
 * Joints cut with a joiner at the bench and glued: a loose tenon (Festool DOMINO 5 × 30) in a mortise in each board, a
 * biscuit (Lamello size 20) in a groove sawn in each. Their sizes are the makers'; where one cannot go the joint takes
 * a confirmat, as the method says.
 */

const make = (design: EditorDesign) => makePiece(PLATFORM_STUDIO, alone(design), 1)!;
const wardrobe: EditorDesign = { ...createInitialDesign(), w: 160, h: 220, d: 60, n: 2, wt: [1, 1], doors: 'hinged',
  secs: [[{ k: 'shelf', h: 40 }, { k: 'shelf', h: 40 }], [{ k: 'shelf', h: 40 }, { k: 'long', h: 150 }]] } as EditorDesign;
const joined = (joints: 'domino' | 'biscuit', design = wardrobe) => make({ ...design, construction: { joints, back: 'nailed' } });
const slotsOf = (mp: MakePiece) => mp.holes.filter(h => h.slot);

test('loose tenon · the mortises are the joiner\'s stops: half the tenon each side, or a shallower face mortise in a thin board', () => {
  assert.deepEqual(dominoDepths(18), { face: 15, end: 15 }, 'an 18 mm board leaves 3 mm behind a 15 mm mortise');
  assert.deepEqual(dominoDepths(16), { face: 12, end: 20 }, 'a 16 mm board: 12 mm in its face, 20 mm in the end');
  assert.equal(dominoDepths(14), null, 'a 14 mm board leaves no 3 mm behind even the shallowest stop');
  for (const t of [15, 16, 18, 19, 22, 25]) {
    const depths = dominoDepths(t)!;
    assert.ok(DOMINO_DEPTH_STOPS_MM.includes(depths.face as never) && DOMINO_DEPTH_STOPS_MM.includes(depths.end as never), `${t} mm: both on a stop`);
    assert.ok(depths.face + depths.end >= DOMINO_TENON.length, `${t} mm: room for the whole tenon`);
    assert.ok(t - depths.face >= 3, `${t} mm: 3 mm left behind the face mortise`);
  }
});

test('loose tenons and biscuits · every joint in the carcass has its two slots, facing each other, and the piece builds', () => {
  for (const joints of ['domino', 'biscuit'] as const) {
    const mp = joined(joints), kind = joints;
    assert.deepEqual(verifyPiece(PLATFORM_STUDIO, mp), [], joints);
    const fittings = mp.fittings.map((f, i) => [f, i] as const).filter(([f]) => f.kind === kind);
    assert.ok(fittings.length > 10, `${joints}: the carcass is joined with them`);
    for (const [f, i] of fittings) {
      const [a, b] = mp.holes.filter(h => h.of === i);
      assert.ok(a?.slot && b?.slot, `${joints}: two slots`);
      assert.deepEqual([a.board, b.board], f.boards, `${joints}: one in each board`);
      assert.equal(a.slot.along, b.slot.along, `${joints}: their mouths run the same way, along the joint`);
      assert.notEqual(a.slot.along, a.axis);
    }
  }
  const biscuit = slotsOf(joined('biscuit'));
  assert.ok(biscuit.every(h => h.d === 4 && h.depth === BISCUIT_DEPTH_MM && h.slot!.length === BISCUIT_MOUTH_MM), 'a size 20 groove: 4 mm wide, 12.3 mm deep');
  assert.equal(BISCUIT_MOUTH_MM, 65.7, 'the mouth a Ø100 mm cutter leaves at 12.3 mm deep');
  const domino = slotsOf(joined('domino'));
  assert.ok(domino.every(h => h.d === DOMINO_TENON.thickness && h.slot!.length === DOMINO_TENON.width), 'a 5 mm mortise at the tenon\'s width');
});

test('loose tenons and biscuits · a joint they cannot make takes a confirmat: too thin a face board, too short a joint', () => {
  // A face board 1.8 cm thick (along x) and the joint's length in centimetres.
  const board = (t: number) => ({ x0: 0, x1: t, y0: 0, y1: 50, z0: 0, z1: 60 }) as never;
  const fits = (key: string, t: number, length: number) => CONNECTORS[key]!.fits!({ joint: { face: 0, edge: 1, axis: 0, plane: t, side: 1 }, across: 1, run: 2, face: board(t), edge: board(1.8), twoSided: false }, length);
  assert.equal(fits('biscuit', 1.8, 7.1), true, 'a size 20 biscuit in a joint as wide as its 71 mm workpiece');
  assert.equal(fits('biscuit', 1.8, 7), false, 'not in a narrower one');
  assert.equal(fits('biscuit', 1.2, 30), false, 'nor in the face of a board under 13 mm');
  assert.equal(fits('domino', 1.5, 1.9), true, 'a tenon in a joint as long as it is wide, in a 15 mm board');
  assert.equal(fits('domino', 1.5, 1.8), false);
  assert.equal(fits('domino', 1.4, 30), false, 'no stop leaves 3 mm behind a mortise in a 14 mm board');
  for (const key of ['domino', 'biscuit']) assert.equal(jointMaking(key).instead, 'confirmat', `${key}: a confirmat where it cannot go`);
});

test('loose tenons and biscuits · a slot keeps clear of a runner\'s screws; where it finds no room that place takes a confirmat', () => {
  // A drinks cabinet: drawers level either side of a partition, their runners screwed just above the base.
  const cabinet = constructionCases.find(([name]) => name === 'piece-preset-drinks-cabinet')![1];
  for (const joints of ['domino', 'biscuit'] as const) {
    const mp = makePiece(PLATFORM_STUDIO, alone(withMethod(cabinet, 'joints', joints)), 1)!;
    assert.deepEqual(verifyPiece(PLATFORM_STUDIO, mp), [], joints);
    for (const s of slotsOf(mp)) for (const h of mp.holes) {
      if (h === s || h.board !== s.board || h.of === s.of) continue;
      assert.equal(boresClash(mp.boards[s.board]!, s, h)?.kind === 'clash', false, `${joints}: a slot clear of every other hole`);
    }
  }
});

test('loose tenons and biscuits · glued and closed square in a case clamp, with the joiner and glue among the tools', () => {
  for (const joints of ['domino', 'biscuit'] as const) {
    const plan = assemblyPlan(joined(joints)), label = hardware(joints)!.display.listLine.label.toLowerCase();
    assert.ok(plan.steps.some(s => s.checks.some(c => /case clamp/.test(c.text))), `${joints}: clamped`);
    assert.ok(plan.tools.includes(hardware(joints)!.assembly.cutWith!), `${joints}: the joiner that cuts the slots`);
    assert.ok(plan.tools.some(t => t.startsWith('Wood glue') && t.includes(label)), `${joints}: glue for the ${label}s`);
    const round = [...new Set(joined(joints).holes.filter(h => !h.slot).map(h => h.d))].sort((p, q) => p - q);
    assert.ok(plan.tools.includes('Drill with bits Ø ' + round.join(', ') + ' mm, and a depth stop for the blind holes'), `${joints}: a bit for each round hole, none for a slot`);
  }
});

test('loose tenons and biscuits · the slots go on the drawings and the DXF, and are cut at the bench, never on the machine', () => {
  const mp = joined('biscuit'), part = mp.parts.find(p => p.ids.some(i => slotsOf(mp).some(h => h.board === i)))!;
  const program = compilePartProgram(PLATFORM_STUDIO, mp, part);
  const slots = program.operations.filter(op => op.kind === 'slot' && op.purpose === 'joint');
  assert.ok(slots.length > 0, 'the program carries the joint slots');
  assert.match(program.note ?? '', /joint slots cut with the joiner at the bench/);
  for (const file of [partProgramToMpr(program), partProgramToCix(program)]) {
    assert.ok(!/12\.3/.test(file.content), `${file.format}: no joint slot is sent to the machine`);
  }
  assert.ok(partProgramToDxf(program).entities.some(e => /^(BOT_)?JOINER_SLOT_W4_Z12_3$/.test(e.layer)), 'the DXF draws the slot on its own layer');
  // Two boards drilled alike but slotted differently are not one part.
  const board = part.boards[0]!, own = mp.holes.filter(h => h.board === part.ids[0]);
  assert.notEqual(drillingSignature(board, own), drillingSignature(board, own.map(h => h.slot ? { ...h, slot: { ...h.slot, length: h.slot.length + 10 } } : h)));
});

test('loose tenons and biscuits · the drilling check names a joint missing a slot', () => {
  const mp = joined('domino'), i = mp.fittings.findIndex(f => f.kind === 'domino');
  const lost = mp.holes.find(h => h.of === i && h.slot)!;
  const defects = verifyPiece(PLATFORM_STUDIO, { ...mp, holes: mp.holes.filter(h => h !== lost) });
  assert.ok(defects.some(d => d.kind === 'connector' && /loose tenon .* has no slots set out/.test(d.what)), JSON.stringify(defects.map(d => d.what)));
});
