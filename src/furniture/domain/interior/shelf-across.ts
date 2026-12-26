import type { EditorDesign, EditorDivider } from '../../../design/domain/wardrobe/editor-design';
import type { StudioContext } from '../../../catalogue/domain/studio-context';
import { hasTrait } from '../../../design/domain/wardrobe/fittings';
import { horizontalDividerOrdinate, wardrobeShelfThickness } from '../../../catalogue/domain/make/board-values';
import { createWardrobeGeometry } from '../geometry/wardrobe-geometry.js';
import { interiorOf } from './interior';

/**
 * A fixed shelf put across a bay at a height where its fittings already meet: what starts or ends at the line gives up the
 * board's thickness and stays where it is otherwise, and an upright that goes through is cut there, one part under it and
 * one over it. Where a fitting brings a board of its own at that height, the shelf takes that board's place: what is seen
 * stays as it is, and doors can part at it. Heights in centimetres above the inside floor.
 */
const SAME = .2, CLEAR = 15;
const fine = (v: number) => Math.round(v * 1000) / 1000;

export interface ShelfLine {
  readonly bay: number;
  /** Its underside. */
  readonly under: number;
  /** Where it runs, from the bay's left inside face; the whole bay when left out. */
  readonly x0?: number; readonly x1?: number;
  /** A board of its own thickness or decor, where it is not the piece's shelves'. */
  readonly thicknessMm?: number | undefined; readonly decorId?: string | undefined;
}
const spanOf = (studioCtx: StudioContext, design: EditorDesign, { bay, x0 = 0, x1 }: ShelfLine) => ({ x0, x1: x1 ?? (createWardrobeGeometry(studioCtx, () => design).widths()[bay] as number) });

/** The loose boards a shelf on `line` meets: one already there, those that are part of it (across one side of an upright),
 * the uprights it cuts, one too near it to build. */
export function boardsOnLine(studioCtx: StudioContext, design: EditorDesign, line: ShelfLine) {
  const { x0, x1 } = spanOf(studioCtx, design, line), { under } = line, over = under + wardrobeShelfThickness(studioCtx, design, line), at = horizontalDividerOrdinate(under);
  const boards = design.dividers.filter(d => d.i === line.bay), off = (d: EditorDivider) => Math.abs((d.y ?? 0) - at);
  const level = boards.filter(d => d.orientation === 'horizontal' && (d.x0 ?? 0) < x1 - SAME && (d.x1 ?? x1) > x0 + SAME);
  const there = level.some(d => off(d) < SAME && (d.x0 ?? 0) < x0 + SAME && (d.x1 ?? x1) > x1 - SAME);
  return { there, near: level.some(d => off(d) >= SAME && off(d) < CLEAR), part: there ? [] : level.filter(d => off(d) < SAME),
    uprights: boards.filter(d => d.orientation === 'vertical' && (d.x ?? 0) > x0 && (d.x ?? 0) < x1 && (d.y0 ?? 0) < over && (d.want ?? d.y1 ?? 0) > under + SAME) };
}

/** A fitting as low as it goes, by its place in the bay, that lacks so much (cm) to give the shelf; none: the bay has no room. */
export interface NoShelf { readonly lacks: { readonly item: number; readonly y0: number; readonly y1: number; readonly cm: number } | null }
/** `design` with the shelf in, or what stops it. The design is not changed. */
export function withShelfAcross(studioCtx: StudioContext, design: EditorDesign, line: ShelfLine): EditorDesign | NoShelf {
  const { bay, under } = line, board = wardrobeShelfThickness(studioCtx, design, line), over = fine(under + board), { x0, x1 } = spanOf(studioCtx, design, line);
  const next: EditorDesign = { ...design, secs: design.secs.map((s, i) => i === bay ? s.map(item => ({ ...item })) : s) }, rules = createWardrobeGeometry(studioCtx, () => next), items = next.secs[bay]!;
  const floor: number = rules.interiorFloor(), own = interiorOf(studioCtx, design)[bay]?.boards.filter(b => Math.abs(b.y0 - floor - under) < SAME) ?? [];
  for (const [j, q] of rules.computeLayout(bay).map(q => ({ ...q })).entries()) {
    if (q.x0 >= x1 - .01 || q.x1 <= x0 + .01) { Object.assign(items[j]!, { x: q.x0, y: q.relY0 }); continue; }
    const item = items[j]!, h = q.relY0 >= over - .01 ? q.h : q.relY0 >= under - SAME ? q.relY1 - over : Math.min(q.h, under - q.relY0);
    // The board an opening brings is the one the shelf replaces: its clear room stays as high as it was.
    const replaced = hasTrait(item.k, 'opening') && own.some(b => 'item' in b.owner && b.owner.item === j);
    if (h < q.h - SAME && !replaced && h < rules.effectiveMin(item.k) - .01) {
      return { lacks: { item: j, y0: q.relY0, y1: q.relY1, cm: q.h - h } };
    }
    item.h = fine(h);
    // What stands on the line and higher is kept at its height, whatever gives way under it.
    if (q.relY0 >= under - SAME) Object.assign(item, { x: q.x0, y: Math.max(q.relY0, over) });
  }
  const { uprights, part } = boardsOnLine(studioCtx, design, line);
  next.dividers = [...design.dividers.filter(d => !uprights.includes(d) && !part.includes(d)),
    { i: bay, orientation: 'horizontal', x0, x1, y: fine(horizontalDividerOrdinate(under)), area: { x0, x1, y0: 0, y1: rules.ih(bay) },
      ...(line.thicknessMm === undefined ? {} : { thicknessMm: line.thicknessMm }), ...(line.decorId === undefined ? {} : { decorId: line.decorId }) },
    ...uprights.flatMap(({ want, ...d }) => {
      const { id: _id, ...upper } = d;
      return [...((d.y0 ?? 0) < under - SAME ? [{ ...d, y1: under }] : []), { ...upper, y0: over, ...(want === undefined ? {} : { want }) }];
    })];
  return rules.sectionLayoutValid(bay) && next.dividers.every((d, k) => d.i !== bay || rules.dividerValid(d, k)) ? next : { lacks: null };
}
