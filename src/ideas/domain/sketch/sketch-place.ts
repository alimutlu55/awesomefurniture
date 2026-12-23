import { sketchGeometry } from '../../../furniture/domain/sketch/sketch-layout';
import { resolveAlignment, type AlignTarget } from '../../../basics/domain/geometry/alignment';
import { openRooms } from '../../../furniture/domain/geometry/open-rooms';
import { fitting, type FittingKind } from '../../../design/domain/wardrobe/fittings';
import type { EditorItem } from '../../../design/domain/wardrobe/editor-design';
import { mm, type SketchItem, type SketchRect } from '../../../design/domain/sketch/sketch';
import { boardOf, panelId, type SketchDrawing, type SketchGuide, type SketchPanel } from './sketch-panels';
import { recognize, type RecognizedCell } from './sketch-recognize';
import { placeBoard } from './ink/ink-boards';
import { editBoards, openSpaces, type Kept } from './sketch-keep';
import { cellOfPath, findObject, isRail, isShelf, itemRect, itemsOf, objectsIn, objectsOf, railLine, setItems, sizeOf, type ObjectRef, type SketchPiece } from './sketch-objects';

import type { StudioContext } from '../../../catalogue/domain/studio-context';
/**
 * One fitting put in, moved, made taller or lower, copied or taken out, exactly where a person holds it. Where it will
 * stand is worked out while it is held (`landFitting`) and that is where it is put: in the room free at that spot, caught
 * on what it rests on, on the top, or level with a fitting in another space; made lower to go in a room a little short of
 * its height; and refused, with what it needs, where it cannot stand. Nothing else in the space moves for it.
 */
export interface Landing {
  readonly ok: true;
  /** The piece it lands in: shelves its space spread evenly are boards now, so it stands between them. */
  readonly piece: SketchPiece;
  readonly cell: RecognizedCell;
  readonly item: SketchItem;
  readonly rect: SketchRect;
  readonly guides: readonly SketchGuide[];
}
export interface NoLanding { readonly ok: false; readonly message: string; readonly cell?: RecognizedCell | undefined }
export interface Point { readonly x: number; readonly y: number }

const E = .05;
const inside = (r: SketchRect, p: Point, by = 0) => p.x > r.x0 - by && p.x < r.x1 + by && p.y > r.y0 - by && p.y < r.y1 + by;
const clamp = (v: number, lo: number, hi: number) => Math.min(Math.max(v, lo), hi);
const nameOf = (kind: string) => fitting(kind)?.itemName ?? fitting(kind)?.name ?? kind;

/** The space a point is in, or the one just beside it when it is on a board. */
export function spaceAt(piece: Pick<SketchPiece, 'seen' | 'drawing'>, p: Point): RecognizedCell | undefined {
  return piece.seen.cells.find(c => inside(c.rect, p)) ?? piece.seen.cells.find(c => inside(c.rect, p, boardOf(piece.drawing)));
}

/** A new fitting of `kind` at its usual height, as the palette gives it. */
export function newFitting(studioCtx: StudioContext, piece: SketchPiece, kind: FittingKind): SketchItem {
  const rules = sketchGeometry(studioCtx, piece.design);
  return { ...defined(rules.newItem(kind, mm(rules.usualHeight(kind))) as EditorItem), y: 0 } as SketchItem;
}
/** Where a hand holds a new fitting: a rail by its rod, anything else by its middle. */
export const holdHeight = (item: SketchItem) => isRail(item) ? railLine({ x0: 0, x1: 1, y0: 0, y1: item.h }) : item.h / 2;

export interface LandOptions {
  /** How near a line must be to catch it. */
  readonly tolerance: number;
  /** How near the floor and the top of a free room catch: what is dropped usually stands on something. */
  readonly rest?: number | undefined;
  /** The least height it may be made to go in. Absent: the kind's least here. */
  readonly least?: number | undefined;
  /** A new one: it fills the room it is let go in when it can be that tall (a drawer in a 30 cm space is a 30 cm drawer,
   * not a 22 cm one under a gap). */
  readonly fill?: boolean | undefined;
}

/** Where a fitting held with its bottom left corner at `at` (a full-width one by its bottom) stands when let go, the hand at `hand`. */
export function landFitting(studioCtx: StudioContext, given: SketchPiece, item: SketchItem, at: Point, hand: Point, options: LandOptions): Landing | NoLanding {
  const over = spaceAt(given, hand), piece = over ? opened(studioCtx, given, over) : given, cell = over && spaceAt(piece, hand);
  if (!cell) return { ok: false, message: 'Put it in a space of the piece.' };
  const rules = sketchGeometry(studioCtx, piece.design), { w, h } = sizeOf(cell.room), def = fitting(item.k), name = nameOf(item.k);
  if (!def) return { ok: false, message: 'That fitting is not in the catalogue.', cell };
  const least = Math.min(item.h, options.least ?? rules.effectiveMin(item.k)), local = { x: hand.x - cell.room.x0, y: hand.y - cell.room.y0 };
  // The rooms free in the space: between what it holds, right across it; and beside narrower fittings, narrower rooms.
  const { x0: left, y0: floor } = cell.room;
  const taken = itemsOf(studioCtx, piece, cell).map(it => itemRect(cell, it)).map(r => ({ x0: r.x0 - left, x1: r.x1 - left, y0: r.y0 - floor, y1: r.y1 - floor }));
  const whole: SketchRect = { x0: 0, x1: w, y0: 0, y1: h };
  const full = openRooms(whole, taken.map(r => ({ ...r, x0: 0, x1: w }))), all = openRooms(whole, taken);
  const rooms = item.w !== undefined && item.w < w - E ? all : [...full, ...all.filter(r => r.x1 - r.x0 < w - E)];
  const wide = (r: SketchRect) => rules.itemFeasible(item.k, Math.min(item.w ?? Infinity, r.x1 - r.x0));
  if (!rooms.some(wide)) {
    const short = rules.fitShortfall(item.k, w, Infinity);
    return { ok: false, cell, message: short?.what === 'depth' ? `${name} needs ${short.need} cm of depth.` : short?.what === 'wide' ? `${name} is made up to ${short.need} cm wide.` : `${name} needs ${def.fits.minWidth} cm of width.` };
  }
  const gap = (r: SketchRect) => Math.hypot(Math.max(r.x0 - local.x, 0, local.x - r.x1), Math.max(r.y0 - local.y, 0, local.y - r.y1));
  const room = rooms.filter(r => wide(r) && r.y1 - r.y0 >= least - E).sort((a, b) => gap(a) - gap(b) || (b.x1 - b.x0) - (a.x1 - a.x0))[0];
  if (!room) {
    const most = Math.max(0, ...rooms.filter(wide).map(r => r.y1 - r.y0));
    return { ok: false, cell, message: `${name} needs ${mm(least)} cm of height; ${most < 1 ? 'nothing' : `only ${mm(most)} cm`} is free here.` };
  }
  const free = room.y1 - room.y0, height = mm(options.fill && free <= rules.effectiveMax(item.k) + E ? free : Math.min(item.h, free)), raw = at.y - cell.room.y0, top = mm(room.y1 - height);
  // It rests on what is under it, hangs from what is over it, or stands level with a fitting beside it.
  const rest: AlignTarget<'rest'>[] = [{ v: room.y0, label: 'rest' }, { v: top, label: 'rest', penalty: .5 }];
  const level = objectsOf(studioCtx, piece).filter(o => o.cell !== cell.path && o.item && !isRail(o.item)).flatMap(o => [o.rect.y0, o.rect.y1].flatMap((v, k): AlignTarget<SketchRect>[] =>
    [{ v: mm(v - cell.room.y0), label: 'level', src: o.rect }, { v: mm(v - cell.room.y0 - height), label: 'level', src: o.rect, penalty: k ? 0 : .01 }]));
  const within: [number, number] = [room.y0, Math.max(room.y0, top)], held = clamp(raw, ...within);
  const onRest = resolveAlignment(held, rest, { tolerance: Math.max(options.tolerance, options.rest ?? 0), within });
  const caught = onRest ?? resolveAlignment(held, level, { tolerance: options.tolerance, within });
  const y = mm(clamp(caught ? caught.v : options.tolerance ? Math.round(held) : held, ...within));
  const narrow = room.x1 - room.x0 < w - E || item.w !== undefined && item.w < w - E, width = mm(Math.min(item.w ?? Infinity, room.x1 - room.x0));
  const x = narrow ? mm(clamp(Math.round(at.x - cell.room.x0), room.x0, room.x1 - width)) : undefined;
  const { x: _x, w: _w, ...kept } = item, placed: SketchItem = { ...kept, h: height, y, ...(narrow ? { x, w: width } : {}) };
  const line = caught && 'src' in caught && caught.src ? caught.src as SketchRect : undefined, rect = itemRect(cell, placed);
  const v = line && [rect.y0, rect.y1].find(e => Math.abs(e - line.y0) < E || Math.abs(e - line.y1) < E);
  return { ok: true, piece, cell, item: placed, rect, guides: line && v !== undefined ? [{ axis: 'h', v, from: Math.min(line.x0, rect.x0), to: Math.max(line.x1, rect.x1), label: 'level' }] : [] };
}

/** The drawing with a fitting put where it lands, and where it is then. */
export function putFitting(studioCtx: StudioContext, landing: Landing): { readonly drawing: SketchDrawing; readonly ref: ObjectRef } {
  const { piece } = landing, items = [...itemsOf(studioCtx, piece, landing.cell), landing.item], drawing = setItems(piece.drawing, landing.cell.rect, items, landing.cell.cell.boards);
  return { drawing, ref: refOf(studioCtx, drawing, piece, landing.cell, landing.item) };
}
/** A fitting's name in its space, after the space was written again. */
function refOf(studioCtx: StudioContext, drawing: SketchDrawing, piece: SketchPiece, cell: RecognizedCell, item: SketchItem): ObjectRef {
  const now = { ...piece, drawing, seen: recognize(drawing) }, at = now.seen.cells.find(c => c.path === cell.path);
  const k = at ? itemsOf(studioCtx, now, at).findIndex(it => it.k === item.k && it.y === item.y && (it.x ?? 0) === (item.x ?? 0)) : -1;
  return { cell: cell.path, ref: 'i' + Math.max(0, k) };
}

/** A piece with the shelves of a space as boards, so a fitting beside them has a space of its own. */
const opened = (studioCtx: StudioContext, piece: SketchPiece, cell: RecognizedCell): SketchPiece => {
  if (!cell.cell.boards?.length && !itemsOf(studioCtx, piece, cell).some(isShelf)) return piece;
  const open = openSpaces(studioCtx, piece, [cell.path]);
  return open.ok ? { ...piece, drawing: open.drawing, seen: recognize(open.drawing) } : piece;
};
/** A fitting taken hold of: its space without shelves in it that are not boards, and what it is called there. */
export function takeHold(studioCtx: StudioContext, piece: SketchPiece, ref: ObjectRef): { readonly piece: SketchPiece; readonly ref: ObjectRef } {
  const cell = cellOfPath(piece, ref.cell), was = findObject(studioCtx, piece, ref), now = cell ? opened(studioCtx, piece, cell) : piece;
  if (now === piece || !was?.item) return { piece, ref };
  const found = objectsOf(studioCtx, now).find(o => o.item?.k === was.item!.k && Math.abs(o.rect.x0 - was.rect.x0) < E && Math.abs(o.rect.y0 - was.rect.y0) < E);
  return found ? { piece: now, ref: { cell: found.cell, ref: found.ref } } : { piece, ref };
}

/** The piece without a fitting: everything else in its space stays where it is. */
export function withoutFitting(studioCtx: StudioContext, given: SketchPiece, at: ObjectRef): SketchPiece {
  const { piece, ref } = takeHold(studioCtx, given, at);
  const cell = cellOfPath(piece, ref.cell);
  if (!cell || ref.ref[0] !== 'i') return piece;
  const k = Number(ref.ref.slice(1)), drawing = setItems(piece.drawing, cell.rect, itemsOf(studioCtx, piece, cell).filter((_, i) => i !== k), cell.cell.boards);
  return { ...piece, drawing, seen: recognize(drawing) };
}

/** A fitting's top or bottom edge moved to `to`. An edge two fittings share moves both, as in the editor; otherwise it goes as
 * far as the next thing, and either way inside the heights set for the piece. */
export function sizeFitting(studioCtx: StudioContext, given: SketchPiece, at0: ObjectRef, edge: 'top' | 'bottom', to: number, tolerance: number): SketchDrawing {
  const { piece, ref } = takeHold(studioCtx, given, at0);
  const cell = cellOfPath(piece, ref.cell), object = findObject(studioCtx, piece, ref);
  if (!cell || !object?.item) return piece.drawing;
  const rules = sketchGeometry(studioCtx, piece.design), items = [...itemsOf(studioCtx, piece, cell)], k = Number(ref.ref.slice(1)), it = items[k]!, up = edge === 'top';
  const { w, h } = sizeOf(cell.room), span = (o: SketchItem) => [o.x ?? 0, o.w === undefined ? w : (o.x ?? 0) + o.w] as const;
  const beside = items.filter((o, i) => i !== k && span(o)[0] < span(it)[1] - E && span(it)[0] < span(o)[1] - E);
  const now = up ? it.y + it.h : it.y, far = up ? it.y : it.y + it.h, limits = (o: SketchItem) => [Math.min(o.h, rules.effectiveMin(o.k)), Math.max(o.h, rules.effectiveMax(o.k))] as const;
  const [least, most] = limits(it), next = beside.find(o => Math.abs((up ? o.y : o.y + o.h) - now) < E);
  let lo = up ? far + least : far - most, hi = up ? far + most : far - least;
  if (next) {
    const [l, m] = limits(next), end = up ? next.y + next.h : next.y;
    lo = Math.max(lo, up ? end - m : end + l); hi = Math.min(hi, up ? end - l : end + m);
  } else if (up) hi = Math.min(hi, h, ...beside.filter(o => o.y >= far - E).map(o => o.y));
  else lo = Math.max(lo, 0, ...beside.filter(o => o.y < far - E).map(o => o.y + o.h));
  if (hi < lo) return piece.drawing;
  const raw = to - cell.room.y0, levels = objectsOf(studioCtx, piece).filter(o => o.cell !== cell.path && o.item).flatMap(o => [o.rect.y0, o.rect.y1]).map(v => ({ v: mm(v - cell.room.y0), label: 'level' }));
  const at = mm(clamp(resolveAlignment(clamp(raw, lo, hi), [{ v: lo, label: 'end' }, { v: hi, label: 'end' }, ...levels], { tolerance, within: [lo, hi] })?.v ?? (tolerance ? Math.round(raw) : raw), lo, hi));
  const resize = (o: SketchItem, top: boolean): SketchItem => top ? { ...o, h: mm(at - o.y) } : { ...o, y: at, h: mm(o.y + o.h - at) };
  return setItems(piece.drawing, cell.rect, items.map(o => o === it ? resize(o, up) : o === next ? resize(o, !up) : o), cell.cell.boards);
}

/** A copy of a fitting, the same size: just over it, else in the nearest room that takes it, in its own space first. */
export function copyFitting(studioCtx: StudioContext, piece: SketchPiece, ref: ObjectRef): Landing | NoLanding {
  const from = findObject(studioCtx, piece, ref);
  if (!from?.item) return { ok: false, message: '' };
  const item = from.item, mid = { x: (from.rect.x0 + from.rect.x1) / 2, y: from.rect.y1 + item.h / 2 }, options = { tolerance: 0, rest: 1000, least: item.h };
  const far = (c: RecognizedCell) => c.path === from.cell ? -1 : Math.hypot(c.rect.x0 - from.rect.x0, c.rect.y0 - from.rect.y0);
  const spaces = [...piece.seen.cells].sort((a, b) => far(a) - far(b));
  let why: NoLanding | undefined;
  for (const c of spaces) {
    const hand = { x: clamp(mid.x, c.rect.x0 + .1, c.rect.x1 - .1), y: clamp(c.path === from.cell ? mid.y : from.rect.y0 + item.h / 2, c.rect.y0 + .1, c.rect.y1 - .1) };
    const landing = landFitting(studioCtx, piece, item, { x: from.rect.x0, y: hand.y - item.h / 2 }, hand, options);
    if (landing.ok === true) return landing;
    why ??= landing;
  }
  return why ?? { ok: false, message: 'There is no room for another one.' };
}

/** A board right across the space at a point: a shelf (`h`) at its height, an upright (`v`) at its place. */
export function boardAcross(studioCtx: StudioContext, piece: SketchPiece, axis: 'h' | 'v', at: Point, tolerance: number): { readonly panel: SketchPanel; readonly kept: Kept } | NoLanding {
  const cell = spaceAt(piece, at);
  if (!cell) return { ok: false, message: 'Put it in a space of the piece.' };
  const r = cell.rect, line = axis === 'h' ? { axis, at: at.y, lo: r.x0, hi: r.x1 } : { axis, at: at.x, lo: r.y0, hi: r.y1 };
  const placed = placeBoard(piece.drawing, line, tolerance, piece.seen);
  if (placed.kind !== 'board') return { ok: false, cell, message: placed.kind === 'there' ? 'There is a board there already.' : 'There is no room for a board here.' };
  const panel = clearBoard(studioCtx, piece, placed.panel);
  return panel ? { panel, kept: addBoard(studioCtx, piece, panel) } : { ok: false, cell, message: 'There is a board there already.' };
}
/** A board put in where it was read to go, what stands around it kept. */
export const addBoard = (studioCtx: StudioContext, piece: SketchPiece, panel: SketchPanel): Kept => editBoards(studioCtx, piece, d => ({ ...d, panels: [...d.panels, panel] }));

/** A board drawn through a fitting, beside it instead: over it, under it or between it and the next, whichever is nearer. A
 * rail gives way, and an upright goes through what is as wide as its space. Null: along a shelf the space has there already. */
export function clearBoard(studioCtx: StudioContext, piece: SketchPiece, panel: SketchPanel): SketchPanel | null {
  const t = boardOf(piece.drawing), across = panel.axis === 'h', spot = (r: SketchRect) => across ? { lo: r.y0, hi: r.y1, from: r.x0, to: r.x1 } : { lo: r.x0, hi: r.x1, from: r.y0, to: r.y1 };
  const crossed = piece.seen.cells.filter(c => { const s = spot(c.rect); return panel.at > s.lo && panel.at < s.hi && s.from < panel.to - E && panel.from < s.to - E; });
  const beside = crossed.flatMap(c => objectsIn(studioCtx, piece, c).map(o => ({ o, ...spot(o.rect), cell: spot(c.rect) }))).filter(s => s.from < panel.to - E && panel.from < s.to - E);
  if (beside.some(s => s.o.board === panel.axis && Math.abs((s.lo + s.hi) / 2 - panel.at) < 2 * t)) return null;
  const solid = beside.filter(s => s.o.item && !isRail(s.o.item) && (across || s.hi - s.lo < s.cell.hi - s.cell.lo - t));
  const hit = solid.filter(s => panel.at + t / 2 > s.lo + E && panel.at - t / 2 < s.hi - E);
  if (!hit.length) return panel;
  // Each end of what it was drawn through: clear of it where there is room, else on the line between it and the next.
  const places = hit.flatMap(s => [-1, 1].flatMap(way => {
    const edge = way < 0 ? s.lo : s.hi, next = solid.filter(o => o !== s && (way < 0 ? o.hi <= edge + E : o.lo >= edge - E)).map(o => way < 0 ? edge - o.hi : o.lo - edge);
    const wall = way < 0 ? edge - s.cell.lo : s.cell.hi - edge, free = Math.min(wall, ...next);
    return free >= t - E ? (free === wall && wall < t + 2 ? [] : [edge + way * t / 2]) : next.length && Math.min(...next) <= wall ? [edge + way * free / 2] : [];
  }));
  const at = places.sort((a, b) => Math.abs(a - panel.at) - Math.abs(b - panel.at))[0];
  return at === undefined ? panel : { ...panel, at: mm(at) };
}

/** A shelf or an upright a space spreads or keeps, as a board of the drawing: what moves, sizes or takes it out then works
 * on it as on any other. */
export function asBoard(studioCtx: StudioContext, piece: SketchPiece, ref: ObjectRef): { readonly piece: SketchPiece; readonly id: string } | null {
  const opened = openSpaces(studioCtx, piece, [ref.cell]), id = opened.ids?.get(`${ref.cell}:${ref.ref}`);
  return opened.ok && id ? { piece: { ...piece, drawing: opened.drawing, seen: recognize(opened.drawing) }, id } : null;
}

/** A copy of a board, the same length: as far over it (or to its right) as it is from the board before it, else the other way,
 * else the middle of the larger room beside it. */
export function copyBoard(studioCtx: StudioContext, piece: SketchPiece, id: string): { readonly panel: SketchPanel; readonly kept: Kept } | NoLanding {
  const p = piece.drawing.panels.find(b => b.id === id), t = boardOf(piece.drawing), none: NoLanding = { ok: false, message: 'There is no room for another one here.' };
  if (!p || piece.seen.roles.get(id) !== 'inner') return { ok: false, message: 'The piece has one of these already.' };
  const beside = piece.drawing.panels.filter(o => o.axis === p.axis && o.id !== id && o.from < p.to - 1 && o.to > p.from + 1).map(o => o.at);
  const before = Math.max(...beside.filter(v => v < p.at)), after = Math.min(...beside.filter(v => v > p.at)), step = p.at - before;
  const larger = after - p.at >= step ? (p.at + after) / 2 : (p.at + before) / 2;
  for (const at of [p.at + step, p.at - (after - p.at), larger, (p.at + after) / 2, (p.at + before) / 2].map(mm)) {
    if (!Number.isFinite(at) || at <= before + t + 2 || at >= after - t - 2 || Math.abs(at - p.at) < t + 2) continue;
    const panel = { ...p, id: panelId(), at }, kept = addBoard(studioCtx, piece, panel);
    if (kept.ok && recognize(kept.drawing).roles.get(panel.id) === 'inner') return { panel, kept };
  }
  return none;
}

const defined = <T extends object>(o: T): T => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined)) as T;
