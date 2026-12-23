import { sketchGeometry } from './sketch-layout';
import { fitting, type FittingKind } from '../../../design/domain/wardrobe/fittings';
import type { OffersFitting } from '../wardrobe/fitting-offer';
import { wardrobeShelfThickness } from '../wardrobe/carcass';
import { railFacing } from '../wardrobe/interior-values';
import { frontStacks, sizeFronts } from '../wardrobe/drawer-stacks';
import { suitedKinds } from '../fitting-fit';
import type { EditorDesign, EditorDivider, EditorItem } from '../../../design/domain/wardrobe/editor-design';
import { mm, type SketchBoard, type SketchCell, type SketchItem, type SketchRect } from '../../../design/domain/sketch/sketch';
import { FILL_KIND, railKind } from './sketch-rules';

import type { StudioContext } from '../../../catalogue/domain/studio-context';
/**
 * What a sketch's spaces hold, as fittings: the quick fills (shelves and drawers spread evenly, a rail) and any other
 * fitting the piece takes, kept where it is placed. A space holds whatever a space in the editor can, so every piece reads
 * back as a sketch and every fitting can be put in one while drawing. Centimetres, whole millimetres.
 */

type Rules = ReturnType<typeof sketchGeometry>;
type Laid = ReturnType<Rules['computeLayout']>[number];
/** The space as a rectangle of its own: from its bottom left corner. */
const own = (size: { readonly w: number; readonly h: number }): SketchRect => ({ x0: 0, x1: size.w, y0: 0, y1: size.h });

/** A space's fittings in its bay's coordinates (`local`): shelves and drawers spread evenly, a rail the space's full
 * height, or the fittings it keeps, each where it is placed. `rect` is the space in the sketch, for the rail's size.
 * Under a rounded corner both are the space's room (sketch-layout.ts fillRoom) and `top` the space's own top: the room over
 * the highest shelf runs up to it, so no board is added where the room ends. */
export function spaceItems(studioCtx: StudioContext, design: EditorDesign, rules: Rules, cell: SketchCell, rect: SketchRect, local: SketchRect, offersFitting: OffersFitting, top = local.y1): EditorItem[] {
  const h = mm(local.y1 - local.y0), place = { x: local.x0, w: mm(local.x1 - local.x0) };
  if (cell.fill === 'fittings') return (cell.items ?? []).map(it => placed(studioCtx, design, rules, it, local));
  if (cell.fill === 'rail') {
    const kind = railKind(studioCtx, design, rect, offersFitting);
    return kind ? [{ ...rules.newItem(kind, h), ...place, y: local.y0 }] : [];
  }
  if (cell.fill !== 'shelves' && cell.fill !== 'drawers') return [];
  const kind = FILL_KIND[cell.fill], n = Math.max(1, cell.count ?? 1);
  if (cell.fill === 'drawers') {
    // Equal drawers in whole millimetres; the top one takes what rounding leaves.
    const each = Math.floor(h * 10 / n) / 10;
    return Array.from({ length: n }, (_, k) => ({ ...rules.newItem(kind, k === n - 1 ? mm(h - each * (n - 1)) : each), ...place, y: mm(local.y0 + k * each) }));
  }
  // Shelves: n boards with n + 1 equal gaps; each shelf's slot runs from its board to the next board or the top.
  const shelf = wardrobeShelfThickness(studioCtx, design);
  const gap = Math.floor((h - n * shelf) * 10 / (n + 1)) / 10;
  return Array.from({ length: n }, (_, k) => {
    const y = mm(local.y0 + (k + 1) * gap + k * shelf), over = k === n - 1 ? top : mm(y + shelf + gap);
    return { ...rules.newItem(kind, mm(over - y)), ...(cell.purpose ? { purpose: cell.purpose } : {}), ...place, y };
  });
}

/** The bay each `drawers` space is in, with the drawers spread in it (spaceItems), the lowest first. */
export interface DrawerFill { readonly bay: number; readonly items: readonly EditorItem[] }
/**
 * The piece's fittings with the fronts of each `drawers` space equal, once its doors are on and it is known which fronts
 * show: drawers that share their room alike do not show alike where the lowest and the highest also cover the boards
 * under and over them (wardrobe/drawer-stacks.ts). Drawers set inside the carcass stay as they share the room, and so do
 * drawers whose lowest or highest height would not let their fronts be equal.
 */
export function evenFills(studioCtx: StudioContext, design: EditorDesign, fills: readonly DrawerFill[]): EditorDesign['secs'] {
  const stacks = fills.some(f => f.items.length > 1) ? frontStacks(studioCtx, design) : [];
  return fills.reduce((secs, { bay, items }) => {
    const at = items.map(it => design.secs[bay]!.indexOf(it)), stack = stacks.find(s => s.bay === bay && at.every(j => s.items.includes(j)));
    if (!stack || items.length < 2) return secs;
    const set = sizeFronts({ ...design, secs }, [{ bay, items: at, fronts: at.map(j => stack.fronts[stack.items.indexOf(j)]!) }], 'equal');
    return 'refused' in set ? secs : set.secs;
  }, design.secs);
}

/** A kept fitting placed in its space (`local`, its bay's coordinates): never wider than the space, nor out of it. What
 * a layout leaves unsaid is as one added there would have it: what it is for, and a rail facing the front where the piece
 * is too shallow for one from side to side. */
function placed(studioCtx: StudioContext, design: EditorDesign, rules: Rules, { x, y, w, ...rest }: SketchItem, local: SketchRect): EditorItem {
  const span = mm(local.x1 - local.x0), width = w === undefined ? span : Math.min(w, span);
  const at = x === undefined ? 0 : Math.min(Math.max(0, x), mm(span - width));
  const purpose = rest.purpose ?? rules.newItem(rest.k, rest.h).purpose, front = rest.front ?? (railFacing(studioCtx, design, rest.k, width) || undefined);
  return { ...rest, ...(purpose ? { purpose } : {}), ...(front === undefined ? {} : { front }), x: mm(local.x0 + at), w: mm(width), y: mm(local.y0 + y) };
}

/** A fitting of the editor as a sketch keeps it, from where it is laid out (`at`, its bay's coordinates) in `space`. */
export function keptItem(item: EditorItem, at: { readonly x0: number; readonly x1: number; readonly y0: number }, space: SketchRect): SketchItem {
  const { id: _id, x: _x, y: _y, w: _w, ax: _ax, ...rest } = item;
  const w = at.x1 - at.x0, narrower = w < space.x1 - space.x0 - .05;
  return { ...definedOnly(rest), h: mm(item.h), y: mm(at.y0 - space.y0), ...(narrower ? { x: mm(at.x0 - space.x0), w: mm(w) } : {}) };
}

/** Whether a fitting laid out in its bay stands in a space (`rect`, the bay's coordinates). */
export const standsIn = (rect: SketchRect) => (p: Laid): boolean => (p.x0 + p.x1) / 2 > rect.x0 && (p.x0 + p.x1) / 2 < rect.x1 && (p.relY0 + p.relY1) / 2 > rect.y0 && (p.relY0 + p.relY1) / 2 < rect.y1;

/** A divider standing in a space without splitting it whole, kept as the editor has it: every position measured from the
 * space's bottom left (`space`, its bay's coordinates). `placedBoard` puts it back. */
export const keptBoard = ({ id: _id, i: _i, ...d }: EditorDivider, space: SketchRect): SketchBoard => shift(d, -space.x0, -space.y0);
export const placedBoard = (b: SketchBoard, i: number, local: SketchRect): EditorDivider => ({ i, ...shift(b, local.x0, local.y0) });

const X_KEYS = ['x', 'x0', 'x1'] as const, Y_KEYS = ['y', 'y0', 'y1', 'want'] as const;
function shift(d: SketchBoard, dx: number, dy: number): SketchBoard {
  const out: Record<string, unknown> = definedOnly({ ...d });
  for (const k of X_KEYS) if (d[k] !== undefined) out[k] = mm(d[k] + dx);
  for (const k of Y_KEYS) if (d[k] !== undefined) out[k] = mm(d[k] + dy);
  if (d.area) out.area = { x0: mm(d.area.x0 + dx), x1: mm(d.area.x1 + dx), y0: mm(d.area.y0 + dy), y1: mm(d.area.y1 + dy) };
  return out as SketchBoard;
}

/** Bottom first, then left to right. */
export const byPlace = (a: SketchItem, b: SketchItem) => a.y - b.y || (a.x ?? 0) - (b.x ?? 0);

/** Whether two spaces hold the same fittings in the same places, settings and all. */
export const sameItems = (a: readonly SketchItem[], b: readonly SketchItem[]) => {
  const key = (items: readonly SketchItem[]) => JSON.stringify([...items].sort(byPlace).map(it => Object.entries(it).sort(([p], [q]) => p.localeCompare(q))));
  return key(a) === key(b);
};

/** Every fitting a space holds, as kept fittings, whatever its fill. */
export function fittingsIn(studioCtx: StudioContext, design: EditorDesign, cell: SketchCell, size: { readonly w: number; readonly h: number }, offersFitting: OffersFitting): SketchItem[] {
  if (cell.fill === 'fittings') return [...cell.items ?? []];
  const space = own(size);
  return spaceItems(studioCtx, design, sketchGeometry(studioCtx, design), cell, space, space, offersFitting).map(it => keptItem(it, { x0: it.x ?? 0, x1: (it.x ?? 0) + (it.w ?? size.w), y0: it.y ?? 0 }, space));
}

/** The fittings dragged into a sketch one at a time, in the editor's own Add item order and wording: all the piece takes
 * that the business offers (B23). A shelf is not one of them: it is a board (`shelf`: whether the business offers it). */
export function kitFittings(studioCtx: StudioContext, design: EditorDesign, offersFitting: OffersFitting): { readonly shelf: boolean; readonly kinds: readonly { readonly kind: FittingKind; readonly name: string }[] } {
  const kinds = suitedKinds(studioCtx, design).filter(kind => kind !== FILL_KIND.shelves && offersFitting(kind));
  return { shelf: offersFitting(FILL_KIND.shelves), kinds: kinds.map(kind => ({ kind, name: fitting(kind)?.menu?.label ?? fitting(kind)?.name ?? kind })) };
}

/** The quick fills a space's Inside offers (B23): shelves when the business offers a shelf, drawers a drawer, and Hanging
 * when the rail the space would take is offered (`railKind`). Empty is always offered. */
export type QuickFills = Readonly<Record<'shelves' | 'drawers' | 'rail', boolean>>;
export function quickFills(studioCtx: StudioContext, design: EditorDesign, rect: SketchRect, offersFitting: OffersFitting): QuickFills {
  const rail = railKind(studioCtx, design, rect, offersFitting);
  return { shelves: offersFitting(FILL_KIND.shelves), drawers: offersFitting(FILL_KIND.drawers), rail: rail !== undefined };
}

/** A space with one of the fittings (`i3`) or boards (`b0`) it keeps taken out; empty once nothing is left. */
export function takeOut(cell: SketchCell, ref: string): Partial<SketchCell> {
  const k = Number(ref.slice(1)), items = (cell.items ?? []).filter((_, n) => ref[0] !== 'i' || n !== k);
  const boards = (cell.boards ?? []).filter((_, n) => ref[0] !== 'b' || n !== k);
  return items.length || boards.length ? { fill: 'fittings', items, boards: boards.length ? boards : undefined } : { fill: 'empty', items: undefined, boards: undefined };
}

/** What a kept board is called, and its length. */
export const boardName = (b: SketchBoard) => b.orientation === 'horizontal'
  ? { name: 'Board across', length: mm((b.x1 ?? 0) - (b.x0 ?? 0)) } : { name: 'Upright', length: mm((b.want ?? b.y1 ?? 0) - (b.y0 ?? 0)) };

/** What a kept fitting is called. */
export const itemName = (it: Pick<SketchItem, 'k'>) => fitting(it.k)?.itemName ?? fitting(it.k)?.name ?? it.k;

const definedOnly = <T extends object>(o: T): T => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined)) as T;
