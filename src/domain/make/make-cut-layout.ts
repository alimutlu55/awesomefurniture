import { cutWithBand, bandedEdges, type MakePart } from './make-parts';
import { retapedLength, tapeLength } from './contour-parts';
import { findDecor } from '../materials/decor-catalog';
import { hasGrain, stockSheetOf, type StockSheetSize, type StockSheetDesign } from './stock-sheet';

import type { StudioContext } from '../catalog/studio-context';
/**
 * The cut layout: every part placed on stock boards, as a panel saw cuts them. Boards of one decor and thickness share
 * stock sheets of the piece's size (`stockSheetOf`: 2800 × 2070 mm, trimmed 10 mm all round, with a 4 mm saw kerf
 * between parts on the platform). Parts are laid in strips
 * across the sheet (guillotine cuts: rip the strip, then cross-cut its parts), longest grain along the sheet's length;
 * a part may turn only when its decor has no grain. Millimetres throughout.
 */

export interface Placed { readonly n: number; readonly x: number; readonly y: number; readonly l: number; readonly w: number; readonly turned: boolean }
/** One laid sheet: its decor and thickness, the parts on it, the share of it they use, and the sheet it is. */
export interface StockSheet {
  readonly decorId: string; readonly thickness: number; readonly parts: readonly Placed[]; readonly used: number; readonly stock: StockSheetSize;
}
export interface CutLayout {
  readonly sheets: readonly StockSheet[];
  /** Parts larger than a stock sheet: to be ordered cut to size or joined. */
  readonly oversize: readonly number[];
  /** Edge banding to buy, metres per decor, with 2 cm over at each end of every edge. */
  readonly band: readonly Tape[];
}
/** The tape of one decor. `boardMm`: how thick the boards it covers are, told only for another thickness of a board
 * (`stockOf`), whose tape is as wide and would read as the same line twice. */
export interface Tape { readonly decorId: string; readonly metres: number; readonly boardMm?: number }
const rounded = (band: Iterable<Tape>): Tape[] => [...band].map(b => ({ ...b, metres: Math.round(b.metres * 10) / 10 }));

interface Piece { n: number; l: number; w: number; grain: boolean }
interface Strip { y: number; h: number; x: number }
interface Open { decorId: string; thickness: number; strips: Strip[]; parts: Placed[]; y: number }

export function cutLayout(studioCtx: StudioContext, parts: readonly MakePart[], stock: StockSheetSize, bandMm: number | 'catalog' = 0): CutLayout {
  const L = stock.length - 2 * stock.trim, W = stock.width - 2 * stock.trim, k = stock.kerf, sheets: Open[] = [], oversize: number[] = [];
  const groups = new Map<string, { decorId: string; thickness: number; pieces: Piece[] }>();
  for (const p of parts) {
    const thickness = Number((p.cut.thickness * 10).toPrecision(12)), key = p.decorId + '|' + thickness, g = groups.get(key) ?? { decorId: p.decorId, thickness, pieces: [] };
    const grain = hasGrain(studioCtx, p.decorId), cut = cutWithBand(studioCtx, p, bandMm);
    for (let i = 0; i < p.boards.length; i++) g.pieces.push({ n: p.n, l: cut.length * 10, w: cut.width * 10, grain });
    groups.set(key, g);
  }
  for (const g of groups.values()) {
    // Widest first, then longest: a strip is as deep as the first part in it, and the rest fill along it.
    const pieces = g.pieces.map(p => !p.grain && p.w > p.l ? { ...p, l: p.w, w: p.l, turned: true } : { ...p, turned: false })
      .sort((a, b) => b.w - a.w || b.l - a.l);
    const mine: Open[] = [];
    for (const p of pieces) {
      const fit = p.l <= L && p.w <= W ? p : !p.grain && p.w <= L && p.l <= W ? { ...p, l: p.w, w: p.l, turned: !p.turned } : null;
      if (!fit) { oversize.push(p.n); continue; }
      const place = (sheet: Open, strip: Strip) => { sheet.parts.push({ n: fit.n, x: strip.x, y: strip.y, l: fit.l, w: fit.w, turned: fit.turned }); strip.x += fit.l + k; };
      let done = false;
      for (const sheet of mine) {
        const strip = sheet.strips.find(s => fit.w <= s.h && s.x + fit.l <= L);
        if (strip) { place(sheet, strip); done = true; break; }
        if (sheet.y + fit.w <= W) { const s = { y: sheet.y, h: fit.w, x: 0 }; sheet.strips.push(s); sheet.y += fit.w + k; place(sheet, s); done = true; break; }
      }
      if (!done) {
        const sheet: Open = { decorId: g.decorId, thickness: g.thickness, strips: [], parts: [], y: 0 }, s = { y: 0, h: fit.w, x: 0 };
        sheet.strips.push(s); sheet.y = fit.w + k; place(sheet, s); mine.push(sheet);
      }
    }
    sheets.push(...mine);
  }
  const band = new Map<string, Tape>();
  for (const p of parts) {
    // A part with rounded corners takes its tape along its outline (contour-parts.ts), with the same 2 cm over a side.
    const e = bandedEdges(p.edges), shaped = p.boards?.[0]?.contour ? p.boards[0] : undefined;
    // A slanted edge is two faces, each with its own tape: the edge's, and one along the cut under it.
    const more = retapedLength(p.boards[0]);
    const metres = p.boards.length * (more + (shaped ? tapeLength(shaped) + 4 * (e.long + e.short) : e.long * (p.cut.length + 4) + e.short * (p.cut.width + 4))) / 100;
    if (metres <= 0) continue;
    const decor = findDecor(studioCtx, p.decorId);
    band.set(p.decorId, { decorId: p.decorId, metres: (band.get(p.decorId)?.metres ?? 0) + metres, ...(decor?.stockOf ? { boardMm: decor.thicknessMm } : {}) });
  }
  return {
    sheets: sheets.map(s => ({ decorId: s.decorId, thickness: s.thickness, parts: s.parts.map(p => ({ ...p, x: p.x + stock.trim, y: p.y + stock.trim })),
      used: s.parts.reduce((a, p) => a + p.l * p.w, 0) / (stock.length * stock.width), stock })),
    oversize, band: rounded(band.values()),
  };
}

/** One piece's parts laid on its own sheet (`stockSheetOf`), as Make's Cutting tab and saved files show them. */
export const pieceCutLayout = (
  studioCtx: StudioContext,
  piece: { readonly parts: readonly MakePart[]; readonly piece: { readonly design: StockSheetDesign } }, bandMm: number | 'catalog' = 0,
) => cutLayout(studioCtx, piece.parts, stockSheetOf(piece.piece.design), bandMm);

/** Layouts of several sheet sizes as one: their sheets and oversize parts in order, the banding summed per decor (in the
 * order each decor first appears). One layout comes back as it is. */
export function joinLayouts(layouts: readonly CutLayout[]): CutLayout {
  if (layouts.length === 1) return layouts[0]!;
  const band = new Map<string, Tape>();
  for (const l of layouts) for (const b of l.band) band.set(b.decorId, { ...b, metres: (band.get(b.decorId)?.metres ?? 0) + b.metres });
  return {
    sheets: layouts.flatMap(l => l.sheets), oversize: layouts.flatMap(l => l.oversize),
    band: rounded(band.values()),
  };
}
