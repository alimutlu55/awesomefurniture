import type { SketchCell, SketchRect } from '../../../../design/domain/sketch/sketch';
import { baseLine, boardOf, drawingBottom, plinthOfDrawing, removePanel, type SketchDrawing } from '../sketch-panels';
import { recognize, type Recognition } from '../sketch-recognize';
import { CORNER_STROKE_BAND_CM, frameCorner, readCornerStroke, type CornerFrame } from '../sketch-corner-stroke';
import { CARCASS_CORNERS, type CarcassCorner, type PieceCorners } from '../../../../design/domain/wardrobe/shape/piece-corners';
import { MIN_WARDROBE_WIDTH } from '../../../../design/domain/wardrobe/cabinet-limits';
import { inkShape, type InkBend, type InkPoint, type InkShape } from './ink-shape';
import { addLine, findFrame, framePanels, linePanels, panelLine, type FoundFrame, type InkFrameLimits, type InkLine } from './ink-frame';
import { placeBoard } from './ink-boards';
import { placePolyline } from './ink-polyline';

/**
 * What a pen stroke means for the drawing, read once the pen lifts: a person draws freely
 * and the drawing is put right afterwards. The stroke is read whole (`inkShape`), then for what it means here:
 *
 * - Before there is a piece, lines are kept as drawn until they make a box (`findFrame`); an outline drawn in one go
 *   (a box, a ∩, a rounded box, a circle) makes it at once. The box is the frame, drawn as it will be built.
 * - On a piece, a line is a board right across the spaces it is drawn in (`placeBoard`): never one that stops in mid air.
 * - A turn drawn curved at a frame corner (in the outline, or a curve drawn across the corner later) curves that corner,
 *   as curved as drawn. A turn a hand makes drawing a square corner is not a curve.
 * - A scratch-out takes away what it covers.
 *
 * Nothing is ever made that was not drawn: no doors, no boards beside the line, no curve on a corner turned by hand. A
 * stroke that means nothing here (a slanted line, a squiggle, a line beside the piece) changes nothing and is not an
 * error: the note says, plainly, what can be drawn. The drawing stays boards and spaces with its corners beside it.
 */
export interface InkCornerOffer {
  /** The curve a corner drawn here takes. */
  readonly curve: string;
  /** The size a corner drawn `raw` centimetres curved is made (within the workshop's limit, caught on round sizes); null
   * where corners are not curved here. */
  size(raw: number): number | null;
  /** Why this corner stays square, or null. */
  blocked(at: CarcassCorner): string | null;
}
export interface InkOptions {
  /** Centimetres to a screen pixel at the view's zoom. */
  readonly scale: number;
  /** Drawn with a finger: its tip covers more than a mouse's point. */
  readonly touch?: boolean | undefined;
  /** What a corner may be on a drawing (the one the stroke makes: an outline brings its frame and its corners at once). */
  readonly corners?: ((drawing: SketchDrawing) => InkCornerOffer | null) | undefined;
  /** The outer sizes a frame may be drawn at: one drawn outside them is made the nearest size it can be built at. */
  readonly frame?: InkFrameLimits | undefined;
}
/** What came of a stroke: the boards and corners it made, for the sheet to show them settling where the ink was. */
export interface InkMade { readonly panels: readonly string[]; readonly corners: readonly CarcassCorner[] }
export type InkMeaning =
  | { readonly kind: 'drawing'; readonly drawing: SketchDrawing; readonly said: string; readonly made: InkMade; readonly note?: string | undefined }
  /** A space's front set (its doors scratched out). */
  | { readonly kind: 'front'; readonly rect: SketchRect; readonly cell: Partial<SketchCell>; readonly said: string }
  /** `scratched`: where a scratch-out fell on none of these, for the sheet to take out the fitting there. */
  | { readonly kind: 'none'; readonly said: string; readonly scratched?: InkPoint | undefined };

export const INK_START = 'Draw the outline of the piece, or its sides and top.';
export const INK_HINT = 'Draw a line across a space for a shelf, or up and down for an upright.';
const fmt = (v: number) => String(Math.round(v * 10) / 10);
/** How far a run may lean and still be a line across or up and down, degrees: a hand's, a thumb's. */
const MOST_LEAN = 32;
/** How far a line may bow, a share of its length: beyond it the run is a curve, not a board. */
const MOST_BOW = .1;

/** The frame's outer box as the corners know it (sketch-corner-stroke.ts). */
export function inkFrame(drawing: SketchDrawing, seen: Recognition = recognize(drawing)): CornerFrame | null {
  const b = seen.box;
  return b && seen.sketch ? { x0: b.x0, x1: b.x1, y1: b.y1, bottom: b.y0 + plinthOfDrawing(drawing), floor: b.y0 } : null;
}

export function readInk(points: readonly InkPoint[], drawing: SketchDrawing, options: InkOptions): InkMeaning {
  const shape = inkShape(points, options.scale), seen = recognize(drawing), finger = (options.touch ? 22 : 14) * options.scale;
  if (shape.scratch) return erase(shape, drawing, seen, finger);
  if (!seen.sketch) return begin(shape, drawing, options, finger);
  // A curve drawn across a corner is that corner.
  const cornered = curve(shape, drawing, seen, options);
  if (cornered) return cornered;
  // Round the piece again (its outline traced): curved corners first, else a closed box against existing walls/boards.
  if (shape.closed) {
    const corners = bendCorners(shape.bends, drawing, options, finger);
    if (corners.changed.length) return { kind: 'drawing', drawing: corners.drawing, said: corners.said, made: { panels: [], corners: corners.changed }, note: corners.note };
    const boxed = placePolyline(drawing, shape, strokeLines(shape, options.scale, false), finger, seen);
    return boxed ? { kind: 'drawing', drawing: boxed.drawing, said: boxed.said, made: { panels: boxed.panels, corners: [] } } : { kind: 'none', said: INK_HINT };
  }
  const lines = strokeLines(shape, options.scale);
  if (lines.length >= 2) {
    const poly = placePolyline(drawing, shape, lines, finger, seen);
    if (poly) {
      const corners = bendCorners(shape.bends, poly.drawing, options, finger);
      const said = [poly.said, corners.said].filter(Boolean).join(' · ');
      return { kind: 'drawing', drawing: corners.drawing, said, made: { panels: poly.panels, corners: corners.changed }, note: corners.note };
    }
  }
  let next = drawing, there = 0, outside = 0;
  const added: string[] = [];
  // The longer boards first: a shorter one drawn with them ends on them.
  for (const line of [...lines].sort((a, b) => (b.hi - b.lo) - (a.hi - a.lo))) {
    const placed = placeBoard(next, line, finger / 2);
    if (placed.kind === 'board') { next = placed.drawing; added.push(placed.panel.id); } else if (placed.kind === 'there') there++; else if (placed.kind === 'outside') outside++;
  }
  const corners = bendCorners(shape.bends, next, options, finger);
  next = corners.drawing;
  if (!added.length && !corners.changed.length) return { kind: 'none', said: there ? 'That board is there already.' : outside ? 'Draw inside the piece.' : INK_HINT };
  const said = [added.length > 1 ? `${added.length} boards` : added.length ? next.panels.find(p => p.id === added[0])!.axis === 'h' ? 'Shelf' : 'Upright' : '', corners.said].filter(Boolean).join(' · ');
  return { kind: 'drawing', drawing: next, said, made: { panels: added, corners: corners.changed }, note: corners.note };
}

/** The lines a stroke draws: its runs that are straight for a good part and do not lean far; with `round`, also a run
 * between two others whatever its shape (the round top of an arch, the sides of a circle: the stroke goes round there). */
function strokeLines(shape: InkShape, scale: number, round = true): InkLine[] {
  const last = shape.runs.length - 1;
  return shape.runs.filter((r, i) => {
    const between = round && (shape.closed || i > 0 && i < last), long = r.hi - r.lo;
    return between ? long > 0 : r.lean <= MOST_LEAN && r.bow <= MOST_BOW && r.straight >= Math.max(14 * scale, .3 * long);
  }).map(r => ({ axis: r.axis, at: r.at, lo: r.lo, hi: r.hi }));
}

/** Before there is a piece: the stroke's lines join those drawn, and are the frame once they make a box. */
function begin(shape: InkShape, drawing: SketchDrawing, o: InkOptions, finger: number): InkMeaning {
  // A frame taken apart (its top or a side removed) leaves its base board: the piece's bottom is where its sides end.
  const base = drawingBottom(drawing) + baseLine(boardOf(drawing), plinthOfDrawing(drawing));
  const kept = drawing.panels.filter(p => !(p.axis === 'h' && Math.abs(p.at - base) < .15 && drawing.panels.some(q => q.axis === 'v'))).map(panelLine);
  const joined = (drawn: readonly InkLine[]) => drawn.reduce((lines, line) => addLine(lines, line, finger), kept);
  const least = o.frame?.w[0] ?? MIN_WARDROBE_WIDTH;
  // Going round, it is read whole (a circle's sides are curves); where that makes no piece, only its straight lines are kept.
  let lines = joined(strokeLines(shape, o.scale)), found = findFrame(lines, finger, least);
  if (!found) {
    const straight = strokeLines(shape, o.scale, false);
    if (!straight.length || shape.closed) return { kind: 'none', said: INK_START };
    lines = joined(straight);
    const loose = linePanels(lines, drawing);
    found = findFrame(lines, finger, least) ?? readFrame({ ...drawing, panels: loose }, lines);
    if (!found) return { kind: 'drawing', drawing: { ...drawing, panels: loose }, said: '', made: { panels: loose.filter(p => !drawing.panels.includes(p)).map(p => p.id), corners: [] } };
  }
  const framed = framePanels(drawing, found, o.frame);
  let next = framed.drawing;
  const made = next.panels.map(p => p.id);
  // What else was drawn stands in it: each line a board across the spaces it is in (one clear of the box is left out).
  for (const line of lines.filter(l => !found.members.includes(l)).sort((a, b) => (b.hi - b.lo) - (a.hi - a.lo))) {
    const placed = placeBoard(next, line, finger / 2);
    if (placed.kind === 'board') { next = placed.drawing; made.push(placed.panel.id); }
  }
  const corners = bendCorners(shape.bends, next, o, finger), sketch = recognize(corners.drawing).sketch!;
  const notes = [framed.clamped ? 'Made the nearest size it can be built at.' : '', corners.note ?? ''].filter(Boolean).join(' ');
  return { kind: 'drawing', drawing: corners.drawing, said: [`${fmt(sketch.w)} × ${fmt(sketch.h)} cm`, corners.said].filter(Boolean).join(' · '),
    made: { panels: made, corners: corners.changed }, note: notes || undefined };
}

/** The frame the boards already make as the drawing is read (sketch-recognize.ts), so the two never disagree. */
function readFrame(drawing: SketchDrawing, lines: readonly InkLine[]): FoundFrame | null {
  const seen = recognize(drawing), box = seen.box;
  if (!seen.sketch || !box) return null;
  return { ...box, members: lines.filter((_, i) => ['side', 'top', 'base'].includes(seen.roles.get(drawing.panels[i]!.id) ?? '')) };
}

/** The frame corner a turn is at: the one its two runs leave the way that corner's boards do, when the turn is by it. */
function cornerOf(bend: InkBend, f: CornerFrame, finger: number): CarcassCorner | null {
  const at = CARCASS_CORNERS.find(c => c.startsWith('top') === bend.dy < 0 && c.endsWith('Left') === bend.dx > 0)!;
  const within = Math.max(2 * finger, .15 * Math.min(f.x1 - f.x0, f.y1 - (f.floor ?? f.bottom)), .5 * bend.radius);
  const spots = [frameCorner(f, at), ...(f.floor !== undefined ? [frameCorner({ ...f, bottom: f.floor }, at)] : [])];
  return spots.some(k => Math.hypot(bend.corner.x - k.x, bend.corner.y - k.y) <= within) ? at : null;
}

/** The stroke's curved turns that fall on the frame's corners, made into the frame's corners: every curved corner one
 * size, as curved as drawn (as the corners already curved, when some are). */
function bendCorners(bends: readonly InkBend[], drawing: SketchDrawing, o: InkOptions, finger: number): { drawing: SketchDrawing; changed: CarcassCorner[]; said: string; note?: string | undefined } {
  const none = { drawing, changed: [] as CarcassCorner[], said: '' }, f = inkFrame(drawing);
  if (!f) return none;
  const curved = bends.filter(b => b.radius > 0).flatMap(b => { const at = cornerOf(b, f, finger); return at ? [{ at, radius: b.radius }] : []; });
  const fresh = curved.filter(b => !drawing.corners?.[b.at]);
  if (!fresh.length) return none;
  const offer = o.corners?.(drawing) ?? null;
  const has = CARCASS_CORNERS.some(at => drawing.corners?.[at]);
  const size = has && drawing.corners?.r ? drawing.corners.r : offer?.size(fresh.reduce((sum, b) => sum + b.radius, 0) / fresh.length) ?? null;
  if (!offer || size === null) return none;
  const made = fresh.filter(b => !offer.blocked(b.at)).map(b => b.at), kept = fresh.filter(b => offer.blocked(b.at)).map(b => b.at);
  const note = kept.length ? `The ${kept.every(at => at.startsWith('bottom')) ? 'bottom' : 'other'} corner${kept.length > 1 ? 's stay' : ' stays'} square on this piece.` : undefined;
  if (!made.length) return { ...none, note };
  const corners: PieceCorners = { ...drawing.corners, curve: drawing.corners?.curve ?? offer.curve, r: size, ...Object.fromEntries(made.map(at => [at, true])) };
  return { drawing: { ...drawing, corners }, changed: made, said: `Curved corner${made.length + (has ? 1 : 0) > 1 ? 's' : ''} ${fmt(size)} cm`, note };
}

/** A curve drawn on its own across a frame corner curves it; drawn into a curved corner, square, it squares it. Null when
 * the stroke is not that. */
function curve(shape: InkShape, drawing: SketchDrawing, seen: Recognition, o: InkOptions): InkMeaning | null {
  const f = inkFrame(drawing, seen), reach = Math.max(CORNER_STROKE_BAND_CM, (o.touch ? 16 : 10) * o.scale);
  const read = f ? readCornerStroke(shape.points, f, reach) : null;
  if (!read || read.kind === 'drawing') return null;
  if (read.kind === 'square') return drawing.corners?.[read.at] ? withCorners(drawing, { ...drawing.corners, [read.at]: undefined }, [read.at], 'Square corner') : null;
  const offer = o.corners?.(drawing) ?? null, has = CARCASS_CORNERS.some(at => drawing.corners?.[at]);
  const size = offer?.size(read.r) ?? null;
  if (!offer || size === null) return { kind: 'none', said: 'Corners are square on this piece.' };
  if (offer.blocked(read.at)) return { kind: 'none', said: `The ${read.at.startsWith('bottom') ? 'bottom' : 'top'} corners stay square on this piece.` };
  return withCorners(drawing, { ...drawing.corners, curve: offer.curve, r: size, [read.at]: true }, [read.at], `Curved corner${has ? 's' : ''} ${fmt(size)} cm`);
}

function withCorners(drawing: SketchDrawing, corners: PieceCorners, changed: CarcassCorner[], said: string): InkMeaning {
  const { corners: _old, ...rest } = drawing;
  const next = CARCASS_CORNERS.some(at => corners[at]) ? { ...rest, corners } : rest;
  return { kind: 'drawing', drawing: next, said, made: { panels: [], corners: changed } };
}

/** A scratch-out: a curved corner under it, else the board whose line runs through it, else the doors of the space it is in. */
function erase(shape: InkShape, drawing: SketchDrawing, seen: Recognition, finger: number): InkMeaning {
  const t = boardOf(drawing), b = shape.box, cx = (b.x0 + b.x1) / 2, cy = (b.y0 + b.y1) / 2;
  const through = drawing.panels.map(p => {
    const [across, along, half] = p.axis === 'v' ? [cx, cy, (b.x1 - b.x0) / 2] : [cy, cx, (b.y1 - b.y0) / 2];
    const off = Math.abs(across - p.at);
    return { p, off, hit: off <= half + t / 2 + finger / 2 && along >= p.from - finger / 2 && along <= p.to + finger / 2 };
  }).filter(x => x.hit).sort((x, y) => x.off - y.off)[0];
  // A curved corner first: its curve lies over the ends of the boards it joins.
  const f = inkFrame(drawing, seen), r = drawing.corners?.r ?? 0;
  const corner = f ? CARCASS_CORNERS.find(at => {
    if (!drawing.corners?.[at]) return false;
    const k = frameCorner(f, at);
    return Math.hypot(cx - k.x, cy - k.y) <= r + finger / 2;
  }) : undefined;
  if (corner) return withCorners(drawing, { ...drawing.corners, [corner]: undefined }, [corner], 'Square corner');
  if (through) {
    const role = seen.roles.get(through.p.id), name = role === 'side' ? 'Side' : role === 'top' ? 'Top' : role === 'base' ? 'Base' : !seen.sketch ? 'Line' : through.p.axis === 'h' ? 'Shelf' : 'Upright';
    return { kind: 'drawing', drawing: removePanel(drawing, through.p.id), said: `${name} taken out`, made: { panels: [], corners: [] } };
  }
  const space = seen.cells.find(c => cx > c.rect.x0 && cx < c.rect.x1 && cy > c.rect.y0 && cy < c.rect.y1);
  if (space && space.cell.front !== 'open') return { kind: 'front', rect: space.rect, cell: { front: 'open' }, said: 'Doors taken off' };
  return { kind: 'none', said: 'Nothing there to scratch out.', scratched: { x: cx, y: cy } };
}
