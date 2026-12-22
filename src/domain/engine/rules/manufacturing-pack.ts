import type { Board } from '../../drawings/cabinet-boards';
import { type ManufacturingFinding, validateForManufacture } from '../../drawings/manufacturing-validation';
import type { BuildModel, BuiltPiece } from '../build-model';
import { bayAt } from '../physics/contents';
import { type EngineFinding, type Fix, type RulePack, pieceOfMark, showPiece } from './engine-rules';

import type { StudioContext } from '../../catalog/studio-context';
/**
 * The manufacturing check (domain/drawings/manufacturing-validation.ts) as a rule pack: the same findings the drawings
 * fail closed on, shown while the design is edited instead of only when drawings are issued. A critical finding blocks;
 * any other is a warning, and a door that opens about square before it meets something a note: it is open enough to use, and the
 * drawings still say it to the workshop. Where a filler strip gives its handle room beside a wall, the fix puts it on. Where the check names a board and the fix is a new partition, the fix splits the bay under it.
 */

/** About square: a door hinged against a wall stops a degree or two before it, at its handle. Degrees. */
const OPEN_ENOUGH = 85;
/** The fix that splits the bay a board spans, with a partition under its middle. */
function splitUnder(studioCtx: StudioContext, piece: BuiltPiece, b: Board | undefined): Fix[] {
  const bay = b ? bayAt(studioCtx, piece.piece.design, (b.x0 + b.x1) / 2) : -1;
  return bay < 0 ? [] : [{ label: 'Split the bay', action: { kind: 'split-bay', piece: piece.piece.id, bay } }];
}

function fromFinding(studioCtx: StudioContext, model: BuildModel, f: ManufacturingFinding): EngineFinding {
  const where = pieceOfMark(model, f.at?.mark ?? f.marks[0]), built = model.pieces.find(p => p.piece.id === where.piece);
  // Make's board list starts with the piece's cut boards in `pieceBoards` order, the order the check names boards by.
  const board = f.at?.board, boards = built && board !== undefined ? built.make.boards : [];
  const fixes: Fix[] = [];
  if (where.piece !== undefined) {
    if ((f.fix === 'Add a partition' || f.partition) && built) fixes.push(...splitUnder(studioCtx, built, boards[board!]));
    if (f.resize) fixes.push({ label: f.fix ?? 'Make it ' + f.resize.d + ' cm deep', action: { kind: 'set-size', piece: where.piece, axis: 'd', value: f.resize.d } });
    if (f.strip) fixes.push({ label: f.fix ?? 'Add a filler strip', action: { kind: 'wall-strip', piece: where.piece, ...f.strip } });
    // A pull-out behind sliding doors: the changes that free it, each one tap.
    for (const r of f.sliding?.remedies ?? []) fixes.push({ label: r.label, action: r.kind === 'bay-widths' ? { kind: 'set-bay-widths', piece: where.piece, widths: r.widths }
      : r.kind === 'leaves' ? { kind: 'set-sliding', piece: where.piece, sliding: { leaves: r.leaves } }
      : { kind: 'raise-item', piece: where.piece, bay: r.bay, item: r.item, by: r.by } });
    fixes.push(showPiece(where.piece));
  }
  const enough = f.opens !== undefined && f.opens >= OPEN_ENOUGH;
  // A door short of square wants room beside it, one past it a stop.
  const open = 'It is open enough to use; ' + (f.limit !== undefined ? `a filler at least ${f.limit} mm wide beside it gives its handle room, and lets it open square.` : 'a hinge that stops it there keeps it off what it meets.');
  return {
    id: 'manufacturing:' + f.id, pack: 'manufacturing', severity: f.severity === 'critical' ? 'blocking' : enough ? 'advice' : 'warning',
    title: f.message, why: enough ? open : f.rule + (f.fix && (f.partition || !fixes.some(x => x.action.kind !== 'select-piece')) ? '. ' + f.fix + '.' : ''),
    ...where, board,
    ...(f.measured !== undefined ? { measured: { value: f.measured, unit: 'mm' as const } } : {}),
    ...(f.limit !== undefined ? { limit: { value: f.limit, unit: 'mm' as const } } : {}),
    fixes,
  };
}

export const manufacturingPack: RulePack = {
  key: 'manufacturing',
  label: 'Manufacturing check',
  evaluate: (model, studioCtx: StudioContext) => validateForManufacture(studioCtx, model.input).findings.map(f => fromFinding(studioCtx, model, f)),
};
