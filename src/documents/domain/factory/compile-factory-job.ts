import type { DrawingInput } from '../../../furniture/domain/placed-piece';
import { derivingOnce } from '../../../kit/domain/drawings/derive-once';
import { buildModel, type BuildModel, type BuildOptions } from '../../../checks/domain/build-model';
import { evaluate } from '../../../checks/domain/rules/rule-packs';
import type { EngineFinding, Evaluation } from '../../../checks/domain/rules/engine-rules';
import type { DxfDrawing } from '../../../build/domain/dxf-drawing';
import { hasGrain } from '../../../furniture/domain/make/stock-sheet';
import { partProgramToCix } from './cam/cix-post';
import { partProgramToDxf } from '../../../build/domain/factory/cam/dxf-post';
import { partProgramToMpr, type CamProgramFile } from './cam/mpr-post';
import { compileJobHardware, type JobHardwareBom } from './job-hardware';
import {
  jobCutListCsv,
  jobPartLabels,
  optimizeJobNesting,
  type JobNesting,
  type JobNestingOptions,
  type PartLabel,
} from './job-nesting';
import { edgeDeductionsMm, edgeMapTag } from '../../../furniture/domain/boards/part-edges';
import {
  compilePartProgram,
  type MachiningOp,
  type PartProgram,
  type ProgramDatum,
} from '../../../build/domain/factory/part-program';
import { buildProductTree, type FactoryJobTree, type FactoryPart, type ProductTreeOptions } from './product-tree';

import type { StudioContext } from '../../../catalogue/domain/studio-context';
/**
 * Top-level Woodworking Factory Compiler (`compileFactoryJob`).
 *
 * Compiles a scene (`DrawingInput`) in ONE synchronized pass (`derivingOnce`) into a complete,
 * verified manufacturing dossier:
 *   Source Design → BuildModel → DFM Gate → Product Tree (EBOM) → 6-Sided PartPrograms (BOP)
 *   → Job-Level Nesting & Offcuts → Unified Purchasing/Kitting Hardware BOM → Shop Labels & CAM Export.
 */

export interface FactoryCompileOptions extends BuildOptions, ProductTreeOptions, JobNestingOptions {
  /** Human/ERP job identifier embedded in barcodes and CAM headers (default derived from model revision). */
  readonly jobId?: string | undefined;
  /** Coordinate datum for CNC programs: `'pre-edge'` (deducting tape before CNC) or `'finished'`. */
  readonly datum?: ProgramDatum | undefined;
}

export interface FactoryJob {
  readonly jobId: string;
  readonly revision: string;
  readonly ready: boolean;
  readonly blockers: readonly EngineFinding[];
  readonly evaluation: Evaluation;
  readonly model: BuildModel;
  readonly tree: FactoryJobTree;
  readonly programs: readonly PartProgram[];
  readonly programByCode: ReadonlyMap<string, PartProgram>;
  readonly nesting: JobNesting;
  readonly hardware: JobHardwareBom;
  readonly labels: readonly PartLabel[];
}

function standaloneProgram(studioCtx: StudioContext, part: FactoryPart, datum: ProgramDatum): PartProgram {
  const deductions = edgeDeductionsMm(part.banding);
  const offset = datum === 'pre-edge' ? { u: deductions.u0, v: deductions.v0 } : { u: 0, v: 0 };
  const L = datum === 'pre-edge' ? part.cutMm.length : part.finishedMm.length;
  const W = datum === 'pre-edge' ? part.cutMm.width : part.finishedMm.width;
  const operations: MachiningOp[] = (part.cutouts ?? []).filter(c => !c.turnDeg).map(c => ({
    kind: 'pocket', face: 'top',
    u0Mm: Math.round((c.centerAlongMm - c.lengthMm / 2 - offset.u) * 10) / 10,
    v0Mm: Math.round((c.centerAcrossMm - c.widthMm / 2 - offset.v) * 10) / 10,
    u1Mm: Math.round((c.centerAlongMm + c.lengthMm / 2 - offset.u) * 10) / 10,
    v1Mm: Math.round((c.centerAcrossMm + c.widthMm / 2 - offset.v) * 10) / 10,
    depthMm: 0, purpose: 'cutout', cornerRadiusMm: c.cornerRadiusMm,
  }));
  const outlineFinishedMm = [
    { u: 0, v: 0 }, { u: part.finishedMm.length, v: 0 },
    { u: part.finishedMm.length, v: part.finishedMm.width }, { u: 0, v: part.finishedMm.width },
  ];
  const outlineCutMm = [{ u: 0, v: 0 }, { u: L, v: 0 }, { u: L, v: W }, { u: 0, v: W }];
  return {
    partCode: part.code, name: part.name, qty: part.qty, decorId: part.decorId,
    datum, route: operations.length > 0 ? 'cnc' : 'saw',
    grain: hasGrain(studioCtx, part.decorId) ? 'length' : 'none',
    finishedMm: part.finishedMm, cutMm: part.cutMm, datumOffsetMm: offset,
    banding: part.banding, edgeCode: part.edgeCode, edgeMap: part.edgeMap,
    outlineFinishedMm, outlineCutMm, contourCornersMm: [], operations,
    ...(part.note ? { note: part.note } : {}),
  };
}

/** Compile an entire scene into one authoritative, gate-checked `FactoryJob`. */
export function compileFactoryJob(studioCtx: StudioContext, input: DrawingInput, options: FactoryCompileOptions = {}): FactoryJob {
  return derivingOnce(() => {
    const model = buildModel(studioCtx, input, options);
    const evaluation = evaluate(studioCtx, model);
    const blockers = evaluation.findings.filter(f => f.severity === 'blocking');
    const tree = buildProductTree(studioCtx, model, options);
    const datum: ProgramDatum = options.datum ?? 'pre-edge';
    const jobId = options.jobId ?? `FD-${model.revision.slice(0, 8).toUpperCase()}`;

    const builtByMark = new Map(model.pieces.map(p => [p.piece.mark, p]));
    const programs: PartProgram[] = [];
    const programByCode = new Map<string, PartProgram>();
    const exploded = new Set<string>();

    for (const part of tree.allParts) {
      const built = builtByMark.get(part.unitMark);
      const mp = built && part.makePartNumber !== undefined
        ? built.make.parts.find(p => p.n === part.makePartNumber)
        : undefined;
      // Multi-part exploded front sub-parts have distinct dimensions from the parent door envelope -> standalone program.
      // A filler strip's finished width is without what is cut away on site (product-tree.ts); Make's board has it on.
      const over = mp?.boards[0]!.strip?.over ?? 0;
      const matchesMakePart = !!mp && !!built
        && Math.abs(Math.round(mp.cut.length * 10) - Math.round(part.finishedMm.length)) <= 1
        && Math.abs(Math.round((mp.cut.width - over) * 10) - Math.round(part.finishedMm.width)) <= 1;

      const prog = matchesMakePart
        // One Make part may be a line in several assemblies (the sides of every drawer alike): each runs its own number.
        ? { ...compilePartProgram(studioCtx, built.make, mp, {
            partCode: part.code,
            datum,
            ...(options.bandOverrideMm !== undefined ? { bandOverrideMm: options.bandOverrideMm } : {}),
            ...(options.edgePolicy !== undefined ? { edgePolicy: options.edgePolicy } : {}),
          }), qty: part.qty }
        : standaloneProgram(studioCtx, part, datum);
      if (mp && !matchesMakePart) exploded.add(part.code);
      programs.push(prog);
      programByCode.set(part.code, prog);
    }

    // A front made of several parts is drilled as one door once it is put together: its hinge cups and handle holes are
    // the Make part's, set out on the finished front in a program of the assembly's own (none of its parts carries them).
    for (const unit of tree.units) {
      const built = builtByMark.get(unit.mark);
      for (const asm of unit.assemblies) {
        const mp = built?.make.parts.find(p => p.n === asm.parts[0]?.makePartNumber);
        if (asm.kind !== 'front' || !built || !mp || !asm.parts.every(p => exploded.has(p.code))) continue;
        const whole = compilePartProgram(studioCtx, built.make, mp, { partCode: asm.code, datum: 'finished' });
        if (!whole.operations.length) continue;
        // Its parts carry their own tape and cut sizes: the front put together is its finished size, nothing deducted.
        const prog: PartProgram = {
          ...whole, name: `${asm.label}, assembled`, qty: 1, cutMm: whole.finishedMm, outlineCutMm: whole.outlineFinishedMm,
          banding: {}, edgeCode: '—', edgeMap: edgeMapTag({}), note: 'Drill the assembled front: hinge cups and handle holes',
        };
        programs.push(prog);
        programByCode.set(asm.code, prog);
      }
    }

    const nesting = optimizeJobNesting(studioCtx, model, tree, options);
    const hardware = compileJobHardware(studioCtx, model, tree);
    const labels = jobPartLabels(studioCtx, jobId, tree.allParts, programByCode);

    return {
      jobId,
      revision: model.revision,
      ready: blockers.length === 0,
      blockers,
      evaluation,
      model,
      tree,
      programs,
      programByCode,
      nesting,
      hardware,
      labels,
    };
  });
}

/** Export ALL machined parts of a compiled `FactoryJob` as layered DXF drawings. */
export function exportJobDxf(job: FactoryJob, includePlainSaw = false): DxfDrawing[] {
  return job.programs
    .filter(p => includePlainSaw || p.route !== 'saw')
    .map(p => partProgramToDxf(p, job.jobId.toLowerCase()));
}

/** Export ALL machined parts of a compiled `FactoryJob` as HOMAG WoodWOP (.mpr) or Biesse (.cix) CAM files. */
export function exportJobCam(job: FactoryJob, format: 'mpr' | 'cix', includePlainSaw = false): CamProgramFile[] {
  const translate = format === 'mpr' ? partProgramToMpr : partProgramToCix;
  return job.programs
    .filter(p => includePlainSaw || p.route !== 'saw')
    .map(p => translate(p, job.jobId.toLowerCase()));
}

/** Export the order-level CutRite/Ardis panel-saw CSV for a compiled `FactoryJob`. */
export function exportJobCutListCsv(
  studioCtx: StudioContext, job: FactoryJob, materialName: (decorId: string) => string, format: 'dxf' | 'mpr' | 'cix' = 'dxf',
): string {
  return jobCutListCsv(studioCtx, job.tree.allParts, job.programByCode, materialName, job.jobId, format);
}
