import { WORKTOP } from '../../../design/domain/kitchen/kitchen-units';

/**
 * A kitchen unit's worktop as built (B52): how far its worktop stands out past the carcass front, in centimetres. The
 * `worktopOverhang` parameter saves it on the unit in whole mm; a unit that saves none (the public app, every older
 * project) reads `WORKTOP.overhang`. A leaf: it imports only `kitchen-units.ts`, so the run, corner, drawing and 3D
 * readers below the parameter registry can all ask it.
 */
/** What the overhang is read from: the unit's saved construction. */
export interface WorktopDesign { readonly construction?: { readonly worktopOverhangMm?: number | undefined } | undefined }

export function worktopOverhangOf(design: WorktopDesign): number {
  const mm = design.construction?.worktopOverhangMm;
  return typeof mm === 'number' ? mm / 10 : WORKTOP.overhang;
}
