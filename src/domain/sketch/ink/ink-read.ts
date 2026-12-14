import type { SketchCell, SketchRect } from '../sketch';
import { baseLine, boardOf, plinthOfDrawing, removePanel, snapPanel, stretchPanel, type SketchDrawing, type SketchPanel } from '../sketch-panels';
import { frameOf, recognize, tidyFrame, type Recognition } from '../sketch-recognize';
import { frameCorner, readCornerStroke, type CornerFrame } from '../sketch-corner-stroke';
import { CARCASS_CORNERS, type CarcassCorner, type PieceCorners } from '../../wardrobe/shape/piece-corners';
import { inkShape, type InkPoint, type InkRun, type InkShape } from './ink-shape';

/**
 * What a pen stroke means for the drawing, read once the pen lifts (docs/sketch.md#drawing-freely): a person draws freely
 * and the drawing is put right afterwards. Straight runs become boards (snapped as a board always is, `snapPanel`, and the
 * frame tidied, `tidyFrame`), so a box drawn in one go is the frame; a curved bend at a frame corner makes that corner
 * curved, as curved as it was drawn; a curve drawn across a corner later does too; a V, a slant or a second slant in a space
 * is its door or doors; a scratch-out takes away what it covers. Anything else changes nothing and says what can be drawn.
 * The drawing stays boards and spaces (a tree of rectangles) with its corners beside it.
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
  /** How far a board's line and ends catch, cm (`snapToleranceCm`). */
  readonly tolerance: number;
  /** How far off a board a point still lies on it, cm: a fingertip's on a touch screen. */
  readonly reach: number;
  /** What a corner may be on a drawing (the one the stroke makes: an outline brings its frame and its corners at once). */
  readonly corners?: ((drawing: SketchDrawing) => InkCornerOffer | null) | undefined;
}
/** What came of a stroke: the boards and corners it made, for the sheet to show them settling where the ink was. */
export interface InkMade { readonly panels: readonly string[]; readonly corners: readonly CarcassCorner[] }
export type InkMeaning =
  | { readonly kind: 'drawing'; readonly drawing: SketchDrawing; readonly said: string; readonly made: InkMade; readonly note?: string | undefined }
  /** A space's front set: the sheet sets it as a tap in its panel would (a door too wide for one leaf becomes two). */
  | { readonly kind: 'front'; readonly rect: SketchRect; readonly cell: Partial<SketchCell>; readonly said: string }
  | { readonly kind: 'none'; readonly said: string };

export const INK_HINT = 'Draw a line for a board, a curve across a corner, or a V in a space for a door.';
const NAMES: Readonly<Record<CarcassCorner, string>> = { topLeft: 'top left', topRight: 'top right', bottomLeft: 'bottom left', bottomRight: 'bottom right' };
const fmt = (v: number) => String(Math.round(v * 10) / 10);

/** The frame's outer box as the corners know it (sketch-corner-stroke.ts). */
export function inkFrame(drawing: SketchDrawing, seen: Recognition = recognize(drawing)): CornerFrame | null {
  const b = seen.box;
  return b && seen.sketch ? { x0: b.x0, x1: b.x1, y1: b.y1, bottom: b.y0 + plinthOfDrawing(drawing), floor: b.y0 } : null;
}

export function readInk(points: readonly InkPoint[], drawing: SketchDrawing, options: InkOptions): InkMeaning {
  const shape = inkShape(points, options.scale), seen = recognize(drawing);
  if (shape.scratch) return erase(shape, drawing, seen, options);
  const straight = shape.runs.filter(r => r.axis !== 'd'), slants = shape.runs.filter(r => r.axis === 'd');
  if (straight.length) return boards(shape, drawing, seen, options);
  if (slants.length && seen.sketch) {
    const door = doorOf(shape, slants, seen);
    if (door) return door;
  }
  return curve(shape, drawing, seen, options);
}

/** Boards from the stroke's straight runs (uprights first, so a top drawn after them meets them), then its bends at the
 * frame's corners: a curved one makes the corner curved, a sharp one over a curved corner makes it square. */
function boards(shape: InkShape, drawing: SketchDrawing, seen: Recognition, o: InkOptions): InkMeaning {
  const t = boardOf(drawing), least = Math.max(1.5 * t, 2 * o.tolerance);
  let next = drawing, problem: string | undefined;
  const stretched: string[] = [];
  const ordered = reachCorners(shape).sort((a, b) => (a.axis === 'v' ? 0 : 1) - (b.axis === 'v' ? 0 : 1));
  for (const run of ordered) {
    if (run.length < least) continue;
    const axis = run.axis as 'h' | 'v';
    let at = axis === 'v' ? run.a.x : run.a.y;
    const [lo, hi] = axis === 'v' ? [Math.min(run.a.y, run.b.y), Math.max(run.a.y, run.b.y)] : [Math.min(run.a.x, run.b.x), Math.max(run.a.x, run.b.x)];
    // Drawn over a board that is there already (a corner traced round): that board, not a new one. Drawn on from a
    // board's end along its line: that board, longer.
    const inLine = next.panels.filter(p => p.axis === axis && Math.abs(p.at - at) <= t / 2 + o.tolerance);
    if (inLine.some(p => Math.min(hi, p.to) - Math.max(lo, p.from) >= .5 * (hi - lo))) continue;
    const on = inLine.find(p => Math.abs(lo - p.to) <= o.reach || Math.abs(hi - p.from) <= o.reach);
    if (on) { const up = Math.abs(lo - on.to) <= o.reach; next = stretchPanel(next, on.id, up ? 'to' : 'from', up ? hi : lo, o.tolerance).drawing; stretched.push(on.id); continue; }
    // Across the bottom of two uprights: the piece's bottom, its base on the plinth (the piece as high as it is drawn).
    const feet = axis === 'h' ? next.panels.filter(p => p.axis === 'v' && p.at >= lo - o.reach && p.at <= hi + o.reach) : [];
    const floor = feet.length >= 2 ? Math.min(...feet.map(p => p.from)) : NaN;
    if (Math.abs(at - floor) <= Math.max(o.reach, 3 * o.tolerance)) at = floor + baseLine(t, plinthOfDrawing(next));
    const snapped = snapPanel(next, axis, at, lo, hi, o.tolerance);
    if (snapped.problem) { problem ??= snapped.problem; continue; }
    next = { ...next, panels: [...next.panels, snapped.panel] };
  }
  next = tidyFrame(next);
  if (!seen.sketch) next = wholeCentimetres(next);
  const added = next.panels.filter(p => !drawing.panels.some(q => q.id === p.id) || stretched.includes(p.id));
  const corners = bendCorners(shape, next, o);
  next = corners.drawing;
  if (!added.length && !corners.changed.length) {
    // Only along boards already there: a curve across a corner whose ends run along its boards.
    const curved = !problem && !corners.note ? curve(shape, drawing, seen, o) : null;
    return curved?.kind === 'drawing' ? curved : { kind: 'none', said: corners.note ?? problem ?? 'That is drawn there already.' };
  }
  const after = recognize(next), said: string[] = [];
  if (!seen.sketch && after.sketch) said.push(`Frame ${fmt(after.sketch.w)} × ${fmt(after.sketch.h)} cm`);
  else if (added.length) said.push(stretched.length && added.length === 1 ? `${boardsSaid(added, after)} made longer` : boardsSaid(added, after));
  if (corners.changed.length) said.push(corners.said);
  return { kind: 'drawing', drawing: next, said: said.join(' · '), made: { panels: added.map(p => p.id), corners: corners.changed }, note: corners.note };
}

/** A frame just drawn, at whole centimetres where it was drawn (a hand does not draw 110.2): its right side and top moved. */
function wholeCentimetres(drawing: SketchDrawing): SketchDrawing {
  const s = recognize(drawing).sketch, f = frameOf(drawing);
  if (!s || 'message' in f) return drawing;
  const dw = Math.round(s.w) - s.w, dh = Math.round(s.h) - s.h;
  if (!dw && !dh) return drawing;
  const r = (v: number) => Math.round(v * 10) / 10;
  const panels = drawing.panels.map(p => {
    if (p === f.right) return { ...p, at: r(p.at + dw), to: r(p.to + dh) };
    if (p === f.left) return { ...p, to: r(p.to + dh) };
    if (p === f.top) return { ...p, at: r(p.at + dh), to: r(p.to + dw) };
    if (p === f.base) return { ...p, to: r(p.to + dw) };
    return p;
  });
  return tidyFrame({ ...drawing, panels });
}

const ROLE_SAID: Readonly<Partial<Record<string, string>>> = { side: 'Side', top: 'Top', base: 'Base', loose: 'Loose board', outside: 'Outside the piece' };
const boardsSaid = (added: readonly SketchPanel[], seen: Recognition) => added.length > 1 ? `${added.length} boards`
  : ROLE_SAID[seen.roles.get(added[0]!.id) ?? ''] ?? (added[0]!.axis === 'h' ? 'Shelf' : 'Upright');

/** A stroke's straight runs carried on to the corners its bends turn round: a rounded outline's straight stretches stop
 * where the curves begin, and its boards meet at the corners. */
function reachCorners(shape: InkShape): InkRun[] {
  const out = [...shape.runs];
  const stretch = (r: InkRun, end: 'a' | 'b', to: InkPoint): InkRun => {
    const p = r.axis === 'h' ? { x: to.x, y: r.a.y } : { x: r.a.x, y: to.y };
    const moved = { ...r, [end]: p };
    return { ...moved, length: Math.hypot(moved.b.x - moved.a.x, moved.b.y - moved.a.y) };
  };
  for (const bend of shape.bends) {
    const i = bend.after, j = (i + 1) % out.length, r1 = out[i]!, r2 = out[j]!;
    if (r1.axis === 'd' || r2.axis === 'd' || r1.axis === r2.axis) continue;
    out[i] = stretch(r1, 'b', bend.corner);
    out[j] = stretch(r2, 'a', bend.corner);
  }
  return out.filter(r => r.axis !== 'd');
}

/** The stroke's bends that fall on the frame's corners, made into the frame's corners. */
function bendCorners(shape: InkShape, drawing: SketchDrawing, o: InkOptions): { drawing: SketchDrawing; changed: CarcassCorner[]; said: string; note?: string } {
  const f = inkFrame(drawing);
  if (!f || !shape.bends.length) return { drawing, changed: [], said: '' };
  const near = shape.bends.flatMap(b => {
    const at = CARCASS_CORNERS.find(c => {
      const k = frameCorner(f, c), floor = c.startsWith('bottom') && f.floor !== undefined ? frameCorner({ ...f, bottom: f.floor }, c) : k;
      const within = Math.max(2 * o.tolerance, o.scale * 30, b.radius * .8);
      return Math.hypot(b.corner.x - k.x, b.corner.y - k.y) <= within || Math.hypot(b.corner.x - floor.x, b.corner.y - floor.y) <= within;
    });
    return at ? [{ at, radius: b.radius }] : [];
  });
  const curved = near.filter(b => b.radius > 0), sharp = near.filter(b => b.radius === 0 && drawing.corners?.[b.at]);
  let corners: PieceCorners = { ...drawing.corners }, note: string | undefined;
  const offer = o.corners?.(drawing) ?? null;
  const changed: CarcassCorner[] = [];
  for (const b of sharp) { corners = { ...corners, [b.at]: undefined }; changed.push(b.at); }
  let size: number | null = null;
  if (curved.length) {
    size = offer?.size(curved.reduce((sum, b) => sum + b.radius, 0) / curved.length) ?? null;
    if (size === null) note = 'Corners are drawn square here.';
    else for (const b of curved) {
      const blocked = offer!.blocked(b.at);
      if (blocked) { note = `The ${NAMES[b.at]} corner stays square: ${blocked}`; continue; }
      corners = { ...corners, curve: offer!.curve, r: size, [b.at]: true };
      changed.push(b.at);
    }
  }
  const curvedNow = CARCASS_CORNERS.some(at => corners[at]);
  const { corners: _old, ...rest } = drawing;
  const next = curvedNow ? { ...rest, corners } : rest;
  const said = size !== null && changed.some(at => corners[at]) ? `Curved corners ${fmt(size)} cm` : changed.length ? 'Square corner' : '';
  return { drawing: changed.length ? next : drawing, changed, said, ...(note ? { note } : {}) };
}

/** A curve drawn on its own: across a frame's corner it curves it (into the corner it squares it). */
function curve(shape: InkShape, drawing: SketchDrawing, seen: Recognition, o: InkOptions): InkMeaning {
  const f = inkFrame(drawing, seen), read = f ? readCornerStroke(shape.points, f, o.reach) : null;
  if (!read || read.kind === 'drawing') return { kind: 'none', said: seen.sketch ? INK_HINT : 'Draw the sides and the top: a box in one go, or line by line.' };
  if (read.kind === 'square') {
    if (!drawing.corners?.[read.at]) return { kind: 'none', said: 'That corner is square already.' };
    return withCorners(drawing, { ...drawing.corners, [read.at]: undefined }, [read.at], 'Square corner');
  }
  const offer = o.corners?.(drawing) ?? null, blocked = offer?.blocked(read.at), size = offer?.size(read.r) ?? null;
  if (size === null) return { kind: 'none', said: 'Corners are drawn square here.' };
  if (blocked) return { kind: 'none', said: `The ${NAMES[read.at]} corner stays square: ${blocked}` };
  return withCorners(drawing, { ...drawing.corners, curve: offer!.curve, r: size, [read.at]: true }, [read.at], `Curved corners ${fmt(size)} cm`);
}

function withCorners(drawing: SketchDrawing, corners: PieceCorners, changed: CarcassCorner[], said: string): InkMeaning {
  const { corners: _old, ...rest } = drawing;
  const next = CARCASS_CORNERS.some(at => corners[at]) ? { ...rest, corners } : rest;
  return { kind: 'drawing', drawing: next, said, made: { panels: [], corners: changed } };
}

/** Doors drawn as a joiner draws them in a space: the swing lines' V (its point on the hinge side), a slant, or a second
 * slant over a door (an X: two doors); a closed diamond is two doors too. */
function doorOf(shape: InkShape, slants: readonly InkRun[], seen: Recognition): InkMeaning | null {
  const cx = (shape.box.x0 + shape.box.x1) / 2, cy = (shape.box.y0 + shape.box.y1) / 2;
  const space = seen.cells.find(c => cx > c.rect.x0 && cx < c.rect.x1 && cy > c.rect.y0 && cy < c.rect.y1);
  if (!space) return null;
  const middle = (space.rect.x0 + space.rect.x1) / 2;
  if (shape.closed || slants.length >= 3) return { kind: 'front', rect: space.rect, cell: { front: 'pair', hinge: undefined }, said: 'Two doors' };
  if (slants.length === 2 && shape.bends[0]) {
    const point = shape.bends[0].corner, hinge = point.x < middle ? 'left' : 'right';
    return { kind: 'front', rect: space.rect, cell: { front: 'door', hinge }, said: `Door, hinged ${hinge}` };
  }
  if (space.cell.front === 'door') return { kind: 'front', rect: space.rect, cell: { front: 'pair', hinge: undefined }, said: 'Two doors' };
  return { kind: 'front', rect: space.rect, cell: { front: 'door' }, said: 'Door' };
}

/** A scratch-out: the board whose line runs through it, else a curved corner under it, else the doors of the space it is in. */
function erase(shape: InkShape, drawing: SketchDrawing, seen: Recognition, o: InkOptions): InkMeaning {
  const t = boardOf(drawing), b = shape.box, cx = (b.x0 + b.x1) / 2, cy = (b.y0 + b.y1) / 2;
  const through = drawing.panels.map(p => {
    const [across, along, half] = p.axis === 'v' ? [cx, cy, (b.x1 - b.x0) / 2] : [cy, cx, (b.y1 - b.y0) / 2];
    const off = Math.abs(across - p.at);
    return { p, off, hit: off <= half + t / 2 + o.tolerance && along >= p.from - o.tolerance && along <= p.to + o.tolerance };
  }).filter(x => x.hit).sort((x, y) => x.off - y.off)[0];
  // A curved corner first: its curve lies over the ends of the boards it joins.
  const f = inkFrame(drawing, seen), r = drawing.corners?.r ?? 0;
  const corner = f ? CARCASS_CORNERS.find(at => {
    if (!drawing.corners?.[at]) return false;
    const k = frameCorner(f, at);
    return Math.hypot(cx - k.x, cy - k.y) <= r + o.reach;
  }) : undefined;
  if (corner) return withCorners(drawing, { ...drawing.corners, [corner]: undefined }, [corner], 'Square corner');
  if (through) {
    const next = removePanel(drawing, through.p.id), role = seen.roles.get(through.p.id);
    return { kind: 'drawing', drawing: next, said: `${ROLE_SAID[role ?? ''] ?? (through.p.axis === 'h' ? 'Shelf' : 'Upright')} taken out`, made: { panels: [], corners: [] } };
  }
  const space = seen.cells.find(c => cx > c.rect.x0 && cx < c.rect.x1 && cy > c.rect.y0 && cy < c.rect.y1);
  if (space && space.cell.front !== 'open') return { kind: 'front', rect: space.rect, cell: { front: 'open' }, said: 'Doors taken off' };
  return { kind: 'none', said: 'Nothing there to scratch out.' };
}
