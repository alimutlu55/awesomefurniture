import { grainDirectionOf } from './stock-sheet';

import type { StudioContext } from '../catalog/studio-context';
/**
 * Running grain: the fronts of a piece cut one after another from the same sheet, so the wood figure runs on over the gaps
 * between them (stacked drawer fronts in a column, doors of one height side by side). The one rule of which fronts those are
 * and in what order.
 */

/** A front as the rule reads it: its box on the piece's face (centimetres), what it is cut from and how thick (millimetres). */
export interface GrainFace {
  readonly x0: number; readonly x1: number; readonly y0: number; readonly y1: number;
  readonly decorId: string; readonly thickness: number;
}
/** Fronts cut one after another: their places in the list given, in order (from the bottom up, or from the left), and whether
 * they follow each other along the sheet's grain or across it. */
export interface GrainRun { readonly axis: 'along' | 'across'; readonly faces: readonly number[] }

/** The runs of a piece's fronts, all of grained decors (`hasGrain`). A front in no run is cut on its own. */
export function runningGrain(studioCtx: StudioContext, faces: readonly GrainFace[]): GrainRun[] {
  const runs: GrainRun[] = [], taken = new Set<number>();
  const collect = (keyOf: (f: GrainFace) => string, before: (a: GrainFace, b: GrainFace) => number, alongFor: 'vertical' | 'horizontal') => {
    const lines = new Map<string, number[]>();
    faces.forEach((f, i) => {
      if (taken.has(i)) return;
      const key = `${f.decorId}|${f.thickness}|${keyOf(f)}`;
      lines.set(key, [...lines.get(key) ?? [], i]);
    });
    for (const line of lines.values()) {
      if (line.length < 2) continue;
      line.sort((a, b) => before(faces[a]!, faces[b]!));
      line.forEach(i => taken.add(i));
      runs.push({ axis: grainDirectionOf(studioCtx, faces[line[0]!]!.decorId) === alongFor ? 'along' : 'across', faces: line });
    }
  };
  // 1. Stacked columns (e.g., 3-drawer kitchen base or chest of drawers): same x0/x1 within 0.5 cm, same decor & thickness.
  collect(f => `${Math.round(f.x0 * 2)}|${Math.round(f.x1 * 2)}`, (a, b) => a.y0 - b.y0, 'vertical');
  // 2. Side-by-side rows (e.g., paired wardrobe doors or adjacent kitchen cupboard doors): same y0/y1 within 0.5 cm.
  collect(f => `${Math.round(f.y0 * 2)}|${Math.round(f.y1 * 2)}`, (a, b) => a.x0 - b.x0, 'horizontal');
  return runs;
}
