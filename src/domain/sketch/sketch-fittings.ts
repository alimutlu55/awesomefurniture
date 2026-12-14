import { fitting, hasTrait, type FittingKind } from '../wardrobe/fittings';
import type { OffersFitting } from '../wardrobe/fitting-offer';
import { wardrobePanelThickness, wardrobeShelfThickness } from '../wardrobe/carcass';
import { suitedKinds } from '../furniture/fitting-fit';
import type { EditorDesign, EditorDivider, EditorItem } from '../wardrobe/editor-design';
import { keptReach, mm, sketchGeometry, type SketchBoard, type SketchCell, type SketchItem, type SketchRect } from './sketch';
import { FILL_KIND, railKind } from './sketch-rules';

/**
 * What a sketch's spaces hold, as fittings: the quick fills (shelves and drawers spread evenly, a rail) and any other
 * fitting the piece takes, kept where it is placed. A space holds whatever a space in the editor can, so every piece reads
 * back as a sketch and every fitting can be put in one while drawing. Centimetres, whole millimetres.
 */

type Rules = ReturnType<typeof sketchGeometry>;
/** The space as a rectangle of its own: from its bottom left corner. */
const own = (size: { readonly w: number; readonly h: number }): SketchRect => ({ x0: 0, x1: size.w, y0: 0, y1: size.h });

/** A space's fittings in its bay's coordinates (`local`): shelves and drawers spread evenly, a rail the space's full
 * height, or the fittings it keeps, each where it is placed. `rect` is the space in the sketch, for the rail's size.
 * Under a rounded corner both are the space's room (sketch.ts fillRoom) and `top` the space's own top: the room over
 * the highest shelf runs up to it, so no board is added where the room ends. */
export function spaceItems(design: EditorDesign, rules: Rules, cell: SketchCell, rect: SketchRect, local: SketchRect, offersFitting: OffersFitting, top = local.y1): EditorItem[] {
  const h = mm(local.y1 - local.y0), place = { x: local.x0, w: mm(local.x1 - local.x0) };
  if (cell.fill === 'fittings') return (cell.items ?? []).map(it => placed(it, local));
  if (cell.fill === 'rail') {
    const kind = railKind(design, rect, offersFitting);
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
  const shelf = wardrobeShelfThickness(design);
  const gap = Math.floor((h - n * shelf) * 10 / (n + 1)) / 10;
  return Array.from({ length: n }, (_, k) => {
    const y = mm(local.y0 + (k + 1) * gap + k * shelf), over = k === n - 1 ? top : mm(y + shelf + gap);
    return { ...rules.newItem(kind, mm(over - y)), ...place, y };
  });
}

/** A kept fitting placed in its space (`local`, its bay's coordinates): never wider than the space, nor out of it. */
function placed({ x, y, w, ...rest }: SketchItem, local: SketchRect): EditorItem {
  const span = mm(local.x1 - local.x0), width = w === undefined ? span : Math.min(w, span);
  const at = x === undefined ? 0 : Math.min(Math.max(0, x), mm(span - width));
  return { ...rest, x: mm(local.x0 + at), w: mm(width), y: mm(local.y0 + y) };
}

/** A fitting of the editor as a sketch keeps it, from where it is laid out (`at`, its bay's coordinates) in `space`. */
export function keptItem(item: EditorItem, at: { readonly x0: number; readonly x1: number; readonly y0: number }, space: SketchRect): SketchItem {
  const { id: _id, x: _x, y: _y, w: _w, ax: _ax, ...rest } = item;
  const w = at.x1 - at.x0, narrower = w < space.x1 - space.x0 - .05;
  return { ...definedOnly(rest), h: mm(item.h), y: mm(at.y0 - space.y0), ...(narrower ? { x: mm(at.x0 - space.x0), w: mm(w) } : {}) };
}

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
export function fittingsIn(design: EditorDesign, cell: SketchCell, size: { readonly w: number; readonly h: number }, offersFitting: OffersFitting): SketchItem[] {
  if (cell.fill === 'fittings') return [...cell.items ?? []];
  const space = own(size);
  return spaceItems(design, sketchGeometry(design), cell, space, space, offersFitting).map(it => keptItem(it, { x0: it.x ?? 0, x1: (it.x ?? 0) + (it.w ?? size.w), y0: it.y ?? 0 }, space));
}

/** The fittings a space can take besides the quick fills (shelves, drawers, a hanging rail), in the editor's own Add item
 * order and wording, each with its icon: what Inside's More opens. Only those the business offers (B23). */
export function fittingChoices(design: EditorDesign, offersFitting: OffersFitting): { readonly kind: FittingKind; readonly name: string; readonly icon: string }[] {
  const quick = new Set<string>(Object.values(FILL_KIND));
  return suitedKinds(design).filter(kind => !quick.has(kind) && !hasTrait(kind, 'fixedRail') && offersFitting(kind))
    .map(kind => ({ kind, name: fitting(kind)?.menu?.label ?? fitting(kind)?.name ?? kind, icon: fitting(kind)?.icon ?? '' }));
}

/** The quick fills a space's Inside offers (B23): shelves when the business offers a shelf, drawers a drawer, and Hanging
 * when the rail the space would take is offered (`railKind`). Empty is always offered. */
export type QuickFills = Readonly<Record<'shelves' | 'drawers' | 'rail', boolean>>;
export function quickFills(design: EditorDesign, rect: SketchRect, offersFitting: OffersFitting): QuickFills {
  const rail = railKind(design, rect, offersFitting);
  return { shelves: offersFitting(FILL_KIND.shelves), drawers: offersFitting(FILL_KIND.drawers), rail: rail !== undefined };
}

/** A fitting put into a space, on top of what it holds; or why it does not fit. It fills the height left when it can be
 * that tall (a drawer in a 30 cm space is a 30 cm drawer, not a 22 cm one under a gap); otherwise it takes its usual
 * height inside the piece's lowest and highest for it, leaving room for more. */
export function addFitting(design: EditorDesign, cell: SketchCell, size: { readonly w: number; readonly h: number }, kind: FittingKind, offersFitting: OffersFitting): { cell: SketchCell } | { message: string } {
  const rules = sketchGeometry(design), def = fitting(kind);
  if (!def) return { message: 'That fitting is not in the catalogue.' };
  const short = rules.fitShortfall(kind, size.w, size.h);
  if (short?.what === 'limits') return { message: `${def.name} needs ${short.need} cm of height, more than this piece's highest, ${short.have} cm.` };
  if (!rules.itemFeasible(kind, size.w)) return { message: `${def.name} needs ${def.fits.minWidth} cm of width and ${def.fits.minDepth} cm of depth.` };
  const items = fittingsIn(design, cell, size, offersFitting), top = Math.max(keptReach({ ...cell, items }, wardrobePanelThickness(design), wardrobeShelfThickness(design)).top, 0);
  const free = mm(size.h - top), least = rules.effectiveMin(kind);
  if (free < least - 1e-6) {
    const left = free > .05 ? `only ${free} cm is free here` : 'nothing is free here';
    return { message: `${def.name} needs ${least} cm of height and ${left}: choose Empty or take a fitting out first.` };
  }
  const h = free <= rules.effectiveMax(kind) + 1e-6 ? free : rules.usualHeight(kind);
  const added: SketchItem = { ...definedOnly(rules.newItem(kind, mm(h)) as EditorItem), y: top };
  return { cell: { ...cell, fill: 'fittings', count: undefined, items: [...items, added], ...(cell.fill === 'fittings' ? {} : { boards: undefined }) } };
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
