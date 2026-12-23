import type { PlacedPiece } from '../../../furniture/domain/placed-piece';
import type { Board } from '../../../furniture/domain/boards/cabinet-boards';
import { pieceGrain } from '../../../build/domain/running-grain';
import type { SheetDimensions } from '../../../furniture/domain/make/stock-sheet';
import type { FactoryAssembly, FactoryPart, GrainMatchGroup } from './product-tree';

import type { StudioContext } from '../../../catalogue/domain/studio-context';
/**
 * Assigns continuous-grain matching groups (`GrainMatchGroup`) to visible facade parts sharing the same grained decor and
 * thickness, by the piece's one rule of running grain (make/running-grain.ts).
 *
 * Job nesting uses these groups to lock adjacent facade parts into contiguous strip/block layouts so veneer or
 * synchronized woodgrain flows unbroken across cabinet reveals.
 */
export function assignFacadeGrainGroups(
  studioCtx: StudioContext,
  piece: Pick<PlacedPiece, 'mark' | 'design'>,
  assemblies: readonly FactoryAssembly[], boards: readonly Board[], sheets?: Readonly<Record<string, SheetDimensions>>,
): FactoryAssembly[] {
  // The part each board is cut as. Exploded multi-part fronts (e.g. 5-piece Shaker stiles/rails) have distinct dimensions
  // from the parent leaf: that leaf is not cut whole.
  const whole = new Map<number, FactoryPart>();
  for (const part of assemblies.flatMap(a => a.parts)) {
    const at = part.boardIndices?.[0], board = at === undefined ? undefined : boards[at];
    if (part.qty !== 1 || !board) continue;
    if (Math.abs(Math.round(board.cut.length * 10) - Math.round(part.finishedMm.length)) > 1
      || Math.abs(Math.round(board.cut.width * 10) - Math.round(part.finishedMm.width)) > 1) continue;
    whole.set(at!, part);
  }

  const assigned = new Map<FactoryPart, GrainMatchGroup>();
  pieceGrain(studioCtx, piece.design, boards, { cut: at => whole.get(at)?.cutMm, sheets }).forEach((panel, n) => panel.fronts.forEach((f, order) =>
    assigned.set(whole.get(f.face)!, { id: `${piece.mark}-G${n + 1}`, order, axis: panel.axis, alongMm: f.along, acrossMm: f.across })));

  if (!assigned.size) return [...assemblies];
  return assemblies.map(asm => asm.parts.some(part => assigned.has(part))
    ? { ...asm, parts: asm.parts.map(part => { const grainGroup = assigned.get(part); return grainGroup ? { ...part, grainGroup } : part; }) } : asm);
}
