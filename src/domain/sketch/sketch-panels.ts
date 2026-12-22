import type { PieceCorners } from '../wardrobe/shape/piece-corners';
import { resolveAlignment, type AlignTarget } from '../geometry/alignment';
import { DEFAULT_PLINTH_CM } from '../wardrobe/carcass';
import type { CableBoard } from '../wardrobe/cable-hole';
import { SKETCH_BOARD, mm, type SketchCell, type SketchRect } from './sketch';

/**
 * A drawing as a person makes it: boards drawn one by one on a blank sheet, as on paper. Drag up
 * or down for an upright, sideways for a shelf; each board lands on whole millimetres, its ends on the boards it
 * meets, and drawn inside a space it reaches across it. What closes and fills each space is a mark at a point inside
 * it, so it stays with that space while boards come and go. sketch-recognize.ts reads the drawing as a carcass.
 *
 * Centimetres in a front view: x to the right, y up. Where the piece stands is the room's business, not the drawing's. A board's `at` is its centre line;
 * `from` and `to` are its ends along its length. Plain data.
 */
export interface SketchPanel {
  readonly id: string;
  /** Upright (`v`) or across (`h`). */
  readonly axis: 'v' | 'h';
  readonly at: number;
  readonly from: number;
  readonly to: number;
}

/** What a space holds and how it closes, set at a point inside it. Later marks in the same space win, field by field. */
export interface SketchMark extends Partial<SketchCell> {
  readonly x: number;
  readonly y: number;
}

/** A stretch of the drawing with no base board, between the faces of two uprights. */
export interface FloorGap { readonly from: number; readonly to: number }

export interface SketchDrawing {
  readonly version: 1;
  /** Depth of the piece. */
  readonly d: number;
  /** Board thickness (cm) for this drawing's carcass/boards; defaults to SKETCH_BOARD. */
  readonly boardThickness?: number | undefined;
  /** Plinth height (cm) of the piece drawn; defaults to the platform's plinth (DEFAULT_PLINTH_CM). */
  readonly plinthHeight?: number | undefined;
  readonly panels: readonly SketchPanel[];
  readonly marks: readonly SketchMark[];
  readonly fronts?: { readonly style?: string | undefined; readonly overlay?: string | undefined } | undefined;
  /** The storage piece preset the drawing is a piece of: set by dropping a storage template, kept by every edit, and gone
   * when a template without one is dropped or the last board is removed (a fresh drawing is a wardrobe again). */
  readonly preset?: string | undefined;
  /** Where the base board is left out: stretches across the drawing, each a section open to the floor (SketchCell.floor),
   * kept by every edit of the boards (sketch-recognize.ts tidyFrame). */
  readonly floorGaps?: readonly FloorGap[] | undefined;
  /** Its sections' cable holes (SketchCell.cable), each where it stands across the drawing: kept by every edit of the boards,
   * and had by the section that is then there. */
  readonly cables?: readonly { readonly x: number; readonly in: CableBoard }[] | undefined;
  /** The frame's rounded corners (Sketch.corners), kept by every edit of the boards. */
  readonly corners?: PieceCorners | undefined;
}

export const T = SKETCH_BOARD;
export const boardOf = (d: Pick<SketchDrawing, 'boardThickness'>): number => d.boardThickness ?? SKETCH_BOARD;
export const plinthOfDrawing = (d: Pick<SketchDrawing, 'plinthHeight'>): number => d.plinthHeight ?? DEFAULT_PLINTH_CM;
/** The base board stands on the plinth (domain/wardrobe/plinth-values.ts): its centre line above the bottom of the sides. */
export const baseLine = (t = T, plinth = DEFAULT_PLINTH_CM) => plinth + t / 2;
export const emptyDrawing = (d = 60, boardThickness?: number, plinthHeight?: number): SketchDrawing => ({
  version: 1, d, ...(boardThickness !== undefined ? { boardThickness } : {}), ...(plinthHeight !== undefined ? { plinthHeight } : {}),
  panels: [], marks: [],
});
/** Where the piece's bottom is: the lowest end of its uprights (0 before any is drawn). */
export const drawingBottom = (drawing: SketchDrawing) => {
  const ends = drawing.panels.filter(p => p.axis === 'v').map(p => p.from);
  return ends.length ? Math.min(...ends) : 0;
};

const covers = (p: SketchPanel, v: number, slack = 0) => v >= p.from - slack && v <= p.to + slack;
let counter = 0;
export const panelId = () => 'p' + Date.now().toString(36) + (counter++).toString(36);

/** A guide drawn while a board snaps: a dashed line through `v` on an axis, between two points along it. */
export interface SketchGuide { readonly axis: 'v' | 'h'; readonly v: number; readonly from: number; readonly to: number; readonly label: string }

export type SketchDrag =
  | { readonly kind: 'tap'; readonly x: number; readonly y: number }
  | { readonly kind: 'panel'; readonly panel: SketchPanel; readonly guides: readonly SketchGuide[]; readonly problem?: string | undefined };

/**
 * What a drag from `a` to `b` draws: a tap, or a board along the drag's main direction (up or down an upright, across a
 * shelf), snapped. A crooked stroke is still a board: nothing a person draws is read as anything else. `tolerance` is how
 * far, in centimetres at the view's zoom, a board's place and ends catch a line.
 */
export function readDrag(drawing: SketchDrawing, a: { x: number; y: number }, b: { x: number; y: number }, tolerance: number): SketchDrag {
  const dx = b.x - a.x, dy = b.y - a.y;
  if (Math.hypot(dx, dy) <= tolerance * 1.5) return { kind: 'tap', x: b.x, y: b.y };
  return Math.abs(dy) >= Math.abs(dx)
    ? snapPanel(drawing, 'v', (a.x + b.x) / 2, Math.min(a.y, b.y), Math.max(a.y, b.y), tolerance)
    : snapPanel(drawing, 'h', (a.y + b.y) / 2, Math.min(a.x, b.x), Math.max(a.x, b.x), tolerance);
}

/** A board on `axis` through `raw`, from `lo` to `hi` along it, snapped: its line to the boards' lines, the middle
 * between two neighbours and whole millimetres; its ends to the faces and ends of the boards it meets, and
 * across the whole space when drawn inside one. */
export function snapPanel(drawing: SketchDrawing, axis: 'v' | 'h', raw: number, lo: number, hi: number, tolerance: number): SketchDrag & { kind: 'panel' } {
  const t = boardOf(drawing);
  const same = drawing.panels.filter(p => p.axis === axis), across = drawing.panels.filter(p => p.axis !== axis);
  const guides: SketchGuide[] = [];
  // Its line: another board's line, the middle between the two boards either side, or the end of a board across
  // (a side under the end of a top).
  const lines: AlignTarget<string>[] = same.filter(p => p.to >= lo - tolerance && p.from <= hi + tolerance).map(p => ({ v: p.at, label: 'line', kind: 'line' }));
  for (const p of same) lines.push({ v: p.at, label: 'line', kind: 'line', penalty: tolerance / 2 });
  for (const p of across) lines.push({ v: p.from + t / 2, label: 'end', kind: 'end' }, { v: p.to - t / 2, label: 'end', kind: 'end' });
  if (axis === 'h' && same.length + across.length) lines.push({ v: drawingBottom(drawing) + baseLine(t, plinthOfDrawing(drawing)), label: 'base', kind: 'base' });
  const left = neighbour(same, raw, (lo + hi) / 2, -1, t), right = neighbour(same, raw, (lo + hi) / 2, 1, t);
  if (left && right) lines.push({ v: (left.at + right.at) / 2, label: 'middle', kind: 'middle' });
  const caught = resolveAlignment(raw, lines, { tolerance });
  const at = mm(caught ? caught.v : raw);
  if (caught) guides.push({ axis, v: at, from: Math.min(lo, ...same.filter(p => Math.abs(p.at - at) < 1e-6).map(p => p.from)), to: Math.max(hi, ...same.filter(p => Math.abs(p.at - at) < 1e-6).map(p => p.to)), label: caught.label });
  // Its ends: drawn across most of a space (between two boards across), an end that stops inside it reaches the face it
  // was heading for, whatever the other end does (one started over a side still meets the far one); any other end
  // catches the nearest face or board end.
  const crossing = across.filter(p => covers(p, at, t / 2));
  const below = crossing.filter(p => p.at < lo + t / 2 + tolerance).sort((x, y) => y.at - x.at)[0];
  const above = crossing.filter(p => p.at > hi - t / 2 - tolerance).sort((x, y) => x.at - y.at)[0];
  const long = !!below && !!above && hi - lo >= .35 * (above.at - below.at - t);
  const from = mm(long && lo > below!.at + t / 2 - tolerance ? below!.at + t / 2 : endSnap(lo, crossing, same, tolerance, t));
  const to = mm(long && hi < above!.at - t / 2 + tolerance ? above!.at - t / 2 : endSnap(hi, crossing, same, tolerance, t));
  const panel: SketchPanel = { id: panelId(), axis, at, from, to };
  const clash = same.find(p => Math.abs(p.at - at) < t - 1e-6 && p.from < to - 1e-6 && from < p.to - 1e-6);
  return { kind: 'panel', panel, guides, ...(clash ? { problem: 'There is a board there already.' } : to - from < t ? { problem: 'Too short for a board.' } : {}) };
}

/** The nearest board on the same axis to one side of `v` (-1 before, 1 after) that overlaps `along`. */
function neighbour(same: readonly SketchPanel[], v: number, along: number, side: -1 | 1, t = T) {
  return same.filter(p => (p.at - v) * side > t && covers(p, along)).sort((a, b) => Math.abs(a.at - v) - Math.abs(b.at - v))[0];
}

/** An end of a board, caught by a face of a board across it or the end of a board along it. */
function endSnap(v: number, crossing: readonly SketchPanel[], same: readonly SketchPanel[], tolerance: number, t = T): number {
  const ends: AlignTarget[] = [];
  for (const p of crossing) ends.push({ v: p.at - t / 2, label: 'face' }, { v: p.at + t / 2, label: 'face' });
  for (const p of same) ends.push({ v: p.from, label: 'end', penalty: tolerance / 3 }, { v: p.to, label: 'end', penalty: tolerance / 3 });
  return resolveAlignment(v, ends, { tolerance })?.v ?? v;
}

/** The drawing with a board added (an edit refused says why). */
export function addPanel(drawing: SketchDrawing, drag: SketchDrag & { kind: 'panel' }): { ok: true; drawing: SketchDrawing } | { ok: false; message: string } {
  if (drag.problem) return { ok: false, message: drag.problem };
  return { ok: true, drawing: { ...drawing, panels: [...drawing.panels, drag.panel] } };
}

export function removePanel(drawing: SketchDrawing, id: string): SketchDrawing {
  const panels = drawing.panels.filter(p => p.id !== id);
  // Nothing left: the frame is blank paper again, a piece of no preset, square corners, a whole base and no cable hole.
  if (panels.length || drawing.preset === undefined && !drawing.corners && !drawing.floorGaps && !drawing.cables) return { ...drawing, panels };
  const { preset: _preset, corners: _corners, floorGaps: _gaps, cables: _cables, ...rest } = drawing;
  return { ...rest, panels };
}

/** The board nearest a point, within `reach` of it (its thickness counts). */
export function panelNear(drawing: SketchDrawing, x: number, y: number, reach: number): SketchPanel | undefined {
  let best: SketchPanel | undefined, gap = reach + boardOf(drawing) / 2;
  for (const p of drawing.panels) {
    const [across, along] = p.axis === 'v' ? [x, y] : [y, x];
    if (!covers(p, along, reach)) continue;
    const d = Math.abs(across - p.at);
    if (d <= gap) { best = p; gap = d; }
  }
  return best;
}

/**
 * A board moved across its length to `at`: the boards whose ends rest on it follow (a side moved stretches the top and
 * shelves on it), so the drawing stays joined. Its line catches the other boards' lines and whole millimetres.
 */
export function movePanel(drawing: SketchDrawing, id: string, raw: number, tolerance: number): { drawing: SketchDrawing; guide: SketchGuide | null } {
  const moving = drawing.panels.find(p => p.id === id), t = boardOf(drawing);
  if (!moving) return { drawing, guide: null };
  const lines = drawing.panels.filter(p => p.axis === moving.axis && p.id !== id).map(p => ({ v: p.at, label: 'line' }));
  const caught = resolveAlignment(raw, lines, { tolerance }), at = mm(caught ? caught.v : raw), shift = at - moving.at;
  const panels = drawing.panels.map(p => {
    if (p.id === id) return { ...p, at };
    if (p.axis === moving.axis || !covers(moving, p.at, t / 2 + 1e-3)) return p;
    // An end resting on a face (or reaching the far face, as a top over the sides or a flush L-corner) moves with the board.
    const touches = (v: number) => [moving.at - t / 2, moving.at + t / 2].some(f => Math.abs(v - f) < 1e-3);
    return { ...p, from: touches(p.from) ? mm(p.from + shift) : p.from, to: touches(p.to) ? mm(p.to + shift) : p.to };
  });
  if (panels.some(p => p.to - p.from < t - 1e-6)) return { drawing, guide: null };
  return { drawing: { ...drawing, panels }, guide: caught ? { axis: moving.axis, v: at, from: moving.from, to: moving.to, label: 'line' } : null };
}

/** Which end of a board is within `reach` of a point, if either: the handles a picked board is lengthened by. */
export function panelEndNear(p: SketchPanel, x: number, y: number, reach: number, t = T): 'from' | 'to' | undefined {
  const [across, along] = p.axis === 'v' ? [x, y] : [y, x];
  if (Math.abs(across - p.at) > reach + t / 2) return undefined;
  const dFrom = Math.abs(along - p.from), dTo = Math.abs(along - p.to);
  return Math.min(dFrom, dTo) > reach ? undefined : dFrom <= dTo ? 'from' : 'to';
}

/** Whether a board's end is free: not resting on a face of a board across it, nor meeting a board in line with it. */
export function endIsFree(drawing: SketchDrawing, p: SketchPanel, end: 'from' | 'to'): boolean {
  const v = p[end], t = boardOf(drawing), at = (a: number, b: number) => Math.abs(a - b) < 1e-3;
  return !drawing.panels.some(o => o.id !== p.id && (o.axis !== p.axis
    ? covers(o, p.at, t / 2) && (at(o.at - t / 2, v) || at(o.at + t / 2, v))
    : at(o.at, p.at) && (at(o.from, v) || at(o.to, v))));
}

/** Every free board end within `reach` of a point. A drag from one along its board lengthens or shortens it (the way a
 * board that stops short is put right); a drag across it, or from a joined end, draws a new board. */
export function endsNear(drawing: SketchDrawing, x: number, y: number, reach: number): { id: string; axis: 'v' | 'h'; end: 'from' | 'to' }[] {
  const t = boardOf(drawing);
  return drawing.panels.flatMap(p => { const end = panelEndNear(p, x, y, reach, t); return end && endIsFree(drawing, p, end) ? [{ id: p.id, axis: p.axis, end }] : []; });
}

/**
 * A board made longer or shorter by one end, dragged to `raw` along it: the end catches the faces of the boards across it
 * and the ends of the boards along it, as when it was drawn. It keeps at least a board's thickness and never runs into a
 * board in line with it; a drag that would is held where it last fitted.
 */
export function stretchPanel(drawing: SketchDrawing, id: string, end: 'from' | 'to', raw: number, tolerance: number): { drawing: SketchDrawing; guide: SketchGuide | null } {
  const p = drawing.panels.find(x => x.id === id), t = boardOf(drawing);
  if (!p) return { drawing, guide: null };
  const others = drawing.panels.filter(o => o.id !== id);
  const same = others.filter(o => o.axis === p.axis);
  const ends: AlignTarget[] = [];
  for (const o of others) {
    if (o.axis === p.axis) { ends.push({ v: o.from, label: 'end', penalty: tolerance / 3 }, { v: o.to, label: 'end', penalty: tolerance / 3 }); continue; }
    if (!covers(o, p.at, t / 2 + tolerance)) continue;
    const direct = covers(o, p.at, t / 2 + 1e-3), base = direct ? 0 : tolerance / 3;
    // When a perpendicular board ends at this board's face (an L-corner), prefer the flush outer face over a notched inner face.
    const cornerEnd = Math.abs(o.to - (p.at - t / 2)) < .2 || Math.abs(o.from - (p.at + t / 2)) < .2;
    const innerFace = end === 'to' ? o.at - t / 2 : o.at + t / 2, outerFace = end === 'to' ? o.at + t / 2 : o.at - t / 2;
    ends.push({ v: outerFace, label: 'face', penalty: base }, { v: innerFace, label: 'face', penalty: base + (cornerEnd ? tolerance / 2 : 0) });
  }
  const v = mm(resolveAlignment(raw, ends, { tolerance })?.v ?? raw);
  const from = end === 'from' ? Math.min(v, p.to - t) : p.from, to = end === 'to' ? Math.max(v, p.from + t) : p.to;
  if (same.some(o => Math.abs(o.at - p.at) < t - 1e-6 && o.from < to - 1e-6 && from < o.to - 1e-6)) return { drawing, guide: null };
  const panels = drawing.panels.map(x => x.id === id ? { ...x, from: mm(from), to: mm(to) } : x);
  const caught = Math.abs(v - raw) > 1e-6 && Math.abs((end === 'from' ? from : to) - v) < 1e-6;
  return { drawing: { ...drawing, panels }, guide: caught ? { axis: p.axis === 'v' ? 'h' : 'v', v, from: p.at - 6, to: p.at + 6, label: 'end' } : null };
}

/** A space's front and contents set: the marks already in it go, one mark at its middle holds what it has now. */
export function markSpace(drawing: SketchDrawing, rect: SketchRect, cell: Partial<SketchCell>): SketchDrawing {
  const inside = (m: SketchMark) => m.x > rect.x0 && m.x < rect.x1 && m.y > rect.y0 && m.y < rect.y1;
  const merged = Object.assign({}, ...drawing.marks.filter(inside).map(({ x: _x, y: _y, ...rest }) => rest), cell) as Partial<SketchCell>;
  const clean = Object.fromEntries(Object.entries(merged).filter(([, v]) => v !== undefined));
  return { ...drawing, marks: [...drawing.marks.filter(m => !inside(m)), { x: mm((rect.x0 + rect.x1) / 2), y: mm((rect.y0 + rect.y1) / 2), ...clean }] };
}

/** How a space closes, as a mark says it. */
export type SketchDoor = Pick<Partial<SketchCell>, 'front' | 'hinge' | 'glass' | 'shared' | 'hung'>;

/** A bay's front (doors) set over `rect` without disturbing any sub-room fills inside it. */
export function markFront(drawing: SketchDrawing, rect: SketchRect, patch: SketchDoor): SketchDrawing {
  const inside = (m: SketchMark) => m.x > rect.x0 && m.x < rect.x1 && m.y > rect.y0 && m.y < rect.y1;
  const kept: SketchMark[] = [];
  let prev: SketchDoor = {};
  for (const m of drawing.marks) {
    if (!inside(m)) { kept.push(m); continue; }
    const { front, hinge, glass, shared, hung, ...rest } = m;
    if (front !== undefined) prev = { ...prev, front, shared, hung, ...(front === 'open' ? { hinge: undefined, glass: undefined } : {}) };
    if (hinge !== undefined) prev = { ...prev, hinge };
    if (glass !== undefined) prev = { ...prev, glass };
    if (Object.keys(rest).length > 2) kept.push(rest as SketchMark);
  }
  const merged = { ...prev, ...patch };
  const clean = Object.fromEntries(Object.entries(merged).filter(([, v]) => v !== undefined));
  return { ...drawing, marks: [...kept, { x: mm((rect.x0 + rect.x1) / 2), y: mm((rect.y0 + rect.y1) / 2), ...clean }] };
}

/** The clear gaps either side of a board, to the nearest board on each side that it faces (under the lowest shelf, the
 * bottom of the sides):
 * what a tape reads between the faces. `null` where nothing faces it. */
export function panelGaps(drawing: SketchDrawing, id: string): { before: number | null; after: number | null } {
  const p = drawing.panels.find(x => x.id === id), t = boardOf(drawing);
  if (!p) return { before: null, after: null };
  const mid = (p.from + p.to) / 2, same = drawing.panels.filter(o => o.axis === p.axis && o.id !== id && mid >= o.from - .5 && mid <= o.to + .5);
  const before = same.filter(o => o.at < p.at).sort((x, y) => y.at - x.at)[0], after = same.filter(o => o.at > p.at).sort((x, y) => x.at - y.at)[0];
  // Under the lowest board across: the bottom of the sides.
  const sides = drawing.panels.some(o => o.axis === 'v');
  return {
    before: before ? mm(p.at - before.at - t) : p.axis === 'h' && sides ? mm(p.at - t / 2 - drawingBottom(drawing)) : null,
    after: after ? mm(after.at - p.at - t) : null,
  };
}

/** A board moved so the clear gap on one side reads `value`. */
export function setPanelGap(drawing: SketchDrawing, id: string, side: 'before' | 'after', value: number): SketchDrawing {
  const p = drawing.panels.find(x => x.id === id), gaps = panelGaps(drawing, id), now = gaps[side];
  if (!p || now === null || !Number.isFinite(value) || value < 0) return drawing;
  return movePanel(drawing, id, p.at + (side === 'before' ? value - now : now - value), 0).drawing;
}
