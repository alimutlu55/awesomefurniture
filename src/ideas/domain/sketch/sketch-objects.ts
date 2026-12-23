import { sketchGeometry } from '../../../furniture/domain/sketch/sketch-layout';
import { hasTrait } from '../../../design/domain/wardrobe/fittings';
import type { OffersFitting } from '../../../furniture/domain/wardrobe/fitting-offer';
import type { EditorDesign } from '../../../design/domain/wardrobe/editor-design';
import { horizontalDividerUnderside, wardrobePanelThickness } from '../../../furniture/domain/wardrobe/carcass';
import { overlaysDrawers } from '../../../furniture/domain/wardrobe/drawer-fronts';
import { mm, type SketchBoard, type SketchItem, type SketchPath, type SketchRect } from '../../../design/domain/sketch/sketch';
import { boardOf, markSpace, panelId, type SketchDrawing, type SketchPanel } from './sketch-panels';
import type { Recognition, RecognizedCell } from './sketch-recognize';
import { FILL_KIND } from '../../../furniture/domain/sketch/sketch-rules';
import { byPlace, fittingsIn, keptItem, standsIn } from '../../../furniture/domain/sketch/sketch-fittings';

import type { StudioContext } from '../../../catalogue/domain/studio-context';
/**
 * What is drawn in a sketch, one thing at a time: every drawer, rail and rack a space holds, each with its own place, and
 * the shelf boards a space spreads or keeps. A space that spreads its drawers evenly still shows drawers, and each can be
 * picked up by itself; the space then keeps the others where they are. Centimetres in the drawing's own view.
 */
export interface SketchPiece {
  readonly drawing: SketchDrawing;
  readonly seen: Recognition;
  /** The piece the drawing makes, as built: its fittings' sizes come from it. */
  readonly design: EditorDesign;
  readonly offers: OffersFitting;
}
/** A fitting (`i2`) or a board the space keeps (`b0`), in the space at `cell`. */
export interface ObjectRef { readonly cell: SketchPath; readonly ref: string }
export interface SketchObject extends ObjectRef {
  readonly rect: SketchRect;
  /** A fitting; absent for a board. */
  readonly item?: SketchItem | undefined;
  /** A board: a shelf (`h`) or an upright (`v`). It is moved, sized and taken out as any board drawn (`openSpace`). */
  readonly board?: 'h' | 'v' | undefined;
}

const E = .05;
export const cellOfPath = (piece: Pick<SketchPiece, 'seen'>, path: SketchPath) => piece.seen.cells.find(c => c.path === path);
export const sizeOf = (r: SketchRect) => ({ w: mm(r.x1 - r.x0), h: mm(r.y1 - r.y0) });
/** A fitting that is a shelf right across its space: a board, with the room over it. */
export const isShelf = (it: Pick<SketchItem, 'k' | 'w'>) => it.k === FILL_KIND.shelves && it.w === undefined;
export const isRail = (it: Pick<SketchItem, 'k'>) => hasTrait(it.k, 'fixedRail');

/** Every fitting in a space, measured from the space's bottom left, whatever way the space is filled. */
export const itemsOf = (studioCtx: StudioContext, piece: SketchPiece, cell: RecognizedCell): readonly SketchItem[] =>
  cell.cell.fill === 'empty' ? [] : drawersAsBuilt(studioCtx, piece, cell) ?? fittingsIn(studioCtx, piece.design, cell.cell, sizeOf(cell.room), piece.offers);

/** The drawers spread in a space as the piece has them, where their fronts show over its carcass: they are set out by their
 * fronts (sketch-fittings.ts evenFills), so each is taken hold of where it stands. Nothing where the piece in hand has no
 * such drawers there (it was built before the drawing changed). */
function drawersAsBuilt(studioCtx: StudioContext, { design, seen: { box } }: SketchPiece, { cell, room }: RecognizedCell): readonly SketchItem[] | undefined {
  if (cell.fill !== 'drawers' || !box || !overlaysDrawers(design)) return undefined;
  const rules = sketchGeometry(studioCtx, design), panel = wardrobePanelThickness(studioCtx, design), widths = rules.widths(), floor = box.y0 + rules.interiorFloor();
  const from = widths.map((_, i) => widths.slice(0, i).reduce((x, w) => x + w + panel, box.x0 + panel)), bay = from.filter(x => room.x0 > x - E).length - 1, left = from[bay];
  if (left === undefined) return undefined;
  const space: SketchRect = { x0: room.x0 - left, x1: room.x1 - left, y0: room.y0 - floor, y1: room.y1 - floor }, within = standsIn(space);
  const items = rules.computeLayout(bay).flatMap((p, k) => within(p) ? [keptItem(design.secs[bay]![k]!, { x0: p.x0, x1: p.x1, y0: p.relY0 }, space)] : []).sort(byPlace);
  const filled = items.length === cell.count && items.every(it => it.k === FILL_KIND.drawers) && Math.abs(items.reduce((h, it) => h + it.h, 0) - (space.y1 - space.y0)) < E;
  return filled ? items : undefined;
}

/** Where a fitting of a space stands in the drawing. */
export function itemRect(cell: RecognizedCell, it: Pick<SketchItem, 'x' | 'y' | 'w' | 'h'>): SketchRect {
  const { x0, x1, y0 } = cell.room, left = x0 + (it.x ?? 0);
  return { x0: mm(left), x1: mm(it.w === undefined ? x1 : Math.min(x1, left + it.w)), y0: mm(y0 + it.y), y1: mm(y0 + it.y + it.h) };
}
function boardRect(cell: RecognizedCell, b: SketchBoard, t: number): SketchRect {
  const { x0, x1, y0, y1 } = cell.rect;
  if (b.orientation === 'horizontal') { const low = y0 + horizontalDividerUnderside(b.y ?? 0); return { x0: mm(x0 + (b.x0 ?? 0)), x1: mm(x0 + (b.x1 ?? x1 - x0)), y0: mm(low), y1: mm(low + t) }; }
  return { x0: mm(x0 + (b.x ?? 0) - t / 2), x1: mm(x0 + (b.x ?? 0) + t / 2), y0: mm(y0 + (b.y0 ?? 0)), y1: mm(y0 + (b.want ?? b.y1 ?? y1 - y0)) };
}

export function objectsIn(studioCtx: StudioContext, piece: SketchPiece, cell: RecognizedCell): SketchObject[] {
  const t = boardOf(piece.drawing);
  const items = itemsOf(studioCtx, piece, cell).map((item, k): SketchObject => {
    const rect = itemRect(cell, item);
    return isShelf(item) ? { cell: cell.path, ref: 'i' + k, board: 'h', rect: { ...rect, y1: mm(rect.y0 + t) } } : { cell: cell.path, ref: 'i' + k, item, rect };
  });
  return [...items, ...(cell.cell.boards ?? []).map((b, k): SketchObject => ({ cell: cell.path, ref: 'b' + k, board: b.orientation === 'horizontal' ? 'h' : 'v', rect: boardRect(cell, b, t) }))];
}
export const objectsOf = (studioCtx: StudioContext, piece: SketchPiece): SketchObject[] => piece.seen.cells.flatMap(c => objectsIn(studioCtx, piece, c));
export const findObject = (studioCtx: StudioContext, piece: SketchPiece, ref: ObjectRef | undefined) => {
  const cell = ref && cellOfPath(piece, ref.cell);
  return cell && objectsIn(studioCtx, piece, cell).find(o => o.ref === ref.ref);
};

/** The part of a fitting a person sees and takes hold of: a rail's rod and the hanger on it (the room under it is where
 * clothes hang, free to draw in), anything else whole. */
export function holdOf(o: SketchObject): SketchRect {
  if (!o.item || !isRail(o.item)) return o.rect;
  const rod = railLine(o.rect), mid = (o.rect.x0 + o.rect.x1) / 2, half = Math.min((o.rect.x1 - o.rect.x0) * .3, 18);
  return { x0: mid - half, x1: mid + half, y0: Math.max(o.rect.y0, rod - 11), y1: Math.min(o.rect.y1, rod + 2) };
}
/** The height a rail's rod is drawn at: just under the top of its place. */
export const railLine = (r: SketchRect) => r.y1 - Math.min(5, (r.y1 - r.y0) * .06);

/** The thing at a point, the one on top last drawn. `reach` widens a thin board, as for a drawn one. */
export function objectAt(studioCtx: StudioContext, piece: SketchPiece, x: number, y: number, reach: number): SketchObject | undefined {
  const near = (r: SketchRect, by: number) => x >= r.x0 - by && x <= r.x1 + by && y >= r.y0 - by && y <= r.y1 + by;
  const all = objectsOf(studioCtx, piece);
  return all.find(o => o.board && near(o.rect, reach)) ?? all.find(o => o.item && near(holdOf(o), 0));
}

/** A space's fittings set, each where it is: nothing left, an empty space. */
export const setItems = (drawing: SketchDrawing, rect: SketchRect, items: readonly SketchItem[], boards?: readonly SketchBoard[]): SketchDrawing =>
  markSpace(drawing, rect, items.length || boards?.length ? { fill: 'fittings', count: undefined, items: [...items].sort(byPlace), boards: boards?.length ? boards : undefined }
    : { fill: 'empty', count: undefined, items: undefined, boards: undefined });

/** A space's shelves, spread or kept, as shelf boards `[what it keeps without them, the boards as drawn ones]`. */
export function boardsOfSpace(studioCtx: StudioContext, piece: SketchPiece, cell: RecognizedCell): { readonly rest: SketchDrawing; readonly panels: readonly { readonly ref: string; readonly panel: SketchPanel }[] } {
  const panels = objectsIn(studioCtx, piece, cell).filter(o => o.board).map(o => ({ ref: o.ref, panel: o.board === 'h'
    ? { id: panelId(), axis: 'h' as const, at: mm((o.rect.y0 + o.rect.y1) / 2), from: o.rect.x0, to: o.rect.x1 }
    : { id: panelId(), axis: 'v' as const, at: mm((o.rect.x0 + o.rect.x1) / 2), from: o.rect.y0, to: o.rect.y1 } }));
  return { rest: setItems(piece.drawing, cell.rect, itemsOf(studioCtx, piece, cell).filter(it => !isShelf(it))), panels };
}
