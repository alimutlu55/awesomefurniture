import {
  compileFactoryJob,
  exportJobCam,
  exportJobCutListCsv,
  exportJobDxf,
  type FactoryCompileOptions,
  type FactoryJob,
} from '../../domain/factory/compile-factory-job';
import type { CamProgramFile } from '../../domain/factory/cam/mpr-post';
import type { JobHardwareBom } from '../../domain/factory/job-hardware';
import type { PartLabel } from '../../domain/factory/job-nesting';
import type { EngineFinding } from '../../domain/engine/rules/engine-rules';
import { modelRevision } from '../../domain/drawings/manufacturing-validation';
import type { DxfDrawing } from '../../domain/make/part-dxf';
import { getDecor } from '../../domain/materials/decor-catalog';
import { drawingInputOf } from '../engine/scene-input';
import type { EditorScene } from '../projects/editor-scene';
import type { KnownItems } from '../../domain/catalog/known-items';

/**
 * Application-layer Factory Service: compiles, caches, gates, and releases verified production packages
 * (order-level CutRite/Ardis CSV, all-part DXF, HOMAG WoodWOP MPR, Biesse CIX, barcode labels, and
 * unified purchasing/kitting hardware BOMs) from an editor scene.
 */

export type FactoryReleaseResult =
  | { readonly ok: false; readonly job: FactoryJob; readonly blockers: readonly EngineFinding[] }
  | {
      readonly ok: true;
      readonly job: FactoryJob;
      readonly cutListCsv: string;
      readonly dxf: readonly DxfDrawing[];
      readonly mpr: readonly CamProgramFile[];
      readonly cix: readonly CamProgramFile[];
      readonly labels: readonly PartLabel[];
      readonly hardware: JobHardwareBom;
    };

export interface FactoryService {
  /** Compile (or return cached) `FactoryJob` for `scene` under `options`. */
  compile(scene: EditorScene, options?: FactoryCompileOptions): FactoryJob;
  /** Gate-checked production release: fails closed when any blocking DFM or buildability finding exists. */
  release(scene: EditorScene, options?: FactoryCompileOptions, materialName?: (decorId: string) => string): FactoryReleaseResult;
}

const defaultMaterialName = (decorId: string, known: KnownItems) => {
  try {
    const d = getDecor(decorId, known);
    return `${d.manufacturer} ${d.code} · ${d.name}`;
  } catch {
    return decorId;
  }
};

export function createFactoryService(known: KnownItems): FactoryService {
  let cachedKey = '';
  let cachedJob: FactoryJob | null = null;

  function compile(scene: EditorScene, options: FactoryCompileOptions = {}): FactoryJob {
    const input = drawingInputOf(scene);
    const key = modelRevision(input) + '|' + JSON.stringify(options);
    if (cachedJob && cachedKey === key) return cachedJob;
    cachedKey = key;
    cachedJob = compileFactoryJob(input, known, options);
    return cachedJob;
  }

  function release(
    scene: EditorScene,
    options: FactoryCompileOptions = {},
    materialName: (decorId: string) => string = decorId => defaultMaterialName(decorId, known),
  ): FactoryReleaseResult {
    const job = compile(scene, options);
    if (!job.ready) return { ok: false, job, blockers: job.blockers };
    return {
      ok: true,
      job,
      cutListCsv: exportJobCutListCsv(job, materialName, known),
      dxf: exportJobDxf(job),
      mpr: exportJobCam(job, 'mpr'),
      cix: exportJobCam(job, 'cix'),
      labels: job.labels,
      hardware: job.hardware,
    };
  }

  return { compile, release };
}
