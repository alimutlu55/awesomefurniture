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
import type { EngineFinding } from '../../../checks/domain/rules/engine-rules';
import { modelRevision } from '../../../checks/domain/drawings/manufacturing-validation';
import type { DxfDrawing } from '../../../build/domain/dxf-drawing';
import { getDecor } from '../../../catalogue/domain/materials/decor-catalog';
import { drawingInputOf } from '../../../layout/application/scene-input';
import type { EditorScene } from '../../../editing/application/projects/editor-scene';
import type { StudioContext } from '../../../catalogue/domain/studio-context';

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

export function createFactoryService(studioCtx: StudioContext): FactoryService {
  /** A decor named as the cut list names it: maker, code and name, else its id. */
  const defaultMaterialName = (decorId: string) => {
    try {
      const d = getDecor(studioCtx, decorId);
      return `${d.manufacturer} ${d.code} · ${d.name}`;
    } catch {
      return decorId;
    }
  };
  let cachedKey = '';
  let cachedJob: FactoryJob | null = null;

  function compile(scene: EditorScene, options: FactoryCompileOptions = {}): FactoryJob {
    const input = drawingInputOf(scene);
    const key = modelRevision(input) + '|' + JSON.stringify(options);
    if (cachedJob && cachedKey === key) return cachedJob;
    cachedKey = key;
    cachedJob = compileFactoryJob(studioCtx, input, options);
    return cachedJob;
  }

  function release(
    scene: EditorScene,
    options: FactoryCompileOptions = {},
    materialName: (decorId: string) => string = defaultMaterialName,
  ): FactoryReleaseResult {
    const job = compile(scene, options);
    if (!job.ready) return { ok: false, job, blockers: job.blockers };
    return {
      ok: true,
      job,
      cutListCsv: exportJobCutListCsv(studioCtx, job, materialName),
      dxf: exportJobDxf(job),
      mpr: exportJobCam(job, 'mpr'),
      cix: exportJobCam(job, 'cix'),
      labels: job.labels,
      hardware: job.hardware,
    };
  }

  return { compile, release };
}
