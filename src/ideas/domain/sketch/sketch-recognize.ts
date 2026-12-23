import { fillRoom, footCells, layoutSketch, sketchInterior } from '../../../furniture/domain/sketch/sketch-layout';
import type { FrontOverlay, FrontStyle } from '../../../design/domain/wardrobe/front-settings';
import { MIN_WARDROBE_WIDTH } from '../../../design/domain/wardrobe/cabinet-limits';
import { horizontalDividerUnderside } from '../../../furniture/domain/wardrobe/carcass';
import { EMPTY_CELL, SKETCH_VERSION, isSplit, mm, type Sketch, type SketchBoard, type SketchCell, type SketchNode, type SketchPath, type SketchRect, type SketchRoom } from '../../../design/domain/sketch/sketch';
import { cellOf, frontOf, roomFor } from './sketch-marks';
import { needsFloorBoard } from '../../../furniture/domain/wardrobe/open-floor';
import { T, baseLine, boardOf, panelId, plinthOfDrawing, type FloorGap, type SketchDrawing, type SketchMark, type SketchPanel } from './sketch-panels';
import { resolveCellBoards, tidyInteriorCorners, type CellBoardsResult, type InnerBoard } from './sketch-boards';

/**
 * A drawing read as a piece of furniture: the outermost uprights are its sides, the highest board across them its top, a board at plinth height its base, and
 * every board between them splits the space it crosses — or, when it forms a connected partial layout (an L-corner, a
 * bridge, a partial shelf or upright), stands inside its space and divides its open rooms. The result is the sketch tree
 * (sketch.ts) the design is built from. Boards that float unheld, overlap, or stand outside the piece are named, so the
 * sheet can show them.
 */
export type PanelRole = 'side' | 'top' | 'base' | 'inner' | 'loose' | 'outside';

export interface RecognizedCell {
  readonly path: SketchPath;
  /** The BSP leaf path this room belongs to when a leaf contains partial boards; absent for a plain BSP cell. */
  readonly parent?: SketchPath | undefined;
  /** The outer BSP leaf rectangle in world coordinates when this is a sub-room (doors cover the whole leaf). */
  readonly leafRect?: SketchRect | undefined;
  readonly cell: SketchCell;
  readonly rect: SketchRect;
  /** The room its fills are set out in (sketch-layout.ts fillRoom): the space, less what a rounded corner over it takes. */
  readonly room: SketchRect;
}
export interface Recognition {
  /** The piece, once there are two sides and a top. */
  readonly sketch: Sketch | null;
  /** Its outer box in the room's front view. */
  readonly box: SketchRect | null;
  readonly roles: ReadonlyMap<string, PanelRole>;
  /** Each space in the room's front view, with what it holds and how it closes. */
  readonly cells: readonly RecognizedCell[];
  /** Why the drawing is not a piece yet, or a board that does not fit in it. */
  readonly problems: readonly { readonly panel?: string; readonly message: string }[];
}

const E = .15;
/** How far below the top an upright may stop and still be read as a side reaching up to it (tidied up to it). */
const TOP_REACH = 5;
/** How far short of a side a top or a base may stop and still be read as reaching it (drawn out to it when tidied):
 * a stroke by hand ends a few centimetres off. */
const SIDE_REACH = 8;
/** Whether a board across reaches an upright: over it, to its face, or a hand's slip short of it. */
const across = (p: SketchPanel, u: SketchPanel, t = T) => p.axis === 'h' && p.from <= u.at + t / 2 + SIDE_REACH && p.to >= u.at - t / 2 - SIDE_REACH;
const STOPS_SHORT = 'This board stops short: drag its end to the board it meets.';

/** The frame a drawing makes, read as people draw a box: the highest board across two uprights that reach up to it is
 * the top, the outermost uprights under it the sides (of any length: a low piece has short ones), and the lowest board across them the base when the sides end near it (a box drawn as a #, ends sticking
 * out). The piece's bottom is a plinth under the base, or else where the sides end. */
export interface SketchFrame { readonly left: SketchPanel; readonly right: SketchPanel; readonly top: SketchPanel; readonly base?: SketchPanel; readonly y0: number }

export function frameOf(drawing: SketchDrawing): SketchFrame | { readonly message: string } {
  const t = boardOf(drawing), baseY = baseLine(t, plinthOfDrawing(drawing));
  const uprights = drawing.panels.filter(p => p.axis === 'v').sort((a, b) => a.at - b.at);
  if (uprights.length < 2) return { message: 'Draw the two sides: drag up or down.' };
  // The top: the highest board across that reaches (over, between or past) two uprights standing up to it and hanging
  // mostly below it (a line across their feet is not a top). Those uprights' outermost pair are the sides; an upright
  // elsewhere is not part of the piece.
  const under = (top: SketchPanel) => uprights.filter(u => across(top, u, t)
    && u.from < top.at - t && u.to >= top.at - t / 2 - TOP_REACH && (u.from + u.to) / 2 < top.at);
  const framed = drawing.panels.filter(p => p.axis === 'h').sort((a, b) => b.at - a.at)
    .map(top => ({ top, sides: under(top) })).find(f => f.sides.length >= 2);
  if (!framed) return { message: 'Draw the top: drag sideways across both sides.' };
  const { top } = framed, left = framed.sides[0]!, right = framed.sides.at(-1)!;
  if (right.at - left.at + t < MIN_WARDROBE_WIDTH) return { message: `The sides are too close: a piece is at least ${MIN_WARDROBE_WIDTH} cm wide.` };
  const reaches = (p: SketchPanel) => across(p, left, t) && across(p, right, t);
  // The base: the lowest board across, when a side ends no further below it than a plinth and a little.
  const lowest = drawing.panels.filter(p => reaches(p) && p !== top && p.at < top.at - t).sort((a, b) => a.at - b.at)[0];
  const base = lowest && Math.min(lowest.at - left.from, lowest.at - right.from) <= baseY + 7 ? lowest : undefined;
  return { left, right, top, ...(base ? { base } : {}), y0: base ? mm(base.at - baseY) : Math.min(left.from, right.from) };
}

/** Whether a section from `x0` to `x1` is one the base is left out of: most of it was, so a section made wider, narrower or
 * two by an upright stays open, and one joined with a wider one takes its floor board. */
const isGap = (gaps: readonly FloorGap[] | undefined, x0: number, x1: number) =>
  (gaps ?? []).reduce((sum, g) => sum + Math.max(0, Math.min(x1, g.to) - Math.max(x0, g.from)), 0) > (x1 - x0) / 2;
/** Whether a space can be open to the floor: nothing in it stands on a floor board, and no door closes on one. */
const takesOpenFloor = (cell: SketchCell) => cell.front === 'open' && (cell.fill === 'empty' || cell.fill === 'rail'
  || cell.fill === 'fittings' && (cell.items ?? []).every(it => it.y > E || !needsFloorBoard(it.k))
    && (cell.boards ?? []).every(b => b.orientation === 'horizontal' || (b.y0 ?? 0) > E) && (cell.rooms ?? []).every(r => r.rect.y0 > E || r.fill === 'empty'));

/**
 * The frame drawn tidy, as it will be built: the sides from the piece's bottom up under the top, the top over the sides,
 * the base between them (and the sides down to a plinth under it), and the boards inside trimmed where they run through a side, the top or the base. The same
 * drawing when nothing changes. Applied to every edit, so a rough box (ends past each other, a side a little short)
 * becomes the box it means.
 */
export function tidyFrame(drawing: SketchDrawing): SketchDrawing {
  const f = frameOf(drawing), t = boardOf(drawing);
  if ('message' in f) return drawing;
  const { left, right, top, base, y0 } = f, inL = left.at + t / 2, inR = right.at - t / 2, floor = y0 + baseLine(t, plinthOfDrawing(drawing)) + t / 2, roof = top.at - t / 2;
  let changed = false;
  const set = (p: SketchPanel, from: number, to: number): SketchPanel => {
    const next = { ...p, from: mm(from), to: mm(to) };
    if (next.from !== p.from || next.to !== p.to) changed = true;
    return next;
  };
  const panels = drawing.panels.map(p => {
    // The sides up under the top, and down to the plinth once a base sets it (until then where each ends is how the base
    // will be read); never cut from under another board on them, above the top or below the base.
    if (p === left || p === right) {
      const holds = (q: SketchPanel, beyond: (q: SketchPanel) => boolean) => q !== top && q !== base && across(q, p, t) && beyond(q);
      const up = drawing.panels.some(q => holds(q, q => q.at > top.at)) ? Math.max(p.to, roof) : roof;
      const down = !base ? p.from : drawing.panels.some(q => holds(q, q => q.at < base.at)) ? Math.min(p.from, y0) : y0;
      return set(p, down, up);
    }
    if (p === top) return set(p, left.at - t / 2, right.at + t / 2);
    if (p === base) return set(p, inL, inR);
    // Inside the box: trimmed at the frame's inner faces.
    if (p.axis === 'h' && p.at > floor && p.at < roof && p.to > inL && p.from < inR) return set(p, Math.max(p.from, inL), Math.min(p.to, inR));
    if (p.axis === 'v' && p.at > inL && p.at < inR && p.to > floor && p.from < roof) return set(p, Math.max(p.from, base ? floor : p.from), Math.min(p.to, roof));
    return p;
  });
  const frameIds = new Set([left.id, right.id, top.id, ...(base ? [base.id] : [])]);
  const tidied = tidyInteriorCorners(panels, frameIds, t);
  if (tidied.some((p, k) => p.from !== panels[k]!.from || p.to !== panels[k]!.to)) changed = true;
  // The base's gaps go with the sections they are in, as the uprights now part them.
  const gaps = drawing.floorGaps && gapsBetween(drawing.floorGaps, tidied.filter(p => p.axis === 'v' && p.at > inL && p.at < inR && p.from <= floor + E && p.to >= roof - E).map(p => p.at), inL, inR, t);
  if (gaps && JSON.stringify(gaps) !== JSON.stringify(drawing.floorGaps)) changed = true;
  return changed ? { ...drawing, panels: tidied, ...(drawing.floorGaps ? { floorGaps: gaps } : {}) } : drawing;
}

/** The gaps as the sections between the uprights `at` now are. */
function gapsBetween(gaps: readonly FloorGap[], at: readonly number[], inL: number, inR: number, t: number): readonly FloorGap[] | undefined {
  const lines = [...at].sort((a, b) => a - b), next = [inL, ...lines.map(x => mm(x + t / 2))].map((from, i) => ({ from: mm(from), to: mm(lines[i] === undefined ? inR : lines[i]! - t / 2) }))
    .filter(b => isGap(gaps, b.from, b.to));
  return next.length ? next : undefined;
}

export function recognize(drawing: SketchDrawing): Recognition {
  const found: Findings = { roles: new Map(), problems: [] }, { roles, problems } = found, frame = frameOf(drawing);
  if ('message' in frame) return { sketch: null, box: null, roles, cells: [], problems: [{ message: frame.message }] };
  const piece = framedPiece(drawing, frame), { t, plinth, bare, box } = piece;
  roles.set(frame.left.id, 'side'); roles.set(frame.right.id, 'side'); roles.set(frame.top.id, 'top');
  if (frame.base) roles.set(frame.base.id, 'base');
  const inner = boardsInside(drawing, piece, found), { W, H } = sketchInterior(bare, t, plinth);
  const split: Splitting = { t, used: new Set(), leafBoards: new Map(), failed: new Map() }, tree = splitSpace({ x0: 0, x1: W, y0: 0, y1: H }, inner, '', split);
  judgeInner(inner, split, found);
  const spaces = filledSpaces(drawing, piece, tree, split.leafBoards);
  if (drawing.floorGaps) openFloors(drawing.floorGaps, piece, spaces);
  return { sketch: { ...bare, root: spaces.root, ...keptOf(drawing) }, box: { x0: mm(box.x0), x1: mm(box.x1), y0: mm(box.y0), y1: mm(box.y1) }, roles, cells: spaces.cells, problems };
}

/** What is found out about a drawing's boards: added to as they are read. */
interface Findings { readonly roles: Map<string, PanelRole>; readonly problems: { panel?: string; message: string }[] }
/** The piece a frame makes, with nothing in it yet (`bare`): its outer box in the room's front view, and where its clear
 * interior begins there, from the inside of the left side (`ox`) and the top of the base board (`oy`). */
interface FramedPiece {
  readonly frame: SketchFrame;
  readonly t: number;
  readonly plinth: number;
  readonly bare: Sketch;
  readonly box: SketchRect;
  readonly ox: number;
  readonly oy: number;
}
function framedPiece(drawing: SketchDrawing, frame: SketchFrame): FramedPiece {
  const { left, right, top, y0 } = frame, t = boardOf(drawing), plinth = plinthOfDrawing(drawing);
  const x0 = left.at - t / 2, x1 = right.at + t / 2, h = mm(top.at + t / 2 - y0), w = mm(x1 - x0);
  return { frame, t, plinth, bare: { version: SKETCH_VERSION, w, h, d: drawing.d, root: EMPTY_CELL }, box: { x0, x1, y0, y1: top.at + t / 2 }, ox: x0 + t, oy: y0 + baseLine(t, plinth) + t / 2 };
}
/** A rectangle of the piece's interior, in the room's front view. */
const inWorld = (r: SketchRect, { ox, oy }: FramedPiece): SketchRect => ({ x0: mm(r.x0 + ox), x1: mm(r.x1 + ox), y0: mm(r.y0 + oy), y1: mm(r.y1 + oy) });

/** The boards that sit inside the frame, placed in its interior; the others are named for what they are. */
function boardsInside(drawing: SketchDrawing, piece: FramedPiece, { roles, problems }: Findings): InnerBoard[] {
  const inner: InnerBoard[] = [], { ox, oy } = piece;
  for (const p of drawing.panels) {
    if (roles.has(p.id)) continue;
    if (sitsInside(p, piece)) inner.push(p.axis === 'v' ? { panel: p, at: p.at - ox, from: p.from - oy, to: p.to - oy } : { panel: p, at: p.at - oy, from: p.from - ox, to: p.to - ox });
    // A board over the piece that does not sit inside it (one along the bottom stopping short of a side) only needs its
    // ends put right; one clear of the piece is another piece.
    else if (liesOver(p, piece)) { roles.set(p.id, 'loose'); problems.push({ panel: p.id, message: STOPS_SHORT }); }
    // Clear of the piece: left out of it, said once, and no reason not to build the piece.
    else roles.set(p.id, 'outside');
  }
  return inner;
}
/** Whether a board's line runs between the frame's boards, and it reaches in there. */
const sitsInside = (p: SketchPanel, { frame: { left, right, top }, t, oy }: FramedPiece) => p.axis === 'v'
  ? p.at > left.at + t / 2 && p.at < right.at - t / 2 && p.to > oy && p.from < top.at
  : p.at > oy && p.at < top.at - t / 2 && p.to > left.at && p.from < right.at;
/** Whether any of a board is within the piece's outer box. */
const liesOver = (p: SketchPanel, { frame: { top }, box: { x0, x1, y0 } }: FramedPiece) => p.axis === 'v'
  ? p.at > x0 && p.at < x1 && p.to > y0 && p.from < top.at
  : p.at >= y0 && p.at < top.at && p.to > x0 && p.from < x1;

/** The interior as it is split: the boards that have found their place in it, the partial boards that stand in a space, by
 * its path, and why a board has no place. */
interface Splitting {
  readonly t: number;
  readonly used: Set<string>;
  readonly leafBoards: Map<SketchPath, CellBoardsResult>;
  readonly failed: Map<string, string>;
}
/** The boards inside, split by split: a board that crosses the whole of a space splits it; any remaining connected
 * partial boards inside a leaf space stand in it and divide its open rooms. */
function splitSpace(rect: SketchRect, boards: readonly InnerBoard[], path: SketchPath, split: Splitting): SketchNode {
  const { t, used } = split, spans = (b: InnerBoard) => b.panel.axis === 'h'
    ? b.at > rect.y0 + t / 2 && b.at < rect.y1 - t / 2 && b.from <= rect.x0 + E && b.to >= rect.x1 - E
    : b.at > rect.x0 + t / 2 && b.at < rect.x1 - t / 2 && b.from <= rect.y0 + E && b.to >= rect.y1 - E;
  // Uprights first, so full-height ones make the bays.
  const by = boards.filter(b => b.panel.axis === 'v').find(spans) ?? boards.find(spans);
  if (!by) {
    if (boards.length) standIn(rect, boards, path, split);
    return EMPTY_CELL;
  }
  used.add(by.panel.id);
  const axis = by.panel.axis, at = mm(by.at), rest = boards.filter(b => b !== by);
  const [a, b] = axis === 'v' ? [{ ...rect, x1: at - t / 2 }, { ...rect, x0: at + t / 2 }] : [{ ...rect, y1: at - t / 2 }, { ...rect, y0: at + t / 2 }];
  return { axis, at, a: splitSpace(a, rest, path + 'a', split), b: splitSpace(b, rest, path + 'b', split) };
}
/** The partial boards of a space nothing crosses: those that stand in it, and why the others do not. */
function standIn(rect: SketchRect, boards: readonly InnerBoard[], path: SketchPath, { t, used, leafBoards, failed }: Splitting) {
  const res = resolveCellBoards(rect, boards, t);
  if (res.boards.length) leafBoards.set(path, res);
  for (const id of res.accepted) used.add(id);
  for (const p of res.problems) if (!failed.has(p.panel)) failed.set(p.panel, p.message);
}
/** What each board inside turned out to be: one that parts or furnishes a space, or a loose one, and why. */
function judgeInner(inner: readonly InnerBoard[], { used, failed }: Splitting, { roles, problems }: Findings) {
  for (const { panel: { id } } of inner) {
    const why = failed.get(id) || (used.has(id) ? undefined : STOPS_SHORT);
    roles.set(id, why ? 'loose' : 'inner');
    if (why) problems.push({ panel: id, message: why });
  }
}

/** The tree with each space filled in, and the spaces one by one. */
interface FilledSpaces { root: SketchNode; readonly cells: RecognizedCell[] }
/** A space of the tree, in the interior; and what the tree holds there, with the space (or its rooms) as recognized. */
type Space = Pick<RecognizedCell, 'path' | 'rect'>;
interface ReadSpace { readonly cell: SketchCell; readonly cells: readonly RecognizedCell[] }
/** What each space holds and how it closes, from the marks inside it. */
function filledSpaces(drawing: SketchDrawing, piece: FramedPiece, tree: SketchNode, leafBoards: Splitting['leafBoards']): FilledSpaces {
  const { bare, t, plinth } = piece, out: FilledSpaces = { root: tree, cells: [] };
  for (const space of layoutSketch({ ...bare, root: tree }, t, t, plinth).cells) {
    const partial = leafBoards.get(space.path), { cell, cells } = partial?.boards.length ? roomsOf(space, partial, drawing, piece) : plainSpace(space, drawing, piece);
    out.root = replace(out.root, space.path, cell);
    out.cells.push(...cells);
  }
  return out;
}
/** A space with no board standing in it. */
function plainSpace({ path, rect }: Space, drawing: SketchDrawing, piece: FramedPiece): ReadSpace {
  const held = heldIn(rect, drawing, piece);
  return { cell: held.cell, cells: [{ path, ...held }] };
}
/** What a space, or a room of one, holds, and where it is in the room's front view. Under a rounded corner it holds what
 * its room under the curve takes: as many as fit it, none when none do. */
function heldIn(r: SketchRect, { marks, corners }: SketchDrawing, piece: FramedPiece): Pick<RecognizedCell, 'cell' | 'rect' | 'room'> {
  const { bare, t, plinth } = piece, rect = inWorld(r, piece), room = fillRoom({ ...bare, corners }, r, t, plinth), cell = cellOf(marks, rect);
  return { cell: room === r ? cell : roomFor(cell, room.y1 - room.y0, t), rect, room: inWorld(room, piece) };
}
/** A leaf with partial boards: doors close the whole leaf, while each open sub-room holds its own fill. */
function roomsOf({ path, rect: leaf }: Space, partial: CellBoardsResult, drawing: SketchDrawing, piece: FramedPiece): ReadSpace {
  const leafRect = inWorld(leaf, piece), front = frontOf(drawing.marks, leafRect), rooms: SketchRoom[] = [];
  const cells = partial.rooms.map((r, k): RecognizedCell => {
    const { cell, rect, room } = heldIn(r, drawing, piece), { fill, count, items } = cell;
    if (fill !== 'empty') {
      const local: SketchRect = { x0: mm(r.x0 - leaf.x0), x1: mm(r.x1 - leaf.x0), y0: mm(r.y0 - leaf.y0), y1: mm(r.y1 - leaf.y0) };
      rooms.push({ index: k, rect: local, fill, ...((fill === 'shelves' || fill === 'drawers') && count ? { count } : {}), ...(fill === 'fittings' && items?.length ? { items } : {}) });
    }
    return { path: `${path}#${k}`, parent: path, leafRect, cell: { ...cell, ...front }, rect, room };
  });
  return { cell: { fill: 'fittings', items: [], boards: partial.boards, ...(rooms.length ? { rooms } : {}), ...front }, cells };
}

/** A section with no base under it is open to the floor, unless something in it stands there. */
function openFloors(gaps: readonly FloorGap[], piece: FramedPiece, spaces: FilledSpaces) {
  const { bare, t, plinth } = piece, { cells } = spaces;
  for (const foot of footCells({ ...bare, root: spaces.root }, t, plinth)) {
    const rect = inWorld(foot.rect, piece);
    if (!isGap(gaps, rect.x0, rect.x1) || !takesOpenFloor(foot.cell)) continue;
    spaces.root = replace(spaces.root, foot.path, { ...foot.cell, floor: 'open' });
    cells.forEach((c, k) => { if ((c.parent ?? c.path) === foot.path) cells[k] = { ...c, cell: { ...c.cell, floor: 'open' } }; });
  }
}

/** What a drawing says of the whole piece, its boards aside: how its fronts look, what it was begun from, its corners. */
function keptOf({ fronts, preset, corners }: SketchDrawing): Pick<Sketch, 'fronts' | 'preset' | 'corners'> {
  const { style, overlay } = fronts ?? {};
  return { ...(style || overlay ? { fronts: { ...(style ? { style: style as FrontStyle } : {}), ...(overlay ? { overlay: overlay as FrontOverlay } : {}) } } : {}),
    ...(preset !== undefined ? { preset } : {}), ...(corners ? { corners } : {}) };
}

function replace(root: SketchNode, path: SketchPath, next: SketchNode): SketchNode {
  if (!path) return next;
  if (!isSplit(root)) return root;
  return path[0] === 'a' ? { ...root, a: replace(root.a, path.slice(1), next) } : { ...root, b: replace(root.b, path.slice(1), next) };
}

const isPlainBoard = (b: SketchBoard) =>
  b.held === undefined && b.decorId === undefined && b.thicknessMm === undefined
  && b.area === undefined && b.want === undefined && b.roofFit === undefined;

/** A piece drawn: its sides from y 0, its top over them, its base on the plinth, each split as a board across its
 * space, any plain partial boards as boards inside it, and a mark in every space that holds something or closes.
 * Reads back as the same sketch. */
export function drawingFromSketch(s: Sketch, at: { x: number } = { x: 0 }, boardThickness?: number, plinthHeight?: number): SketchDrawing {
  const t = boardThickness ?? T, plinth = plinthOfDrawing({ plinthHeight }), baseY = baseLine(t, plinth);
  const ox = at.x + t, oy = baseY + t / 2, panels: SketchPanel[] = [], marks: SketchMark[] = [];
  panels.push({ id: panelId(), axis: 'v', at: mm(at.x + t / 2), from: 0, to: mm(s.h - t) });
  panels.push({ id: panelId(), axis: 'v', at: mm(at.x + s.w - t / 2), from: 0, to: mm(s.h - t) });
  panels.push({ id: panelId(), axis: 'h', at: mm(s.h - t / 2), from: mm(at.x), to: mm(at.x + s.w) });
  panels.push({ id: panelId(), axis: 'h', at: mm(baseY), from: mm(at.x + t), to: mm(at.x + s.w - t) });
  const visit = (node: SketchNode, r: SketchRect) => {
    if (!isSplit(node)) {
      if (node.boards?.length && !node.items?.length && node.boards.every(isPlainBoard)) {
        for (const b of node.boards) {
          panels.push(b.orientation === 'horizontal'
            ? { id: panelId(), axis: 'h', at: mm(horizontalDividerUnderside(b.y! + r.y0) + t / 2 + oy), from: mm(b.x0! + r.x0 + ox), to: mm(b.x1! + r.x0 + ox) }
            : { id: panelId(), axis: 'v', at: mm(b.x! + r.x0 + ox), from: mm(b.y0! + r.y0 + oy), to: mm(b.y1! + r.y0 + oy) });
        }
        for (const room of node.rooms ?? []) {
          marks.push({ x: mm(r.x0 + (room.rect.x0 + room.rect.x1) / 2 + ox), y: mm(r.y0 + (room.rect.y0 + room.rect.y1) / 2 + oy),
            fill: room.fill, ...(room.count ? { count: room.count } : {}), ...(room.items?.length ? { items: room.items } : {}) });
        }
        if (node.front !== 'open') {
          marks.push({ x: mm((r.x0 + r.x1) / 2 + ox), y: mm((r.y0 + r.y1) / 2 + oy), front: node.front,
            ...(node.hinge ? { hinge: node.hinge } : {}), ...(node.glass ? { glass: node.glass } : {}), ...(node.shared ? { shared: node.shared } : {}),
            ...(node.hung ? { hung: node.hung } : {}) });
        }
        return;
      }
      const { floor: _floor, ...mark } = node;
      if (mark.fill !== 'empty' || mark.front !== 'open') marks.push({ x: mm((r.x0 + r.x1) / 2 + ox), y: mm((r.y0 + r.y1) / 2 + oy), ...mark });
      return;
    }
    panels.push(node.axis === 'v'
      ? { id: panelId(), axis: 'v', at: mm(node.at + ox), from: mm(r.y0 + oy), to: mm(r.y1 + oy) }
      : { id: panelId(), axis: 'h', at: mm(node.at + oy), from: mm(r.x0 + ox), to: mm(r.x1 + ox) });
    const [a, b] = node.axis === 'v' ? [{ ...r, x1: node.at - t / 2 }, { ...r, x0: node.at + t / 2 }] : [{ ...r, y1: node.at - t / 2 }, { ...r, y0: node.at + t / 2 }];
    visit(node.a, a);
    visit(node.b, b);
  };
  const { W, H } = sketchInterior(s, t, plinth);
  visit(s.root, { x0: 0, x1: W, y0: 0, y1: H });
  const floorGaps = footCells(s, t, plinth).filter(c => c.cell.floor === 'open').map(c => ({ from: mm(c.rect.x0 + ox), to: mm(c.rect.x1 + ox) }));
  const boards = { ...(boardThickness !== undefined ? { boardThickness } : {}), ...(plinthHeight !== undefined ? { plinthHeight } : {}) };
  return { version: 1, d: s.d, ...boards, panels, marks, ...(s.fronts ? { fronts: s.fronts } : {}), ...(s.preset !== undefined ? { preset: s.preset } : {}),
    ...(floorGaps.length ? { floorGaps } : {}), ...(s.corners ? { corners: s.corners } : {}) };
}
