import type { Board } from '../drawings/cabinet-boards';
import { runningGrain, type GrainFace } from '../make/running-grain';
import { hasGrain } from '../make/stock-sheet';
import type { FactoryAssembly, GrainMatchGroup } from './product-tree';

import type { StudioContext } from '../catalog/studio-context';
/**
 * Assigns continuous-grain matching groups (`GrainMatchGroup`) to visible facade parts sharing the same grained decor and
 * thickness, by the piece's one rule of running grain (make/running-grain.ts).
 *
 * Job nesting uses these groups to lock adjacent facade parts into contiguous strip/block layouts so veneer or
 * synchronized woodgrain flows unbroken across cabinet reveals.
 */
export function assignFacadeGrainGroups(
  studioCtx: StudioContext,
  unitMark: string,
  assemblies: readonly FactoryAssembly[], boards: readonly Board[],
): FactoryAssembly[] {
  const candidates: { readonly key: string; readonly face: GrainFace }[] = [];
  assemblies.forEach((asm, asmIdx) => {
    asm.parts.forEach((part, partIdx) => {
      if (part.qty !== 1 || !part.boardIndices?.length || !hasGrain(studioCtx, part.decorId)) return;
      const board = boards[part.boardIndices[0]!]!;
      if ((board.stock !== 'front' && board.stock !== 'door') || board.behindDoor) return;
      // Exploded multi-part fronts (e.g. 5-piece Shaker stiles/rails) have distinct dimensions from the parent leaf.
      if (Math.abs(Math.round(board.cut.length * 10) - Math.round(part.finishedMm.length)) > 1
        || Math.abs(Math.round(board.cut.width * 10) - Math.round(part.finishedMm.width)) > 1) return;
      const { x0, x1, y0, y1 } = board;
      candidates.push({ key: `${asmIdx}:${partIdx}`, face: { x0, x1, y0, y1, decorId: part.decorId, thickness: part.finishedMm.thickness } });
    });
  });

  const assigned = new Map<string, GrainMatchGroup>();
  runningGrain(studioCtx, candidates.map(c => c.face)).forEach((run, n) => run.faces.forEach((at, order) =>
    assigned.set(candidates[at]!.key, { id: `${unitMark}-G${n + 1}`, order, axis: run.axis })));

  if (!assigned.size) return [...assemblies];
  return assemblies.map((asm, asmIdx) => {
    let changed = false;
    const parts = asm.parts.map((part, partIdx) => {
      const grainGroup = assigned.get(`${asmIdx}:${partIdx}`);
      if (!grainGroup) return part;
      changed = true;
      return { ...part, grainGroup };
    });
    return changed ? { ...asm, parts } : asm;
  });
}
