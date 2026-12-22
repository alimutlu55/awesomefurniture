import type { Board } from '../drawings/cabinet-boards';
import { grainDirectionOf, hasGrain } from '../make/stock-sheet';
import type { FactoryAssembly, FactoryPart, GrainMatchGroup } from './product-tree';

import type { StudioContext } from '../catalog/studio-context';
/**
 * Assigns continuous-grain matching groups (`GrainMatchGroup`) to visible facade parts (stacked drawer fronts in a
 * vertical column and adjacent same-height doors in a horizontal row) sharing the same grained decor and thickness.
 *
 * Job nesting uses these groups to lock adjacent facade parts into contiguous strip/block layouts so veneer or
 * synchronized woodgrain flows unbroken across cabinet reveals.
 */
export function assignFacadeGrainGroups(
  studioCtx: StudioContext,
  unitMark: string,
  assemblies: readonly FactoryAssembly[], boards: readonly Board[],
): FactoryAssembly[] {
  interface Candidate {
    readonly asmIdx: number;
    readonly partIdx: number;
    readonly part: FactoryPart;
    readonly board: Board;
  }

  const candidates: Candidate[] = [];
  assemblies.forEach((asm, asmIdx) => {
    asm.parts.forEach((part, partIdx) => {
      if (part.qty !== 1 || !part.boardIndices?.length || !hasGrain(studioCtx, part.decorId)) return;
      const board = boards[part.boardIndices[0]!]!;
      if ((board.stock !== 'front' && board.stock !== 'door') || board.behindDoor || board.strip) return;
      // Exploded multi-part fronts (e.g. 5-piece Shaker stiles/rails) have distinct dimensions from the parent leaf.
      if (Math.abs(Math.round(board.cut.length * 10) - Math.round(part.finishedMm.length)) > 1
        || Math.abs(Math.round(board.cut.width * 10) - Math.round(part.finishedMm.width)) > 1) return;
      candidates.push({ asmIdx, partIdx, part, board });
    });
  });

  const assigned = new Map<string, GrainMatchGroup>();
  const keyOf = (c: Candidate) => `${c.asmIdx}:${c.partIdx}`;
  let groupSeq = 0;

  // 1. Stacked columns (e.g., 3-drawer kitchen base or chest of drawers): same x0/x1 within 0.5 cm, same decor & thickness.
  const columns = new Map<string, Candidate[]>();
  for (const c of candidates) {
    const colKey = `${c.part.decorId}|${c.part.finishedMm.thickness}|${Math.round(c.board.x0 * 2)}|${Math.round(c.board.x1 * 2)}`;
    const list = columns.get(colKey) ?? [];
    list.push(c);
    columns.set(colKey, list);
  }
  for (const list of columns.values()) {
    if (list.length < 2) continue;
    list.sort((a, b) => a.board.y0 - b.board.y0);
    const id = `${unitMark}-G${++groupSeq}`;
    const axis = grainDirectionOf(studioCtx, list[0]!.part.decorId) === 'vertical' ? 'along' : 'across';
    list.forEach((c, order) => assigned.set(keyOf(c), { id, order, axis }));
  }

  // 2. Side-by-side rows (e.g., paired wardrobe doors or adjacent kitchen cupboard doors): same y0/y1 within 0.5 cm.
  const rows = new Map<string, Candidate[]>();
  for (const c of candidates) {
    if (assigned.has(keyOf(c))) continue;
    const rowKey = `${c.part.decorId}|${c.part.finishedMm.thickness}|${Math.round(c.board.y0 * 2)}|${Math.round(c.board.y1 * 2)}`;
    const list = rows.get(rowKey) ?? [];
    list.push(c);
    rows.set(rowKey, list);
  }
  for (const list of rows.values()) {
    if (list.length < 2) continue;
    list.sort((a, b) => a.board.x0 - b.board.x0);
    const id = `${unitMark}-G${++groupSeq}`;
    const axis = grainDirectionOf(studioCtx, list[0]!.part.decorId) === 'horizontal' ? 'along' : 'across';
    list.forEach((c, order) => assigned.set(keyOf(c), { id, order, axis }));
  }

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
