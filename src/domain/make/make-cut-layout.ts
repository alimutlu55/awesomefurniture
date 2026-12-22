import type { Board } from '../drawings/cabinet-boards';
import { cutWithBand, bandedEdges, type MakePart, type MakePiece } from './make-parts';
import { pieceGrain } from './running-grain';
import { retapedLength, tapeLength } from './contour-parts';
import { ownTape, type EdgeSide } from '../factory/part-edges';
import { findDecor } from '../materials/decor-catalog';
import { hasGrain, stockSheetOf, type StockSheetSize } from './stock-sheet';

import type { StudioContext } from '../catalog/studio-context';
/**
 * The cut layout: every part placed on stock boards, as a panel saw cuts them. Boards of one decor and thickness share
 * stock sheets of the piece's size (`stockSheetOf`: 2800 × 2070 mm, trimmed 10 mm all round, with a 4 mm saw kerf
 * between parts on the platform). Parts are laid in strips
 * across the sheet (guillotine cuts: rip the strip, then cross-cut its parts), longest grain along the sheet's length;
 * a part may turn only when its decor has no grain. Fronts whose figure runs on from one to the next (running-grain.ts) are
 * laid as the one panel they are cut from. Millimetres throughout.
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
 * (`stockOf`), whose tape is as wide and would read as the same line twice. `mm`: how thick the tape is, told only where the
 * piece sets its own (edge-tape.ts) and not its material's. */
export interface Tape { readonly decorId: string; readonly metres: number; readonly boardMm?: number; readonly mm?: number }
const tapeKey = (b: Omit<Tape, 'metres'>) => `${b.decorId}|${b.mm ?? ''}`;
/** The part's taped edges by the tape on them: how many of its long and its short edges each goes on. */
function tapesOf(p: MakePart): { readonly mm: number | undefined; readonly long: number; readonly short: number }[] {
  const banding = p.boards?.[0]?.banding, all = { mm: undefined, ...bandedEdges(p.edges) };
  if (!banding || !Object.values(banding).some(ownTape)) return [all];
  return [...new Set(Object.values(banding).map(ownTape))].map(mm => {
    const on = (...sides: EdgeSide[]) => sides.filter(side => banding[side] && ownTape(banding[side]) === mm).length;
    return { mm, long: on('v0', 'v1'), short: on('u0', 'u1') };
  });
}
const rounded = (band: Iterable<Tape>): Tape[] => [...band].map(b => ({ ...b, metres: Math.round(b.metres * 10) / 10 }));

/** Fronts cut as one panel (running-grain.ts): each board, and where it lies from the panel's corner. */
export type CutPanel = readonly { readonly board: Board; readonly along: number; readonly across: number }[];

/** What the saw takes in one go: a part, or a panel of them, each where it lies in it. */
interface Piece { l: number; w: number; grain: boolean; parts: { n: number; x: number; y: number; l: number; w: number }[] }
interface Strip { y: number; h: number; x: number }
interface Open { decorId: string; thickness: number; strips: Strip[]; parts: Placed[]; y: number }

export function cutLayout(studioCtx: StudioContext, parts: readonly MakePart[], stock: StockSheetSize, bandMm: number | 'catalog' = 0,
  panels: readonly CutPanel[] = []): CutLayout {
  const L = stock.length - 2 * stock.trim, W = stock.width - 2 * stock.trim, k = stock.kerf, sheets: Open[] = [], oversize: number[] = [];
  const groups = new Map<string, { decorId: string; thickness: number; pieces: Piece[] }>(), whole = new Map<CutPanel, Piece>();
  const inPanel = new Map(panels.flatMap(panel => panel.map(at => [at.board, { panel, ...at }] as const)));
  for (const p of parts) {
    const thickness = Number((p.cut.thickness * 10).toPrecision(12)), key = p.decorId + '|' + thickness, g = groups.get(key) ?? { decorId: p.decorId, thickness, pieces: [] };
    const grain = hasGrain(studioCtx, p.decorId), cut = cutWithBand(studioCtx, p, bandMm);
    const l = cut.length * 10, w = cut.width * 10;
    for (let i = 0; i < p.boards.length; i++) {
      const at = inPanel.get(p.boards[i]!), one = at && whole.get(at.panel), part = { n: p.n, x: at?.along ?? 0, y: at?.across ?? 0, l, w };
      if (one) { one.parts.push(part); one.l = Math.max(one.l, part.x + l); one.w = Math.max(one.w, part.y + w); continue; }
      const piece: Piece = { l: part.x + l, w: part.y + w, grain, parts: [part] };
      if (at) whole.set(at.panel, piece);
      g.pieces.push(piece);
    }
    groups.set(key, g);
  }
  for (const g of groups.values()) {
    // Widest first, then longest: a strip is as deep as the first part in it, and the rest fill along it.
    const pieces = g.pieces.map(p => !p.grain && p.w > p.l ? { ...p, l: p.w, w: p.l, turned: true } : { ...p, turned: false })
      .sort((a, b) => b.w - a.w || b.l - a.l);
    const mine: Open[] = [];
    for (const p of pieces) {
      const fit = p.l <= L && p.w <= W ? p : !p.grain && p.w <= L && p.l <= W ? { ...p, l: p.w, w: p.l, turned: !p.turned } : null;
      if (!fit) { oversize.push(...p.parts.map(part => part.n)); continue; }
      const place = (sheet: Open, strip: Strip) => {
        for (const q of fit.parts) sheet.parts.push({ n: q.n, x: strip.x + q.x, y: strip.y + q.y, l: fit.turned ? q.w : q.l, w: fit.turned ? q.l : q.w, turned: fit.turned });
        strip.x += fit.l + k;
      };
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
    const shaped = p.boards?.[0]?.contour ? p.boards[0] : undefined;
    // A slanted edge is two faces, each with its own tape: the edge's, and one along the cut under it.
    const more = retapedLength(p.boards[0]), decor = findDecor(studioCtx, p.decorId);
    for (const e of tapesOf(p)) {
      const metres = p.boards.length * (more + (shaped ? tapeLength(shaped) + 4 * (e.long + e.short) : e.long * (p.cut.length + 4) + e.short * (p.cut.width + 4))) / 100;
      if (metres <= 0) continue;
      const tape = { decorId: p.decorId, ...(e.mm === undefined ? {} : { mm: e.mm }), ...(decor?.stockOf ? { boardMm: decor.thicknessMm } : {}) }, key = tapeKey(tape);
      band.set(key, { ...tape, metres: (band.get(key)?.metres ?? 0) + metres });
    }
  }
  return {
    sheets: sheets.map(s => ({ decorId: s.decorId, thickness: s.thickness, parts: s.parts.map(p => ({ ...p, x: p.x + stock.trim, y: p.y + stock.trim })),
      used: s.parts.reduce((a, p) => a + p.l * p.w, 0) / (stock.length * stock.width), stock })),
    oversize, band: rounded(band.values()),
  };
}

/** The panels a piece's running fronts are cut in, at the sizes a layout with this banding cuts them. */
export function runningPanels(studioCtx: StudioContext, piece: Pick<MakePiece, 'parts' | 'boards' | 'piece'>, bandMm: number | 'catalog' = 0): CutPanel[] {
  const partOf = new Map(piece.parts.flatMap(p => p.ids.map(id => [id, p] as const)));
  const cut = (id: number) => { const p = partOf.get(id), c = p && cutWithBand(studioCtx, p, bandMm); return c && { length: c.length * 10, width: c.width * 10 }; };
  return pieceGrain(studioCtx, piece.piece.design, piece.boards, { cut }).map(panel => panel.fronts.map(f => ({ board: piece.boards[f.face]!, along: f.along, across: f.across })));
}

/** One piece's parts laid on its own sheet (`stockSheetOf`), as Make's Cutting tab and saved files show them. */
export const pieceCutLayout = (studioCtx: StudioContext, piece: Pick<MakePiece, 'parts' | 'boards' | 'piece'>, bandMm: number | 'catalog' = 0) =>
  cutLayout(studioCtx, piece.parts, stockSheetOf(piece.piece.design), bandMm, runningPanels(studioCtx, piece, bandMm));

/** Layouts of several sheet sizes as one: their sheets and oversize parts in order, the banding summed per decor (in the
 * order each decor first appears). One layout comes back as it is. */
export function joinLayouts(layouts: readonly CutLayout[]): CutLayout {
  if (layouts.length === 1) return layouts[0]!;
  const band = new Map<string, Tape>();
  for (const l of layouts) for (const b of l.band) band.set(tapeKey(b), { ...b, metres: (band.get(tapeKey(b))?.metres ?? 0) + b.metres });
  return {
    sheets: layouts.flatMap(l => l.sheets), oversize: layouts.flatMap(l => l.oversize),
    band: rounded(band.values()),
  };
}
