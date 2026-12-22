import { MIN_WARDROBE_WIDTH } from '../wardrobe/cabinet-limits';
import { horizontalDividerUnderside } from '../wardrobe/carcass';
import type { FrontOverlay, FrontStyle } from '../wardrobe/front-styles';
import { EMPTY_CELL, SKETCH_VERSION, fillRoom, footCells, isSplit, layoutSketch, mm, sketchBays, sketchCables, sketchInterior, withSketchCables,
  type Sketch, type SketchBoard, type SketchCell, type SketchNode, type SketchPath, type SketchRect, type SketchRoom } from './sketch';
import { fillRange } from './sketch-rules';
import { cableSetting, sectionAt } from '../wardrobe/cable-hole';
import { needsFloorBoard } from '../wardrobe/open-floor';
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
  /** The room its fills are set out in (sketch.ts fillRoom): the space, less what a rounded corner over it takes. */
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

/** What a space holds in a room `h` high under a curve: as many shelves or drawers as fit it, none when none do. */
function roomFor(cell: SketchCell, h: number, t: number): SketchCell {
  if (cell.fill !== 'shelves' && cell.fill !== 'drawers') return cell;
  const range = fillRange(cell.fill, h, t);
  if (!range) return { ...cell, fill: 'empty', count: undefined };
  return { ...cell, count: Math.min(range[1], Math.max(range[0], cell.count ?? range[0])) };
}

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
  const roles = new Map<string, PanelRole>(), problems: { panel?: string; message: string }[] = [], t = boardOf(drawing);
  const frame = frameOf(drawing);
  if ('message' in frame) return { sketch: null, box: null, roles, cells: [], problems: [{ message: frame.message }] };
  const { left, right, top, base, y0 } = frame;
  const x0 = left.at - t / 2, x1 = right.at + t / 2, h = mm(top.at + t / 2 - y0), w = mm(x1 - x0);
  roles.set(left.id, 'side'); roles.set(right.id, 'side'); roles.set(top.id, 'top');
  if (base) roles.set(base.id, 'base');
  // The clear interior, from the inside of the left side and the top of the base board.
  const plinth = plinthOfDrawing(drawing), ox = x0 + t, oy = y0 + baseLine(t, plinth) + t / 2;
  const sketch0: Sketch = { version: SKETCH_VERSION, w, h, d: drawing.d, root: EMPTY_CELL };
  const { W, H } = sketchInterior(sketch0, t, plinth);
  const inner: InnerBoard[] = [];
  for (const p of drawing.panels) {
    if (roles.has(p.id)) continue;
    const inside = p.axis === 'v' ? p.at > left.at + t / 2 && p.at < right.at - t / 2 && p.to > oy && p.from < top.at
      : p.at > oy && p.at < top.at - t / 2 && p.to > left.at && p.from < right.at;
    // A board over the piece that does not sit inside it (one along the bottom stopping short of a side) only needs its
    // ends put right; one clear of the piece is another piece.
    const over = p.axis === 'v' ? p.at > x0 && p.at < x1 && p.to > y0 && p.from < top.at : p.at >= y0 && p.at < top.at && p.to > x0 && p.from < x1;
    if (!inside && over) { roles.set(p.id, 'loose'); problems.push({ panel: p.id, message: STOPS_SHORT }); continue; }
    // Clear of the piece: left out of it, said once, and no reason not to build the piece.
    if (!inside) { roles.set(p.id, 'outside'); continue; }
    inner.push(p.axis === 'v' ? { panel: p, at: p.at - ox, from: p.from - oy, to: p.to - oy } : { panel: p, at: p.at - oy, from: p.from - ox, to: p.to - ox });
  }
  // The boards inside, split by split: a board that crosses the whole of a space splits it; any remaining connected
  // partial boards inside a leaf space stand in it and divide its open rooms.
  const used = new Set<string>(), leafBoards = new Map<SketchPath, CellBoardsResult>(), failedPanels = new Map<string, string>();
  const build = (rect: SketchRect, boards: readonly InnerBoard[], path: SketchPath): SketchNode => {
    const spans = (b: InnerBoard) => b.panel.axis === 'h'
      ? b.at > rect.y0 + t / 2 && b.at < rect.y1 - t / 2 && b.from <= rect.x0 + E && b.to >= rect.x1 - E
      : b.at > rect.x0 + t / 2 && b.at < rect.x1 - t / 2 && b.from <= rect.y0 + E && b.to >= rect.y1 - E;
    // Uprights first, so full-height ones make the bays.
    const split = boards.filter(b => b.panel.axis === 'v').find(spans) ?? boards.find(spans);
    if (!split) {
      if (boards.length) {
        const res = resolveCellBoards(rect, boards, t);
        if (res.boards.length) leafBoards.set(path, res);
        for (const id of res.accepted) used.add(id);
        for (const p of res.problems) if (!failedPanels.has(p.panel)) failedPanels.set(p.panel, p.message);
      }
      return EMPTY_CELL;
    }
    used.add(split.panel.id);
    const axis = split.panel.axis, at = mm(split.at), rest = boards.filter(b => b !== split);
    const [a, b] = axis === 'v' ? [{ ...rect, x1: at - t / 2 }, { ...rect, x0: at + t / 2 }] : [{ ...rect, y1: at - t / 2 }, { ...rect, y0: at + t / 2 }];
    return { axis, at, a: build(a, rest, path + 'a'), b: build(b, rest, path + 'b') };
  };
  const tree = build({ x0: 0, x1: W, y0: 0, y1: H }, inner, '');
  for (const b of inner) {
    const err = failedPanels.get(b.panel.id);
    if (err) { roles.set(b.panel.id, 'loose'); problems.push({ panel: b.panel.id, message: err }); continue; }
    if (used.has(b.panel.id)) { roles.set(b.panel.id, 'inner'); continue; }
    roles.set(b.panel.id, 'loose');
    problems.push({ panel: b.panel.id, message: STOPS_SHORT });
  }
  // What each space holds and how it closes, from the marks inside it.
  const placed = layoutSketch({ ...sketch0, root: tree }, t, t, plinth).cells;
  const world = (r: SketchRect): SketchRect => ({ x0: mm(r.x0 + ox), x1: mm(r.x1 + ox), y0: mm(r.y0 + oy), y1: mm(r.y1 + oy) });
  let root = tree;
  const cells: RecognizedCell[] = [];
  for (const c of placed) {
    const rect = world(c.rect), partial = leafBoards.get(c.path);
    if (!partial || !partial.boards.length) {
      const room = fillRoom({ ...sketch0, corners: drawing.corners }, c.rect, t, plinth);
      // Under a rounded corner a space holds what its room under the curve takes: as many as fit it, none when none do.
      const cell = room === c.rect ? cellOf(drawing.marks, rect) : roomFor(cellOf(drawing.marks, rect), room.y1 - room.y0, t);
      root = replace(root, c.path, cell);
      cells.push({ path: c.path, cell, rect, room: world(room) });
      continue;
    }
    // A leaf with partial boards: doors close the whole leaf, while each open sub-room holds its own fill.
    const leafFront = frontOf(drawing.marks, rect), filledRooms: SketchRoom[] = [];
    partial.rooms.forEach((r, k) => {
      const rWorld = world(r), rFill = fillRoom({ ...sketch0, corners: drawing.corners }, r, t, plinth);
      const raw = cellOf(drawing.marks, rWorld), sub = rFill === r ? raw : roomFor(raw, rFill.y1 - rFill.y0, t);
      const subCell: SketchCell = { ...sub, ...leafFront };
      cells.push({ path: `${c.path}#${k}`, parent: c.path, leafRect: rect, cell: subCell, rect: rWorld, room: world(rFill) });
      if (sub.fill !== 'empty') {
        const localR: SketchRect = { x0: mm(r.x0 - c.rect.x0), x1: mm(r.x1 - c.rect.x0), y0: mm(r.y0 - c.rect.y0), y1: mm(r.y1 - c.rect.y0) };
        filledRooms.push({ index: k, rect: localR, fill: sub.fill, ...((sub.fill === 'shelves' || sub.fill === 'drawers') && sub.count ? { count: sub.count } : {}),
          ...(sub.fill === 'fittings' && sub.items?.length ? { items: sub.items } : {}) });
      }
    });
    const leafCell: SketchCell = { fill: 'fittings', items: [], boards: partial.boards, ...(filledRooms.length ? { rooms: filledRooms } : {}), ...leafFront };
    root = replace(root, c.path, leafCell);
  }
  // A section with no base under it is open to the floor, unless something in it stands there.
  if (drawing.floorGaps) for (const foot of footCells({ ...sketch0, root }, t, plinth)) {
    const rect = world(foot.rect);
    if (!isGap(drawing.floorGaps, rect.x0, rect.x1) || !takesOpenFloor(foot.cell)) continue;
    root = replace(root, foot.path, { ...foot.cell, floor: 'open' });
    cells.forEach((c, k) => { if ((c.parent ?? c.path) === foot.path) cells[k] = { ...c, cell: { ...c.cell, floor: 'open' } }; });
  }
  // A cable hole is in the section now where it stands.
  if (drawing.cables) {
    const bays = sketchBays({ ...sketch0, root }, t).map(b => world({ x0: b.x0, x1: b.x1, y0: 0, y1: 0 }));
    root = withSketchCables({ ...sketch0, root }, cableSetting(bays.length, drawing.cables.map(c => ({ bay: sectionAt(bays, c.x), in: c.in }))) ?? []);
  }
  const { style, overlay } = drawing.fronts ?? {};
  const fronts = style || overlay ? { fronts: { ...(style ? { style: style as FrontStyle } : {}), ...(overlay ? { overlay: overlay as FrontOverlay } : {}) } } : {};
  const preset = drawing.preset !== undefined ? { preset: drawing.preset } : {}, corners = drawing.corners ? { corners: drawing.corners } : {};
  return { sketch: { ...sketch0, root, ...fronts, ...preset, ...corners }, box: { x0: mm(x0), x1: mm(x1), y0: mm(y0), y1: mm(top.at + t / 2) }, roles, cells, problems };
}

function frontOf(marks: readonly SketchMark[], r: SketchRect): Pick<SketchCell, 'front' | 'hinge' | 'glass' | 'shared' | 'hung'> {
  let front: SketchCell['front'] = 'open', hinge: SketchCell['hinge'], glass: SketchCell['glass'], shared: SketchCell['shared'], hung: SketchCell['hung'];
  for (const m of marks) {
    if (m.x <= r.x0 || m.x >= r.x1 || m.y <= r.y0 || m.y >= r.y1) continue;
    if (m.front !== undefined) {
      front = m.front;
      shared = m.front === 'open' ? undefined : m.shared;
      hung = m.front === 'open' ? undefined : m.hung;
      hinge = m.front === 'door' ? m.hinge : undefined;
      if (m.front === 'open') glass = undefined;
    }
    if (m.hinge !== undefined && front === 'door') hinge = m.hinge;
    if (m.glass !== undefined && front !== 'open') glass = m.glass;
  }
  return { front, ...(front === 'door' && hinge ? { hinge } : {}), ...(front !== 'open' && glass ? { glass } : {}), ...(shared ? { shared } : {}), ...(hung ? { hung } : {}) };
}

function cellOf(marks: readonly SketchMark[], r: SketchRect): SketchCell {
  let cell: SketchCell = EMPTY_CELL;
  for (const { x, y, ...set } of marks) {
    if (x > r.x0 && x < r.x1 && y > r.y0 && y < r.y1) cell = { ...cell, ...Object.fromEntries(Object.entries(set).filter(([, v]) => v !== undefined)) };
  }
  // Only fields a space keeps: a count belongs to shelves and drawers, fittings and boards to a space that keeps them, a
  // hinge to one leaf, glass to a door.
  const { fill, count, purpose, front, hinge, glass, shared, hung, items, boards } = cell;
  const kept = fill === 'fittings' ? { items: items ?? [], ...(boards?.length ? { boards } : {}) } : {};
  return { fill, front, ...((fill === 'shelves' || fill === 'drawers') && count ? { count } : {}), ...(fill === 'shelves' && purpose ? { purpose } : {}), ...kept,
    ...(front === 'door' && hinge ? { hinge } : {}), ...(front !== 'open' && glass ? { glass } : {}), ...(front !== 'open' && shared ? { shared } : {}),
    ...(front !== 'open' && hung ? { hung } : {}) };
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
      const { floor: _floor, cable: _cable, ...mark } = node;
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
  const bays = sketchBays(s, t), cables = (sketchCables(s) ?? []).map(hole => ({ x: mm((bays[hole.bay]!.x0 + bays[hole.bay]!.x1) / 2 + ox), in: hole.in }));
  const boards = { ...(boardThickness !== undefined ? { boardThickness } : {}), ...(plinthHeight !== undefined ? { plinthHeight } : {}) };
  return { version: 1, d: s.d, ...boards, panels, marks, ...(s.fronts ? { fronts: s.fronts } : {}), ...(s.preset !== undefined ? { preset: s.preset } : {}),
    ...(floorGaps.length ? { floorGaps } : {}), ...(cables.length ? { cables } : {}), ...(s.corners ? { corners: s.corners } : {}) };
}
