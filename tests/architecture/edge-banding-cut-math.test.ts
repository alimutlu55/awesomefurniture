import type { DrawingInput } from '../../src/furniture/domain/placed-piece';
import { PLATFORM_STUDIO } from '../helpers/platform-catalog';
import test from 'node:test';
import assert from 'node:assert/strict';
import { createInitialDesign } from '../../src/furniture/domain/wardrobe/default-design';
import type { EditorDesign } from '../../src/design/domain/wardrobe/editor-design';
import { makePiece } from '../../src/build/domain/make-parts';
import {
  cutSizeFromBanding,
  edgeDeductionsMm,
  resolveBanding,
  type EdgeBandMap,
  type EdgeBandPolicy,
} from '../../src/furniture/domain/boards/part-edges';
import { compilePartProgram } from '../../src/build/domain/factory/part-program';
import { compileFactoryJob } from '../../src/documents/domain/factory/compile-factory-job';

const asInput = (design: EditorDesign, name = 'Wardrobe'): DrawingInput => ({
  pieces: [{ id: 1, name, x: 0, y: 0, z: 0, angle: 0, design }],
});

const approx = (actual: number, expected: number, eps = 1e-6, msg?: string) => {
  assert.ok(Math.abs(actual - expected) <= eps, `${msg ?? 'mismatch'}: got ${actual}, expected ${expected}`);
};

/** Physical edgebander simulation: saw cuts raw blank, diamond head pre-mills each banded edge, then tape is glued. */
function simulateEdgebander(cutMm: number, edges: readonly ({ thicknessMm: number; preMillMm: number } | undefined)[]): number {
  let size = cutMm;
  for (const e of edges) {
    if (!e) continue;
    size = size - e.preMillMm + e.thicknessMm;
  }
  return Number(size.toPrecision(12));
}

test('edge banding · signed deductions preserve exact finished size after pre-milling and taping across all regimes', () => {
  const cases: readonly { name: string; tape: number; preMill: number; expectedDeduction: number }[] = [
    { name: '0.4 mm PVC with 1.0 mm pre-mill (oversize cut)', tape: 0.4, preMill: 1.0, expectedDeduction: -0.6 },
    { name: '0.8 mm ABS with 1.0 mm pre-mill (oversize cut)', tape: 0.8, preMill: 1.0, expectedDeduction: -0.2 },
    { name: '1.0 mm ABS with 1.0 mm pre-mill (zero net)', tape: 1.0, preMill: 1.0, expectedDeduction: 0 },
    { name: '2.0 mm ABS with 0.5 mm pre-mill (undersize cut)', tape: 2.0, preMill: 0.5, expectedDeduction: 1.5 },
    { name: '2.0 mm ABS with 0.0 mm pre-mill (undersize cut)', tape: 2.0, preMill: 0.0, expectedDeduction: 2.0 },
  ];

  const finished = { length: 71.6, width: 59.7, thickness: 1.8 }; // 716 x 597 x 18 mm
  for (const c of cases) {
    const spec = { thicknessMm: c.tape, preMillMm: c.preMill, role: 'exposed' as const };
    const banding: EdgeBandMap = { u0: spec, u1: spec, v0: spec, v1: spec };
    const d = edgeDeductionsMm(banding);
    approx(d.u0, c.expectedDeduction, 1e-9, `${c.name}: u0 deduction`);
    approx(d.length, 2 * c.expectedDeduction, 1e-9, `${c.name}: length deduction`);
    approx(d.width, 2 * c.expectedDeduction, 1e-9, `${c.name}: width deduction`);

    const cut = cutSizeFromBanding(finished, banding);
    const finalL = simulateEdgebander(cut.length * 10, [banding.u0, banding.u1]);
    const finalW = simulateEdgebander(cut.width * 10, [banding.v0, banding.v1]);
    approx(finalL, finished.length * 10, 1e-6, `${c.name}: physical length after edgebanding`);
    approx(finalW, finished.width * 10, 1e-6, `${c.name}: physical width after edgebanding`);
  }

  // Asymmetric mixed edges: 2.0 mm front exposed + 0.4 mm back seal, 1.0 mm pre-mill on both.
  const asym: EdgeBandMap = {
    v1: { thicknessMm: 2.0, preMillMm: 1.0, role: 'exposed' },
    v0: { thicknessMm: 0.4, preMillMm: 1.0, role: 'seal' },
  };
  const dAsym = edgeDeductionsMm(asym);
  approx(dAsym.v1, 1.0, 1e-9, '2.0 tape - 1.0 preMill = +1.0');
  approx(dAsym.v0, -0.6, 1e-9, '0.4 tape - 1.0 preMill = -0.6');
  approx(dAsym.width, 0.4, 1e-9, 'net width deduction = +0.4 mm');
  const cutAsym = cutSizeFromBanding(finished, asym);
  approx(cutAsym.width * 10, 596.6, 1e-6, '597.0 - 0.4 = 596.6 mm');
  approx(simulateEdgebander(cutAsym.width * 10, [asym.v0, asym.v1]), 597.0, 1e-6, 'asymmetric round-trip');
});

test('edge banding · pre-edge CNC bore coordinates round-trip exactly through edgebander pre-milling and taping', () => {
  const design: EditorDesign = {
    ...createInitialDesign(), w: 100, h: 200, d: 60, n: 2, wt: [1, 1], doors: 'hinged',
    secs: [[{ k: 'shelf', h: 35 }], [{ k: 'long', h: 160 }]],
  };
  const mp = makePiece(PLATFORM_STUDIO, asInput(design), 1)!;
  const door = mp.parts.find(p => p.stock === 'door')!;

  // Oversize raw blank regime: 0.4 mm tape + 1.0 mm pre-mill -> +0.6 mm raw stock per edge.
  const policyOversize: EdgeBandPolicy = { frontMm: 0.4, carcassMm: 0.4, preMillMm: 1.0 };
  const progPreA = compilePartProgram(PLATFORM_STUDIO, mp, door, { datum: 'pre-edge', edgePolicy: policyOversize });
  const progFinA = compilePartProgram(PLATFORM_STUDIO, mp, door, { datum: 'finished', edgePolicy: policyOversize });
  approx(progPreA.cutMm.length, progFinA.finishedMm.length + 1.2, 0.05, 'oversize cut length (+0.6 × 2)');
  approx(progPreA.cutMm.width, progFinA.finishedMm.width + 1.2, 0.05, 'oversize cut width (+0.6 × 2)');
  approx(progPreA.datumOffsetMm.u, -0.6, 1e-6, 'u datum offset is -0.6 mm');
  approx(progPreA.datumOffsetMm.v, -0.6, 1e-6, 'v datum offset is -0.6 mm');

  const cupPreA = progPreA.operations.find(o => o.kind === 'drill' && o.purpose === 'cup');
  const cupFinA = progFinA.operations.find(o => o.kind === 'drill' && o.purpose === 'cup');
  assert.ok(cupPreA?.kind === 'drill' && cupFinA?.kind === 'drill');
  approx(cupPreA.uMm - 1.0 + 0.4, cupFinA.uMm, 0.05, 'cup u coordinate exact after 1.0 preMill + 0.4 tape');
  approx(cupPreA.vMm - 1.0 + 0.4, cupFinA.vMm, 0.05, 'cup v coordinate exact after 1.0 preMill + 0.4 tape');

  // Undersize raw blank regime: 2.0 mm front tape + 0.5 mm pre-mill -> -1.5 mm raw stock per edge.
  const policyUndersize: EdgeBandPolicy = { frontMm: 2.0, carcassMm: 0.8, preMillMm: 0.5 };
  const progPreB = compilePartProgram(PLATFORM_STUDIO, mp, door, { datum: 'pre-edge', edgePolicy: policyUndersize });
  const progFinB = compilePartProgram(PLATFORM_STUDIO, mp, door, { datum: 'finished', edgePolicy: policyUndersize });
  const cupPreB = progPreB.operations.find(o => o.kind === 'drill' && o.purpose === 'cup');
  const cupFinB = progFinB.operations.find(o => o.kind === 'drill' && o.purpose === 'cup');
  assert.ok(cupPreB?.kind === 'drill' && cupFinB?.kind === 'drill');
  approx(cupPreB.uMm - 0.5 + 2.0, cupFinB.uMm, 0.05, 'cup u coordinate exact after 0.5 preMill + 2.0 tape');
  approx(cupPreB.vMm - 0.5 + 2.0, cupFinB.vMm, 0.05, 'cup v coordinate exact after 0.5 preMill + 2.0 tape');
});

test('edge banding · role-based EdgeBandPolicy propagates identically across FactoryJob parts, PartPrograms, and JobNesting', () => {
  const design: EditorDesign = {
    ...createInitialDesign(), w: 100, h: 200, d: 60, n: 2, wt: [1, 1], doors: 'hinged',
    secs: [[{ k: 'shelf', h: 35 }], [{ k: 'long', h: 160 }]],
  };
  const policy: EdgeBandPolicy = { frontMm: 2.0, carcassMm: 0.8, sealMm: 0.4, preMillMm: 1.0 };
  const job = compileFactoryJob(PLATFORM_STUDIO, asInput(design), { edgePolicy: policy, datum: 'pre-edge' });

  const doorPart = job.tree.allParts.find(p => p.assemblyKind === 'front')!;
  const sidePart = job.tree.allParts.find(p => p.name === 'Side')!;
  assert.ok(doorPart && sidePart);

  approx(doorPart.banding.v1!.thicknessMm, 2.0, 1e-9, 'door gets frontMm = 2.0');
  approx(doorPart.banding.v1!.preMillMm, 1.0, 1e-9, 'door gets preMillMm = 1.0');
  approx(doorPart.cutMm.length, doorPart.finishedMm.length - 2.0, 0.1, 'door cut length = finished - 2*(2.0 - 1.0)');
  approx(doorPart.cutMm.width, doorPart.finishedMm.width - 2.0, 0.1, 'door cut width = finished - 2*(2.0 - 1.0)');

  approx(sidePart.banding.v1!.thicknessMm, 0.8, 1e-9, 'side gets carcassMm = 0.8');
  approx(sidePart.banding.v1!.preMillMm, 1.0, 1e-9, 'side gets preMillMm = 1.0');
  approx(sidePart.cutMm.length, sidePart.finishedMm.length, 0.1, 'side length unbanded -> unchanged');
  approx(sidePart.cutMm.width, sidePart.finishedMm.width + 0.2, 0.1, 'side width = finished - (0.8 - 1.0) = finished + 0.2');

  for (const part of job.tree.allParts) {
    const prog = job.programByCode.get(part.code)!;
    approx(prog.cutMm.length, part.cutMm.length, 0.1, `${part.code}: PartProgram cut length === FactoryPart`);
    approx(prog.cutMm.width, part.cutMm.width, 0.1, `${part.code}: PartProgram cut width === FactoryPart`);
    const nested = job.nesting.sheets.flatMap(s => s.parts).find(n => n.partCode === part.code);
    if (nested) {
      const [nL, nW] = nested.turned ? [nested.widthMm, nested.lengthMm] : [nested.lengthMm, nested.widthMm];
      approx(nL, part.cutMm.length, 0.1, `${part.code}: JobNesting length === FactoryPart`);
      approx(nW, part.cutMm.width, 0.1, `${part.code}: JobNesting width === FactoryPart`);
    }
  }
});

test('edge banding · rounded-corner CNC contour radius deducts tape thickness rather than net pre-mill', () => {
  const design: EditorDesign = {
    ...createInitialDesign(), w: 100, h: 200, d: 60, n: 2, wt: [1, 1], doors: 'hinged',
    fronts: { style: 'rounded' },
    secs: [[{ k: 'shelf', h: 35 }], [{ k: 'long', h: 160 }]],
  };
  const mp = makePiece(PLATFORM_STUDIO, asInput(design), 1)!;
  const door = mp.parts.find(p => p.stock === 'door')!;
  const policy: EdgeBandPolicy = { frontMm: 2.0, carcassMm: 0.8, preMillMm: 1.0 };
  const progPre = compilePartProgram(PLATFORM_STUDIO, mp, door, { datum: 'pre-edge', edgePolicy: policy });
  const progFin = compilePartProgram(PLATFORM_STUDIO, mp, door, { datum: 'finished', edgePolicy: policy });
  assert.ok(progPre.contourCornersMm.length > 0 && progFin.contourCornersMm.length > 0);
  approx(progFin.contourCornersMm[0]!.r - progPre.contourCornersMm[0]!.r, 2.0, 0.1, 'contour radius shrinks by full tape thickness');
  // A contour edgebander does not pre-mill: the straight edges are cut back by the whole tape too, so each curve stays
  // tangent to the edges beside it (its centre where the finished one is) instead of standing a pre-mill proud.
  approx(progPre.finishedMm.length - progPre.cutMm.length, 4.0, 1e-6, 'length cut back by the whole tape at both ends');
  approx(progPre.finishedMm.width - progPre.cutMm.width, 4.0, 1e-6, 'width cut back by the whole tape at both sides');
  approx(progPre.datumOffsetMm.u + progPre.contourCornersMm[0]!.r, progFin.contourCornersMm[0]!.r, 0.1, 'curve centre where the finished one is');
});

test('edge banding · resolveBanding distinguishes seal and exposed edge roles', () => {
  const b = {
    edges: 'L2',
    stock: 'carcass' as const,
    banding: {
      v1: { thicknessMm: 0, preMillMm: 0, role: 'exposed' as const },
      v0: { thicknessMm: 0, preMillMm: 0, role: 'seal' as const },
    },
  };
  const resolved = resolveBanding(PLATFORM_STUDIO, b, undefined, { carcassMm: 1.0, sealMm: 0.4, preMillMm: 0.5 });
  approx(resolved.v1!.thicknessMm, 1.0, 1e-9);
  approx(resolved.v0!.thicknessMm, 0.4, 1e-9);
  approx(resolved.v1!.preMillMm, 0.5, 1e-9);
  approx(resolved.v0!.preMillMm, 0.5, 1e-9);
});

test('edge banding · the pre-mill a business sets for its edgebander reaches the job and Make', () => {
  const plain: EditorDesign = { ...createInitialDesign(), w: 100, h: 200, d: 60, n: 2, wt: [1, 1], secs: [[{ k: 'shelf', h: 35 }], [{ k: 'long', h: 160 }]] };
  const milled: EditorDesign = { ...plain, construction: { ...plain.construction!, edgePreMillMm: 1 } };
  const sideOf = (design: EditorDesign) => compileFactoryJob(PLATFORM_STUDIO, asInput(design)).tree.allParts.find(p => p.name === 'Side')!;
  const before = sideOf(plain), after = sideOf(milled);
  assert.equal(before.banding.v1!.preMillMm, 0, 'no pre-mill set: none');
  assert.equal(after.banding.v1!.preMillMm, 1, 'the piece\'s pre-mill on its banded edge');
  approx(after.cutMm.width - before.cutMm.width, 1, 1e-6, 'the saw cuts the banded edge 1 mm over');
  approx(after.cutMm.length, before.cutMm.length, 1e-6, 'an unbanded edge is cut as before');
  const makeSide = makePiece(PLATFORM_STUDIO, asInput(milled), 1)!.parts.find(p => p.name === 'Side')!;
  assert.equal(makeSide.banding?.v1?.preMillMm, 1, 'Make\'s cut list takes it too');
  // A job's own policy overrides it; a job's flat tape keeps it.
  assert.equal(compileFactoryJob(PLATFORM_STUDIO, asInput(milled), { edgePolicy: { preMillMm: 0.5 } }).tree.allParts.find(p => p.name === 'Side')!.banding.v1!.preMillMm, 0.5);
  assert.equal(compileFactoryJob(PLATFORM_STUDIO, asInput(milled), { bandOverrideMm: 2 }).tree.allParts.find(p => p.name === 'Side')!.banding.v1!.preMillMm, 1);
});
