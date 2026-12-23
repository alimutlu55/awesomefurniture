import { decorOf } from '../../furniture/domain/boards/board-decor';
import type { Board } from '../../furniture/domain/boards/cabinet-boards';
import { cutSizeFromBanding, pieceBanding, resolveBanding } from '../../furniture/domain/boards/part-edges';
import { frontManufacturingSpec } from '../../furniture/domain/wardrobe/made-fronts';
import type { EditorDesign } from '../../design/domain/wardrobe/editor-design';
import { edgePreMillOf, grainDirectionOf, hasGrain, stockSheetForDecor, type SheetDimensions, type StockSheetSize } from '../../furniture/domain/make/stock-sheet';

import type { StudioContext } from '../../catalogue/domain/studio-context';
/**
 * Running grain: the fronts of a piece cut one after another from the same sheet, so the wood figure runs on over the gaps
 * between them as if the face were one board. The one rule of which fronts those are, in what order and where each lies in
 * the panel they are cut from: the factory files and Make's cut layout keep that panel together, and the 3D view draws the
 * figure from it, so what is shown is what is cut.
 *
 * As a workshop does it: fronts that stand one over another with the same ends are one panel, then panels side by side of
 * one height are one, and so on until the whole face is, as long as it still comes out of one sheet. Fronts that line up
 * only over an opening (a drawer under an oven and the door above it) follow each other too, after the neighbours.
 */

/** A front as the rule reads it: its box on the piece's face (centimetres), what it is cut from, how thick, and its size as
 * it is cut, along the grain and across it (millimetres). */
export interface GrainFace {
  readonly x0: number; readonly x1: number; readonly y0: number; readonly y1: number;
  readonly decorId: string; readonly thickness: number;
  readonly cut: { readonly length: number; readonly width: number };
}
/** Where a front lies in its panel: on the sheet, as the saw takes it (`along` the grain and `across` it from the panel's
 * corner, millimetres), and on the face, as its figure runs (`x` and `y` from the panel's lower left corner, centimetres). */
export interface PanelFront { readonly face: number; readonly along: number; readonly across: number; readonly x: number; readonly y: number }
/** Fronts cut as one panel, in order (from the bottom up, from the left), following each other along the sheet's grain or
 * across it (a panel of columns side by side: as its columns do). */
export interface GrainPanel { readonly axis: 'along' | 'across'; readonly fronts: readonly PanelFront[] }

/** Two ends this near each other are one line (centimetres). */
const LEVEL = .5;
/** Fronts no further apart than this are neighbours: a board or two of the carcass and the reveals show between them. */
const NEIGHBOUR = 5;

/** A front, or fronts already joined: their box on the face, the size of the panel they are cut from and each one's place. */
interface Panel extends GrainPanel {
  readonly x0: number; readonly x1: number; readonly y0: number; readonly y1: number;
  readonly material: string; readonly vertical: boolean; readonly sheet: StockSheetSize;
  readonly length: number; readonly width: number;
  /** How far its figure runs on the face (centimetres). */
  readonly wide: number; readonly high: number;
}

/** `next` cut after `last`, over it (`y`) or to its right (`x`); undefined when the two no longer come out of one sheet.
 * Between them the figure loses what shows there; what is wider than a saw cut is not cut away with it: the next front is
 * taken from right behind the saw, and so is its figure. */
function joined(last: Panel, next: Panel, way: 'x' | 'y'): Panel | undefined {
  const { sheet, vertical } = last, along = (way === 'y') === vertical, [start, end] = way === 'y' ? ['y0', 'y1'] as const : ['x0', 'x1'] as const;
  const length = along ? last.length + sheet.kerf + next.length : Math.max(last.length, next.length);
  const width = along ? Math.max(last.width, next.width) : last.width + sheet.kerf + next.width;
  if (length > sheet.length - 2 * sheet.trim || width > sheet.width - 2 * sheet.trim) return undefined;
  const gap = next[start] - last[end], saw = sheet.kerf / 10, lost = gap >= 0 && gap <= saw ? gap : saw;
  const x = way === 'x' ? last.wide + lost : next.x0 - last.x0, y = way === 'y' ? last.high + lost : next.y0 - last.y0;
  return {
    ...last, axis: along ? 'along' : 'across', length, width, [end]: next[end],
    wide: way === 'x' ? x + next.wide : last.wide, high: way === 'y' ? y + next.high : last.high,
    fronts: [...last.fronts, ...next.fronts.map(f => ({
      face: f.face, x: f.x + x, y: f.y + y,
      along: f.along + (along ? last.length + sheet.kerf : 0), across: f.across + (along ? 0 : last.width + sheet.kerf),
    }))],
  };
}

/** The panels in one line joined, each to the one before it with the same ends, neighbours only or over an opening too. */
function lined(panels: readonly Panel[], way: 'x' | 'y', neighbours: boolean): Panel[] {
  const out: Panel[] = [], [start, end, low, high] = way === 'y' ? ['y0', 'y1', 'x0', 'x1'] as const : ['x0', 'x1', 'y0', 'y1'] as const;
  const near = (a: number, b: number) => Math.abs(a - b) < LEVEL;
  for (const next of [...panels].sort((a, b) => a[start] - b[start])) {
    // The last of its line: a line the sheet cut short goes on from where it was cut.
    const at = out.map(p => p.material === next.material && near(p[low], next[low]) && near(p[high], next[high])).lastIndexOf(true);
    const last = out[at], gap = last ? next[start] - last[end] : 0;
    const one = last && (!neighbours || gap > -LEVEL && gap <= NEIGHBOUR) ? joined(last, next, way) : undefined;
    if (one) out[at] = one; else out.push(next);
  }
  return out;
}

/** The panels a piece's fronts are cut in, two or more fronts to a panel. A front in none is cut on its own. */
export function runningGrain(studioCtx: StudioContext, faces: readonly GrainFace[], sheetOf: (decorId: string) => StockSheetSize): GrainPanel[] {
  let panels: Panel[] = faces.map((f, face) => ({
    x0: f.x0, x1: f.x1, y0: f.y0, y1: f.y1, wide: f.x1 - f.x0, high: f.y1 - f.y0,
    material: `${f.decorId}|${f.thickness}`, vertical: grainDirectionOf(studioCtx, f.decorId) === 'vertical', sheet: sheetOf(f.decorId),
    length: f.cut.length, width: f.cut.width, axis: 'along', fronts: [{ face, along: 0, across: 0, x: 0, y: 0 }],
  }));
  for (const neighbours of [true, false]) {
    for (let before = -1; before !== panels.length;) {
      before = panels.length;
      panels = lined(lined(panels, 'y', neighbours), 'x', neighbours);
    }
  }
  return panels.filter(p => p.fronts.length > 1).map(({ axis, fronts }) => ({ axis, fronts }));
}

/**
 * The panels a piece's fronts are cut in, each front by its place in `boards` (the piece's, as cut). A front runs on when it
 * shows, has a grain and is cut from one board: one put together from parts (a five-piece frame, slats) is cut part by part.
 * `cut` gives a front's size as it is cut in that job, millimetres (none: it is not cut whole there), else the size the
 * piece's own banding leaves; `sheets` the sheets a job buys in another size.
 */
export function pieceGrain(studioCtx: StudioContext, design: EditorDesign, boards: readonly Board[], job: {
  readonly cut?: ((board: number) => { readonly length: number; readonly width: number } | undefined) | undefined;
  readonly sheets?: Readonly<Record<string, SheetDimensions>> | undefined;
} = {}): GrainPanel[] {
  const at: number[] = [], faces: GrainFace[] = [], banding = pieceBanding(edgePreMillOf(design), {});
  boards.forEach((b, i) => {
    // A filler strip is cut wider than it ends up, for the wall: on its own.
    if (b.stock !== 'front' && b.stock !== 'door' || b.behindDoor || b.strip) return;
    const decorId = decorOf(studioCtx, b, design);
    if (!hasGrain(studioCtx, decorId)) return;
    const { spec } = frontManufacturingSpec(studioCtx, design, b, b.cut.thickness, b.x0 * 10);
    if (spec.buildMode === 'assembled' && spec.subParts.length) return;
    const own = () => { const c = cutSizeFromBanding(b.cut, resolveBanding(studioCtx, b, decorId, banding)); return { length: c.length * 10, width: c.width * 10 }; };
    const cut = job.cut ? job.cut(i) : own();
    if (!cut) return;
    at.push(i);
    faces.push({ x0: b.x0, x1: b.x1, y0: b.y0, y1: b.y1, decorId, thickness: Math.round(b.cut.thickness * 100) / 10, cut });
  });
  return runningGrain(studioCtx, faces, decorId => stockSheetForDecor(design, decorId, job.sheets))
    .map(p => ({ ...p, fronts: p.fronts.map(f => ({ ...f, face: at[f.face]! })) }));
}
