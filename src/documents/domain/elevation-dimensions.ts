import type { PlacedPiece } from '../../furniture/domain/placed-piece';
import { installationKind } from '../../design/domain/kitchen/kitchen-units';
import { worktopThickness } from '../../catalogue/domain/materials/configured-materials';
import { type Item, mm, stops, note } from '../../basics/domain/drawings/drawing';
import { pieceHeights } from './piece-front';
import { isKitchen } from '../../design/domain/furniture/furniture-traits';
import { kitchenUnit } from '../../design/domain/kitchen/kitchen-units';
import { plinthOf } from '../../furniture/domain/wardrobe/carcass';
import { wallStripsOf } from '../../furniture/domain/wardrobe/wall-strips';

import type { StudioContext } from '../../catalogue/domain/studio-context';
/** One real vertical stack, rather than a union of unrelated cabinet tops and internal board faces.
 * Prefer a worktop with upper units; every other cabinet retains its exact heights on its shop sheet. */
function referenceStack(pieces: readonly PlacedPiece[]): PlacedPiece[] {
  const cabinets = pieces.filter(p => (!p.fixture || p.fixture === 'shelf') && !installationKind(p.design));
  const stack = (p: PlacedPiece) => {
    const x = (p.lo + p.hi) / 2;
    return cabinets.filter(q => q.wall === p.wall && q.lo <= x && q.hi > x);
  };
  const worktop = (p: PlacedPiece) => isKitchen(p.design) && kitchenUnit(p.design.unit).worktop;
  const ranked = cabinets.map(p => ({ p, stack: stack(p) })).sort((a, b) =>
    Number(b.stack.some(worktop)) - Number(a.stack.some(worktop)) || b.stack.length - a.stack.length || a.p.lo - b.p.lo);
  return ranked[0]?.stack ?? [];
}

/** Room overview: one unit stack, key installation levels, then the uninterrupted room total.
 * Internal boards, drawer zones and small differences between separate units belong to shop sheets. */
export function elevationDimensions(studioCtx: StudioContext, pieces: readonly PlacedPiece[], worktops: readonly number[], height: number, clear = 0): Item[] {
  const stack = referenceStack(pieces), floor = stack.filter(p => !p.raised);
  const tops = floor.flatMap(p => {
    const top = Math.max(...pieceHeights(studioCtx, p));
    return worktops.filter(y => Math.abs(y - top - worktopThickness(studioCtx, p.design)) < .05);
  });
  const plinths = floor.flatMap(p => plinthOf(p.design) > 0 ? [p.y + plinthOf(p.design)] : []);
  const undersides = stack.filter(p => p.raised).map(p => p.y);
  // A strip over a piece stands on it like one more part of the stack.
  const strips = stack.flatMap(p => { const { top } = wallStripsOf(p.design); return top === undefined ? [] : [p.y + p.design.h + top]; });
  const units = [0, height, ...stack.flatMap(p => pieceHeights(studioCtx, p)), ...strips, ...tops];
  const levels = [0, height, ...plinths, ...tops, ...undersides];
  const out: Item[] = [stops(units.map(mm)), stops(levels.map(mm)), [0, mm(height)]].map((values, row) => ({
    kind: 'dims', origin: { x: 0, y: 0 }, dir: { x: 0, y: 1 }, side: 1, clear: mm(clear), row, stops: values,
  }));
  if (stack.length) out.push({ ...note({ x: 0, y: mm(height) + 450 }, 'Reference stack: ' + stack.map(p => p.mark).join(' + ') + ' · FFL 0', 'start'), small: true });
  return out;
}
