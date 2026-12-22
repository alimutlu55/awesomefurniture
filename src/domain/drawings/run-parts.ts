import { resolveMaterials } from '../materials/configured-materials';
import { type KitchenSpan, kitchenSpans } from '../kitchen/kitchen-runs';
import { worktopStand } from '../kitchen/on-worktop';
import { plinthBoardThickness } from '../make/board-values';
import type { EditorDesign } from '../wardrobe/editor-design';
import { mm } from './drawing';
import type { PlacedPiece } from './room-pieces';

import type { StudioContext } from '../catalog/studio-context';
/**
 * The parts a kitchen run shares, which belong to no one piece: the worktop over a row of base units, the backsplash
 * behind it and the plinth under a row of floor units (kitchen-runs.ts). One list for everything that counts them:
 * the cutting list, and the engine's build model (weight, prices). Centimetres.
 */
export interface RunPart {
  readonly kind: KitchenSpan['kind'];
  /** The marks of the units it runs along: `K1–K3`, or one mark. */
  readonly run: string;
  /** Those units' ids, as the scene gives them. */
  readonly units: readonly (number | string)[];
  /** Its finished size: along the run, across, and its thickness. */
  readonly length: number;
  readonly width: number;
  readonly thickness: number;
  /** The decor chosen for it: a worktop's or a backsplash's own, a plinth's carcass decor. None for a worktop with no
   * decor chosen. */
  readonly decorId: string | undefined;
  /** The run's first unit's design: where its materials and settings come from. */
  readonly design: EditorDesign;
  /** The marks of the sinks and hobs standing on a worktop. */
  readonly cutouts: readonly string[];
  readonly span: KitchenSpan;
}

/** The edges of a run part that are banded, as the cutting list and the factory job both write them: a worktop's front
 * edge, a backsplash all round, a plinth none. */
export const runPartEdges = (kind: KitchenSpan['kind']) => (kind === 'worktop' ? 'L1' : kind === 'backsplash' ? 'L2 W2' : '—');

/** What a worktop with no decor chosen is cut from, wherever it is listed: its thickness, no board decor. */
export const plainWorktop = (thicknessCm: number) => 'Worktop ' + mm(thicknessCm);

export function runParts(studioCtx: StudioContext, pieces: readonly PlacedPiece[]): RunPart[] {
  const markOf = new Map(pieces.map(p => [p.id, p.mark]));
  const poses = pieces.map(p => ({ id: p.id, x: p.x, y: p.y, z: p.z, angle: p.angle, state: p.design }));
  const spans = kitchenSpans(studioCtx, poses), tops = spans.filter(s => s.kind === 'worktop');
  // The worktop each sink and hob is let into (kitchen/on-worktop.ts): the one it stands on.
  const letInto = pieces.filter(p => p.fixture === 'sink' || p.fixture === 'hob').map(p => ({ mark: p.mark, ...worktopStand(tops, poses.find(q => q.id === p.id)!) })).filter(({ lift }) => Math.abs(lift) < 1);
  return spans.map(s => {
    const marks = s.units.map(id => markOf.get(id as number)!).filter(Boolean), run = marks.length > 1 ? marks[0] + '–' + marks[marks.length - 1] : marks[0] ?? '';
    const design = pieces.find(p => p.id === s.units[0])!.design, materials = resolveMaterials(design);
    const part = { kind: s.kind, run, units: s.units, design, span: s, cutouts: [] as string[] };
    if (s.kind === 'worktop') {
      const cutouts = letInto.filter(({ top }) => top === s).map(({ mark }) => mark);
      return { ...part, length: s.length, width: s.depth, thickness: s.height, decorId: materials.worktopDecorId, cutouts };
    }
    if (s.kind === 'backsplash') return { ...part, length: s.length, width: s.height, thickness: s.depth, decorId: materials.backsplashDecorId };
    return { ...part, length: s.length, width: s.height, thickness: plinthBoardThickness(studioCtx, design), decorId: materials.carcassDecorId };
  });
}
