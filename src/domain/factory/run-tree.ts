import type { BuildModel, BuiltRunPart } from '../engine/build-model';
import { installationKind } from '../kitchen/kitchen-units';
import { RUN_TOLERANCE, unitAxes } from '../kitchen/kitchen-runs';
import { resolveMaterials } from '../materials/configured-materials';
import { bandingFromCode, cutSizeFromBanding, edgeMapTag, resolveBanding } from './part-edges';
import type { FactoryPart, ProductTreeOptions, WorktopCutout } from './product-tree';

/**
 * Kitchen run slab compilation (worktops split to max stock length with sink/hob CNC cutouts,
 * backsplashes, continuous plinths) and adjacent inter-cabinet connecting joints.
 */

export interface FactoryRun {
  readonly code: string;
  readonly runLabel: string;
  readonly kind: BuiltRunPart['kind'];
  readonly units: readonly (number | string)[];
  readonly parts: readonly FactoryPart[];
  /** Number of stock-length seams in this run (each worktop seam requires 3 connecting dogbone bolts). */
  readonly seams: number;
}

export interface InterCabinetJoint {
  readonly leftMark: string;
  readonly rightMark: string;
  readonly seamHeightMm: number;
  readonly connectors: number;
  readonly fastener: string;
}

const mm = (cm: number) => Math.round(cm * 100) / 10;

/** Compile shared kitchen run parts (worktops, backsplashes, plinths) into buildable slabs with cutouts and seams. */
export function buildRunTree(model: BuildModel, options: ProductTreeOptions): FactoryRun[] {
  const maxSlabMm = options.maxWorktopSlabMm ?? 4100;
  return model.runs.map((run, idx) => {
    const code = `R${idx + 1}`;
    const totalLengthMm = mm(run.length), widthMm = mm(run.width), thicknessMm = mm(run.thickness);
    const slabCount = Math.max(1, Math.ceil(totalLengthMm / maxSlabMm));
    const slabLengthMm = Math.round((totalLengthMm / slabCount) * 10) / 10;
    const edgeCode = run.kind === 'backsplash' ? 'L2 W2' : 'L1';
    const decorId = run.decorId ?? resolveMaterials(run.design).carcassDecorId;
    const banding = resolveBanding(
      { edges: edgeCode, banding: bandingFromCode(edgeCode), decorId },
      decorId,
      options.bandOverrideMm,
    );
    const { u, v } = unitAxes(run.span.angle);

    // Project sink & hob fixtures onto this worktop span as nominal CNC cutouts.
    const allCutouts: WorktopCutout[] = run.kind === 'worktop'
      ? run.cutouts.flatMap(fixtureMark => {
          const fx = model.placed.find(p => p.mark === fixtureMark);
          if (!fx || (fx.fixture !== 'sink' && fx.fixture !== 'hob')) return [];
          const alongFromCenterCm = (fx.x - run.span.x) * u.x + (fx.z - run.span.z) * u.z;
          const acrossFromCenterCm = (fx.x - run.span.x) * v.x + (fx.z - run.span.z) * v.z;
          const cutL = Math.max(200, mm(fx.design.w) - 40);
          const cutW = Math.max(200, Math.min(widthMm - 100, 490));
          return [{
            fixtureMark, fixtureKind: fx.fixture,
            centerAlongMm: Math.round((totalLengthMm / 2 + mm(alongFromCenterCm)) * 10) / 10,
            centerAcrossMm: Math.round((widthMm / 2 + mm(acrossFromCenterCm)) * 10) / 10,
            lengthMm: cutL, widthMm: cutW, status: 'nominal-confirm-template' as const,
          }];
        })
      : [];

    const kindTag = run.kind === 'worktop' ? 'WT' : run.kind === 'backsplash' ? 'BS' : 'PL';
    const label = run.kind === 'worktop' ? 'Worktop slab' : run.kind === 'backsplash' ? 'Backsplash' : 'Run plinth';
    const parts: FactoryPart[] = Array.from({ length: slabCount }, (_, sIdx) => {
      const sStart = sIdx * slabLengthMm, sEnd = sStart + slabLengthMm;
      const slabCutouts = allCutouts
        .filter(c => c.centerAlongMm >= sStart && c.centerAlongMm <= sEnd)
        .map(c => ({ ...c, centerAlongMm: Math.round((c.centerAlongMm - sStart) * 10) / 10 }));
      const cutCm = cutSizeFromBanding(
        { length: slabLengthMm / 10, width: widthMm / 10, thickness: thicknessMm / 10 },
        banding,
      );
      const notes: string[] = [];
      if (slabCount > 1) notes.push(`slab ${sIdx + 1} of ${slabCount}; join with dogbone bolts`);
      if (slabCutouts.length) notes.push(`cutouts (${slabCutouts.map(c => c.fixtureMark).join(', ')}): confirm manufacturer template`);
      return {
        code: `${code}-${kindTag}${sIdx + 1}`,
        unitMark: run.run, assemblyCode: code, assemblyKind: 'run',
        name: label, qty: 1, decorId,
        finishedMm: { length: slabLengthMm, width: widthMm, thickness: thicknessMm },
        cutMm: { length: mm(cutCm.length), width: mm(cutCm.width), thickness: mm(cutCm.thickness) },
        banding, edgeCode, edgeMap: edgeMapTag(banding),
        ...(slabCutouts.length ? { cutouts: slabCutouts } : {}),
        ...(notes.length ? { note: notes.join('; ') } : {}),
      };
    });
    return { code, runLabel: run.run, kind: run.kind, units: run.units, parts, seams: slabCount - 1 };
  });
}

/** Detect adjacent cabinets sharing a vertical side-to-side face so the factory kits M4 connecting screws. */
export function findInterCabinetJoints(model: BuildModel): InterCabinetJoint[] {
  const out: InterCabinetJoint[] = [];
  const cabinets = model.pieces.filter(p => !p.piece.fixture && !installationKind(p.piece.design));
  for (let i = 0; i < cabinets.length; i++) {
    for (let j = i + 1; j < cabinets.length; j++) {
      const a = cabinets[i]!.piece, b = cabinets[j]!.piece;
      const da = Math.abs(((a.angle - b.angle) % 360 + 540) % 360 - 180);
      if (da > .5) continue;
      const { u, v } = unitAxes(a.angle);
      const dx = b.x - a.x, dz = b.z - a.z;
      const alongDist = Math.abs(dx * u.x + dz * u.z);
      const backA = (a.x * v.x + a.z * v.z) - a.design.d / 2;
      const backB = (b.x * v.x + b.z * v.z) - b.design.d / 2;
      if (Math.abs(backA - backB) > RUN_TOLERANCE) continue;
      const expected = (a.design.w + b.design.w) / 2;
      if (Math.abs(alongDist - expected) > RUN_TOLERANCE) continue;
      const yOverlap = Math.min(a.y + a.design.h, b.y + b.design.h) - Math.max(a.y, b.y);
      if (yOverlap < 20) continue;
      const heightMm = mm(yOverlap);
      const connectors = heightMm >= 1400 ? 6 : 4;
      const left = (dx * u.x + dz * u.z) >= 0 ? a : b;
      const right = left === a ? b : a;
      out.push({
        leftMark: left.mark, rightMark: right.mark, seamHeightMm: heightMm,
        connectors, fastener: 'M4 × 32 sleeve nut & screw',
      });
    }
  }
  return out;
}
