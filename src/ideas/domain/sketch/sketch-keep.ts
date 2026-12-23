import { sketchGeometry } from '../../../furniture/domain/sketch/sketch-layout';
import { fitting } from '../../../design/domain/wardrobe/fittings';
import { mm, type SketchCell, type SketchItem, type SketchPath, type SketchRect } from '../../../design/domain/sketch/sketch';
import { boardOf, panelId, type SketchDoor, type SketchDrawing, type SketchMark } from './sketch-panels';
import { recognize, tidyFrame, type Recognition, type RecognizedCell } from './sketch-recognize';
import { byPlace } from '../../../furniture/domain/sketch/sketch-fittings';
import { boardsOfSpace, isRail, isShelf, itemRect, itemsOf, sizeOf, type SketchPiece } from './sketch-objects';
import { fillRange, railKind } from '../../../furniture/domain/sketch/sketch-rules';

import type { StudioContext } from '../../../catalogue/domain/studio-context';
/**
 * Boards change; what stands between them stays where it is. A shelf drawn over a stack of drawers leaves the drawers
 * standing, a side pulled out widens them, a board pressed down on them pushes them together as far as they go and no
 * further. Nothing is taken out, added or moved to another space because a board was: an edit with no room for what is
 * there is not made, and says what is in the way. A door goes on closing what it closed, as one door.
 */
export type Kept = { readonly ok: true; readonly drawing: SketchDrawing } | { readonly ok: false; readonly message: string };
type Rules = ReturnType<typeof sketchGeometry>;

const E = .05;
const close = (a: SketchRect, b: SketchRect) => Math.abs(a.x0 - b.x0) < E && Math.abs(a.x1 - b.x1) < E && Math.abs(a.y0 - b.y0) < E && Math.abs(a.y1 - b.y1) < E;
const shared = (a: SketchRect, b: SketchRect) => Math.max(0, Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0)) * Math.max(0, Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0));
const leafOf = (c: RecognizedCell) => c.leafRect ?? c.rect;
const middle = (r: SketchRect) => ({ x: (r.x0 + r.x1) / 2, y: (r.y0 + r.y1) / 2 });
const nameOf = (it: SketchItem) => (fitting(it.k)?.itemName ?? fitting(it.k)?.name ?? it.k).toLowerCase();

/** A drawing's boards changed by `edit`, keeping what stands between them. `edit` may be run twice: where a space spreads
 * its shelves evenly and the change is more than a new size for it, those shelves are boards from then on, where they are. */
export function editBoards(studioCtx: StudioContext, piece: SketchPiece, edit: (drawing: SketchDrawing) => SketchDrawing): Kept {
  const first = edit(piece.drawing);
  if (first === piece.drawing) return { ok: true, drawing: first };
  const kept = keep(studioCtx, piece, tidyFrame(first));
  if (!('open' in kept)) return kept;
  const opened = openSpaces(studioCtx, piece, kept.open);
  if (!opened.ok) return opened;
  const again = keep(studioCtx, { ...piece, drawing: opened.drawing, seen: recognize(opened.drawing) }, tidyFrame(edit(opened.drawing)));
  return 'open' in again ? { ok: false, message: 'There is no room for that here.' } : again;
}

/** Spaces whose shelves become boards of the drawing, each where it stands; what else they hold stays. `ids` gives each
 * board its new place in the drawing, by the name it had in its space. */
export function openSpaces(studioCtx: StudioContext, piece: SketchPiece, paths: readonly SketchPath[]): Kept & { readonly ids?: ReadonlyMap<string, string> } {
  let now = piece;
  const ids = new Map<string, string>();
  for (const path of paths) {
    const was = piece.seen.cells.find(c => c.path === path), cell = was && now.seen.cells.find(c => close(c.rect, was.rect));
    if (!cell) continue;
    const { rest, panels } = boardsOfSpace(studioCtx, now, cell);
    if (!panels.length) continue;
    for (const p of panels) ids.set(`${path}:${p.ref}`, p.panel.id);
    const kept = keep(studioCtx, { ...now, drawing: rest, seen: recognize(rest) }, { ...rest, panels: [...rest.panels, ...panels.map(p => p.panel)] });
    if ('open' in kept) return { ok: false, message: 'There is no room for that here.' };
    if (!kept.ok) return kept;
    now = { ...now, drawing: kept.drawing, seen: recognize(kept.drawing) };
  }
  return { ok: true, drawing: now.drawing, ids };
}

/** A fitting as it stood, and the space it stays in when its board only moved. */
interface Standing { readonly item: SketchItem; readonly rect: SketchRect; readonly home?: RecognizedCell | undefined }

/** What a change of boards does to the spaces: those it made (`fresh`), those it took away (`gone`), and which of these
 * each new one is, only moved or of another size. */
interface Change {
  readonly fresh: readonly RecognizedCell[];
  readonly gone: readonly RecognizedCell[];
  readonly resized: ReadonlyMap<RecognizedCell, RecognizedCell>;
}
/** What each space holds from now on. */
type Holdings = Map<RecognizedCell, Partial<SketchCell>>;

/** A drawing as its boards now are, with what stood between them in its new spaces: or why there is no room for it, or the
 * spaces whose own shelves have to become boards of the drawing first (`open`). */
function keep(studioCtx: StudioContext, piece: SketchPiece, after: SketchDrawing): Kept | { readonly open: readonly SketchPath[] } {
  const before = piece.seen, now = recognize(after);
  // No piece before or after (its top taken away, its sides drawn one by one): what was inside waits where it was.
  if (!before.sketch || !now.sketch) return { ok: true, drawing: after };
  const pairs = new Map(now.cells.map(c => [c, before.cells.find(b => close(b.rect, c.rect) && close(b.room, c.room))] as const));
  const fresh = now.cells.filter(c => !pairs.get(c)), gone = before.cells.filter(b => ![...pairs.values()].includes(b));
  const held: Holdings = new Map();
  for (const [c, b] of pairs) if (b) held.set(c, contents(b.cell));
  const resized = onlyMoved(piece, after, now) ? sameByPath(fresh, gone) : sameByPlace(now, fresh, gone);
  const rules = sketchGeometry(studioCtx, piece.design), { standing, open } = leftStanding(studioCtx, piece, { fresh, gone, resized }, boardOf(after), held);
  if (open.length) return { open };
  const into = homesOf(standing, fresh);
  if ('message' in into) return { ok: false, message: into.message };
  for (const c of fresh) {
    const here = into.get(c);
    if (!here) { if (!held.has(c)) held.set(c, { fill: 'empty' }); continue; }
    const fitted = fitInto(studioCtx, piece, rules, c, here);
    if ('message' in fitted) return { ok: false, message: fitted.message };
    held.set(c, fitted);
  }
  return { ok: true, drawing: { ...after, marks: [...doorMarks(before, now), ...fillMarks(now, held)] } };
}

/** Whether the same boards go right across the same spaces: a board only moved. Each space is then the one it was, however
 * far the board went. */
function onlyMoved({ drawing, seen: before }: SketchPiece, after: SketchDrawing, now: Recognition): boolean {
  const ids = new Set(drawing.panels.map(p => p.id));
  return after.panels.length === ids.size && after.panels.every(p => ids.has(p.id))
    && now.cells.length === before.cells.length && now.cells.every(c => c.parent === undefined && before.cells.some(b => b.path === c.path && b.parent === undefined));
}
/** The new spaces that are an old one, by where they are in the tree. */
function sameByPath(fresh: Change['fresh'], gone: Change['gone']): Change['resized'] {
  const resized = new Map<RecognizedCell, RecognizedCell>();
  for (const c of fresh) { const b = gone.find(o => o.path === c.path); if (b) resized.set(c, b); }
  return resized;
}
/** The new spaces that are an old one only made larger or smaller: one before, one after, each mostly the other. */
function sameByPlace(now: Recognition, fresh: Change['fresh'], gone: Change['gone']): Change['resized'] {
  const resized = new Map<RecognizedCell, RecognizedCell>();
  for (const c of fresh) {
    const from = gone.filter(b => shared(b.rect, c.rect) > 0);
    if (from.length === 1 && !now.cells.some(o => o !== c && shared(o.rect, from[0]!.rect) > 0)) resized.set(c, from[0]!);
  }
  return resized;
}

/** What the spaces taken away held: the fittings still to be placed, and the spaces whose own shelves have to become
 * boards first. One that spreads its fill evenly goes on doing so at its new size, noted in `held`. */
function leftStanding(studioCtx: StudioContext, piece: SketchPiece, { gone, resized }: Change, t: number, held: Holdings): { readonly standing: readonly Standing[]; readonly open: readonly SketchPath[] } {
  const standing: Standing[] = [], open: SketchPath[] = [];
  for (const b of gone) {
    const to = [...resized].find(([, from]) => from === b)?.[0];
    if (to && spreadsAgain(studioCtx, piece, b, to, t)) { held.set(to, contents(b.cell)); continue; }
    const items = itemsOf(studioCtx, piece, b);
    if (items.some(isShelf) || b.cell.boards?.length) { open.push(b.path); continue; }
    standing.push(...items.map(item => ({ item, rect: itemRect(b, item), home: to })));
  }
  return { standing, open };
}
/** Spread evenly, or a rail over the whole space: so again at its new size, where as many still fit. */
function spreadsAgain(studioCtx: StudioContext, piece: SketchPiece, { cell }: RecognizedCell, to: RecognizedCell, t: number): boolean {
  if (cell.boards?.length) return false;
  const { fill, count } = cell, range = fillRange(fill, sizeOf(to.room).h, t);
  return fill === 'empty' || !!range && count !== undefined && count >= range[0] && count <= range[1]
    || fill === 'rail' && !!railKind(studioCtx, piece.design, to.room, piece.offers);
}

/** Each fitting stays in the space it mostly stands in, or goes to the nearest when the piece no longer reaches it. */
function homesOf(standing: readonly Standing[], fresh: Change['fresh']): ReadonlyMap<RecognizedCell, readonly Standing[]> | { readonly message: string } {
  const into = new Map<RecognizedCell, Standing[]>();
  for (const s of standing) {
    const home = s.home ?? mostOf(s.rect, fresh) ?? [...fresh].sort((a, b) => away(a.rect, s.rect) - away(b.rect, s.rect))[0];
    if (!home) return { message: `There is no room left for the ${nameOf(s.item)}.` };
    into.set(home, [...into.get(home) ?? [], s]);
  }
  return into;
}
/** The space that covers the most of a rectangle; none when none touches it. */
const mostOf = (r: SketchRect, all: readonly RecognizedCell[]) => all.reduce<RecognizedCell | undefined>((best, c) => {
  const a = shared(r, c.rect);
  return a > 0 && (!best || a > shared(r, best.rect)) ? c : best;
}, undefined);

const contents = ({ fill, count, purpose, items, boards }: SketchCell): Partial<SketchCell> =>
  ({ fill, ...(count !== undefined ? { count } : {}), ...(purpose ? { purpose } : {}), ...(items ? { items } : {}), ...(boards ? { boards } : {}) });
const away = (a: SketchRect, b: SketchRect) => { const p = middle(a), q = middle(b); return Math.hypot(p.x - q.x, p.y - q.y); };

/** The fittings a space now holds, from where they stood: each where it was if it can be, moved no further than it must,
 * and made lower (never under its least) only when there is nowhere left to move. */
function fitInto(studioCtx: StudioContext, piece: SketchPiece, rules: Rules, cell: RecognizedCell, here: readonly Standing[]): Partial<SketchCell> | { readonly message: string } {
  const { w, h } = sizeOf(cell.room), { x0, y0 } = cell.room;
  const box = here.map(({ item, rect }) => {
    const narrow = item.w !== undefined && item.w < w - E, width = narrow ? item.w! : w;
    return { item, narrow, w: width, x: narrow ? mm(Math.min(Math.max(0, rect.x0 - x0), w - width)) : 0, y: mm(rect.y0 - y0), h: item.h, least: Math.min(item.h, rules.effectiveMin(item.k)) };
  }).sort((a, b) => a.y - b.y);
  for (const b of box) {
    const { narrow, w: width } = b;
    if (rules.okItem({ ...b.item, w: narrow ? width : undefined }, w)) continue;
    const def = fitting(b.item.k);
    return { message: `The ${nameOf(b.item)} is in the way: it needs ${def?.fits.minWidth ?? 0} cm of width${def?.fits.maxWidth ? `, ${def.fits.maxWidth} at most` : ''}.` };
  }
  const beside = (a: typeof box[number], b: typeof box[number]) => a.x < b.x + b.w - E && b.x < a.x + a.w - E;
  const under = (k: number) => box.slice(0, k).filter(o => beside(o, box[k]!)), over = (k: number) => box.slice(k + 1).filter(o => beside(o, box[k]!));
  // Down from the top, then up from the floor: what is clear of the boards does not move.
  for (let k = box.length - 1; k >= 0; k--) box[k]!.y = mm(Math.min(box[k]!.y, Math.min(h, ...over(k).map(o => o.y)) - box[k]!.h));
  for (let k = 0; k < box.length; k++) box[k]!.y = mm(Math.max(box[k]!.y, 0, ...under(k).map(o => o.y + o.h)));
  // Still over the top: the highest gives way first, each down to its least height.
  for (let k = box.length - 1; k >= 0; k--) {
    const spill = Math.max(0, ...box.filter((o, j) => j >= k && (j === k || beside(o, box[k]!))).map(o => o.y + o.h - h));
    if (spill <= .001) continue;
    const give = mm(Math.min(spill, box[k]!.h - box[k]!.least));
    if (give <= 0) continue;
    box[k]!.h = mm(box[k]!.h - give);
    for (const o of over(k)) o.y = mm(o.y - give);
  }
  const out = box.find(o => o.y + o.h > h + E);
  // A rail alone where its long garments no longer reach: the rail the space takes, as a Hanging space has.
  if (box.length === 1 && isRail(box[0]!.item) && (out || box[0]!.h < rules.holdsMin(box[0]!.item.k) - E)) {
    if (railKind(studioCtx, piece.design, cell.room, piece.offers)) return { fill: 'rail' };
  }
  if (out) return { message: `The ${nameOf(out.item)} is in the way: there is no room left for it.` };
  const items = box.map(({ item: { x: _x, w: _w, ...item }, ...b }): SketchItem => ({ ...item, h: b.h, y: b.y, ...(b.narrow ? { x: b.x, w: b.w } : {}) })).sort(byPlace);
  return { fill: 'fittings', items };
}

const fillMarks = (now: Recognition, held: ReadonlyMap<RecognizedCell, Partial<SketchCell>>): SketchMark[] => now.cells.flatMap(c => {
  const fill = held.get(c), { x, y } = middle(c.rect);
  return fill && fill.fill !== 'empty' ? [{ x: mm(x), y: mm(y), ...fill }] : [];
});

/** The doors, each closing what it closed. A space drawn in two behind one door keeps the one door over both; spaces joined
 * by taking a board away take the door of the larger. */
function doorMarks(before: Recognition, now: Recognition): SketchMark[] {
  const leaves = (all: readonly RecognizedCell[]) => all.filter((c, i) => all.findIndex(o => close(leafOf(o), leafOf(c))) === i);
  const was = leaves(before.cells), is = leaves(now.cells);
  const from = new Map(is.map(c => [c, was.reduce<RecognizedCell | undefined>((best, b) => {
    const a = shared(leafOf(b), leafOf(c));
    return a > 0 && (!best || a > shared(leafOf(b), leafOf(best))) ? b : best;
  }, undefined)] as const));
  const names = new Map<RecognizedCell, string>();
  return is.flatMap(c => {
    const b = from.get(c);
    if (!b || b.cell.front === 'open') return [];
    const { front, hinge, glass, hung } = b.cell, { x, y } = middle(leafOf(c)), parts = is.filter(o => from.get(o) === b).length;
    if (!names.has(b) && (b.cell.shared || parts > 1)) names.set(b, b.cell.shared ?? panelId());
    const name = names.get(b);
    const door: SketchDoor = { front, ...(hinge ? { hinge } : {}), ...(glass ? { glass } : {}), ...(hung ? { hung } : {}), ...(name ? { shared: name } : {}) };
    return [{ x: mm(x), y: mm(y), ...door }];
  });
}
