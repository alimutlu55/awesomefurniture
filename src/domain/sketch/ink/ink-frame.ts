import { mm, newSketch } from '../sketch';
import { panelId, type SketchDrawing, type SketchPanel } from '../sketch-panels';
import { drawingFromSketch } from '../sketch-recognize';

/**
 * Lines drawn before there is a piece, and the piece they make (docs/sketch.md#drawing-freely). People draw a box as on
 * paper: in one go or line by line, in any order, the lines leaning, stopping short of each other or running past. Until
 * they make a box the lines are kept as drawn, straightened; once two sides stand under a top that spans them they are
 * the frame, and it is drawn as it will be built: square, at whole centimetres, within the sizes a piece may have. How
 * near "reaches" is depends on the drawing, not on a ruler: a share of the line's own length, never less than a
 * fingertip.
 */
export interface InkLine { readonly axis: 'h' | 'v'; readonly at: number; readonly lo: number; readonly hi: number; readonly id?: string | undefined }

/** The outer sizes a frame may have: width and height, least and most. */
export interface InkFrameLimits { readonly w: readonly [number, number]; readonly h: readonly [number, number] }

const len = (l: InkLine) => l.hi - l.lo;

/** A line added to those drawn: over or on from one in line with it, it is that line (longer if it runs on). `catchCm`
 * is how near two lines are the same line. */
export function addLine(lines: readonly InkLine[], line: InkLine, catchCm: number): InkLine[] {
  const same = lines.find(l => l.axis === line.axis && Math.abs(l.at - line.at) <= catchCm && l.lo <= line.hi + 2 * catchCm && line.lo <= l.hi + 2 * catchCm);
  if (!same) return [...lines, line];
  const a = len(same), b = len(line);
  // Where the longer of the two was drawn: a line traced again does not move the first.
  const joined: InkLine = { axis: line.axis, at: a >= b ? same.at : line.at, lo: Math.min(same.lo, line.lo), hi: Math.max(same.hi, line.hi) };
  const unchanged = joined.at === same.at && joined.lo === same.lo && joined.hi === same.hi;
  return lines.map(l => l === same ? unchanged ? same : joined : l);
}

export interface FoundFrame {
  /** The outer box as drawn. */
  readonly x0: number; readonly x1: number; readonly y0: number; readonly y1: number;
  /** The lines that are its sides, top and bottom. */
  readonly members: readonly InkLine[];
}

/** The box the lines make: the highest line across with two uprights standing under it, the outermost of those its
 * sides; its bottom a line across their feet, else where they end. `finger`: a fingertip, cm. */
export function findFrame(lines: readonly InkLine[], finger: number, leastWidth: number): FoundFrame | null {
  // A box is drawn with some size on the screen: a few fingertips each way.
  const least = 2.5 * finger;
  const slack = (l: InkLine) => Math.max(finger, .22 * len(l));
  const uprights = lines.filter(l => l.axis === 'v'), acrosses = lines.filter(l => l.axis === 'h').sort((a, b) => b.at - a.at);
  for (const top of acrosses) {
    // Under it: an upright that comes up to it (or a little short, or past) and hangs mostly below, within its length.
    const under = uprights.filter(u => u.at >= top.lo - slack(top) && u.at <= top.hi + slack(top)
      && u.hi >= top.at - slack(u) && (u.lo + u.hi) / 2 < top.at).sort((a, b) => a.at - b.at);
    if (under.length < 2) continue;
    const left = under[0]!, right = under.at(-1)!;
    const feet = Math.min(left.lo, right.lo);
    if (right.at - left.at < Math.max(leastWidth, least) || top.at - feet < least) continue;
    const bottom = acrosses.filter(b => b !== top && b.at < top.at - .5 * (top.at - feet) && b.lo <= left.at + slack(b) && b.hi >= right.at - slack(b)
      && feet >= b.at - Math.max(slack(left), slack(right))).at(-1);
    return { x0: left.at, x1: right.at, y0: bottom ? bottom.at : feet, y1: top.at, members: [left, right, top, ...(bottom ? [bottom] : [])] };
  }
  return null;
}

/** The frame as it is built: its outer box at whole centimetres within `limits`, where it was drawn (its middle and its
 * bottom kept), as boards: sides, top and the base on its plinth. `clamped` when a limit changed a size. */
export function framePanels(drawing: SketchDrawing, box: Pick<FoundFrame, 'x0' | 'x1' | 'y0' | 'y1'>, limits?: InkFrameLimits): { drawing: SketchDrawing; clamped: boolean } {
  const within = (v: number, range?: readonly [number, number]) => range ? Math.min(range[1], Math.max(range[0], v)) : v;
  const drawnW = Math.round(box.x1 - box.x0), drawnH = Math.round(box.y1 - box.y0), w = within(drawnW, limits?.w), h = within(drawnH, limits?.h);
  const x0 = mm((box.x0 + box.x1) / 2 - w / 2), y0 = mm(box.y0);
  const square = drawingFromSketch(newSketch(w, h, drawing.d), { x: x0 }, drawing.boardThickness, drawing.plinthHeight);
  const panels: SketchPanel[] = square.panels.map(p => p.axis === 'v' ? { ...p, from: mm(p.from + y0), to: mm(p.to + y0) } : { ...p, at: mm(p.at + y0) });
  return { drawing: { ...drawing, panels }, clamped: w !== drawnW || h !== drawnH };
}

/** Lines as the drawing's boards: one that is a board already (unchanged) keeps its id. */
export function linePanels(lines: readonly InkLine[], drawing: SketchDrawing): SketchPanel[] {
  return lines.map(l => {
    const kept = l.id ? drawing.panels.find(p => p.id === l.id) : undefined;
    return kept ?? { id: panelId(), axis: l.axis, at: mm(l.at), from: mm(l.lo), to: mm(l.hi) };
  });
}
export const panelLine = (p: SketchPanel): InkLine => ({ axis: p.axis, at: p.at, lo: p.from, hi: p.to, id: p.id });
