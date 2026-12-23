import type { LeafSettings } from '../../../furniture/domain/wardrobe/front-styles';
import { mm, type SketchCell, type SketchPath, type SketchRect } from '../../../design/domain/sketch/sketch';
import { markFront, movePanel, type SketchDoor, type SketchDrawing, type SketchPanel } from './sketch-panels';
import { recognize, type Recognition, type RecognizedCell } from './sketch-recognize';
import { editBoards, type Kept } from './sketch-keep';
import { objectsIn, type SketchPiece } from './sketch-objects';
import { clearBoard } from './sketch-place';

import type { StudioContext } from '../../../catalogue/domain/studio-context';
/**
 * A board carried by hand, and a door set: what a person holds goes as far as it can and stops there, with the reason,
 * rather than leaving the drawing wrong or jumping back.
 */
export interface Carried {
  readonly drawing: SketchDrawing;
  /** Where it got to. */
  readonly at: number;
  /** Why it went no further, when it stopped short of the hand. */
  readonly stopped?: string | undefined;
}
/** The value held, put on a drawing; `free` for one no line should catch. */
export type CarryEdit = (drawing: SketchDrawing, value: number, free: boolean) => SketchDrawing;

const HALVINGS = 7;

/** A board's place (or its end) taken from `from`, where it can be, towards `to`. `refused`: why the piece a drawing makes
 * cannot be (its sizes, what it holds), beyond what was wrong with it before. */
export function carryBoard(studioCtx: StudioContext, piece: SketchPiece, id: string, edit: CarryEdit, from: number, to: number, refused: (drawing: SketchDrawing) => string | undefined): Carried {
  const role = piece.seen.roles.get(id), wrong = piece.seen.problems.length;
  const attempt = (studioCtx: StudioContext, value: number, free: boolean): Kept => {
    const kept = editBoards(studioCtx, piece, d => edit(d, value, free));
    if (!kept.ok) return kept;
    const seen = recognize(kept.drawing);
    if (seen.roles.get(id) !== role || !seen.sketch) return { ok: false, message: 'It goes no further here.' };
    const message = seen.problems.length > wrong ? seen.problems.at(-1)!.message : refused(kept.drawing);
    return message ? { ok: false, message } : kept;
  };
  const whole = attempt(studioCtx, to, false);
  if (whole.ok === true) return { drawing: whole.drawing, at: to };
  let good = from, bad = to, best = piece.drawing;
  const start = attempt(studioCtx, from, true);
  if (start.ok) best = start.drawing;
  for (let k = 0; k < HALVINGS && Math.abs(bad - good) > .1; k++) {
    const mid = mm((good + bad) / 2), tried = attempt(studioCtx, mid, true);
    if (tried.ok) { good = mid; best = tried.drawing; } else bad = mid;
  }
  return { drawing: best, at: good, stopped: whole.message };
}

/** The piece at a typed height, everything in it where it stands: only its top moves. Null where it cannot (what is inside
 * needs the height): the whole is then made lower in proportion (`resizeFrame`). */
export function topAt(studioCtx: StudioContext, piece: SketchPiece, height: number, refused: (drawing: SketchDrawing) => string | undefined): SketchDrawing | null {
  const top = piece.drawing.panels.find(p => piece.seen.roles.get(p.id) === 'top'), box = piece.seen.box;
  if (!top || !box) return null;
  const to = mm(top.at + height - (box.y1 - box.y0)), carried = carryBoard(studioCtx, piece, top.id, (d, v) => movePanel(d, top.id, v, 0).drawing, top.at, to, refused);
  return carried.stopped ? null : carried.drawing;
}

/** What a pen stroke made of the boards (ink-read.ts), with what stands between them kept: a single board drawn through a
 * fitting goes beside it. Null: along a shelf that is there already. */
export function keepStroke(studioCtx: StudioContext, piece: SketchPiece, next: SketchDrawing): { readonly kept: Kept; readonly added: readonly SketchPanel[] } | null {
  const before = new Map(piece.drawing.panels.map(p => [p.id, p])), ids = new Set(next.panels.map(p => p.id));
  const drawn = next.panels.filter(p => !before.has(p.id)), changed = new Map(next.panels.filter(p => before.has(p.id) && before.get(p.id) !== p).map(p => [p.id, p]));
  const clear = drawn.length === 1 ? clearBoard(studioCtx, piece, drawn[0]!) : undefined;
  if (clear === null) return null;
  const added = clear ? [clear] : drawn;
  const kept = editBoards(studioCtx, piece, d => {
    const { corners: _corners, ...rest } = d;
    return { ...rest, ...(next.corners ? { corners: next.corners } : {}), panels: [...d.panels.filter(p => !before.has(p.id) || ids.has(p.id)).map(p => changed.get(p.id) ?? p), ...added] };
  });
  return { kept, added };
}

/** The clear height under and over a fitting standing at `rect` in a space: to the next thing, or the space's own ends. */
export function clearAround(studioCtx: StudioContext, piece: SketchPiece, cell: RecognizedCell, rect: SketchRect): { readonly below: number; readonly above: number } {
  const beside = objectsIn(studioCtx, piece, cell).map(o => o.rect).filter(r => r.x0 < rect.x1 - .1 && rect.x0 < r.x1 - .1);
  return {
    below: mm(Math.max(0, rect.y0 - Math.max(cell.room.y0, ...beside.filter(r => r.y1 <= rect.y0 + .1).map(r => r.y1)))),
    above: mm(Math.max(0, Math.min(cell.room.y1, ...beside.filter(r => r.y0 >= rect.y1 - .1).map(r => r.y0)) - rect.y1)),
  };
}

/** The spaces one door closes: those it is shared with, or the one. */
export function behindDoor(seen: Recognition, path: SketchPath): readonly RecognizedCell[] {
  const cell = seen.cells.find(c => c.path === path), name = cell?.cell.shared;
  return !cell ? [] : name ? seen.cells.filter(c => c.cell.shared === name) : [cell];
}

/** How a space closes, set: on every space its door closes, as the one door it is. A door of another kind keeps its style
 * and handle, not how the old one opened. `apart`: a door of its own for each space. */
export function setDoor(drawing: SketchDrawing, seen: Recognition, path: SketchPath, patch: SketchDoor, apart = false): SketchDrawing {
  const cells = behindDoor(seen, path), rects = new Map(cells.map(c => { const r = c.leafRect ?? c.rect; return [`${r.x0}:${r.y0}`, { r, cell: c.cell }]; }));
  return [...rects.values()].reduce((d, { r, cell }) => markFront(d, r, { ...patch, ...hungAs(cell, patch), ...(apart || patch.front === 'open' ? { shared: undefined } : {}) }), drawing);
}
function hungAs(cell: SketchCell, patch: SketchDoor): SketchDoor {
  const { hung } = cell, other = patch.front !== undefined && patch.front !== cell.front;
  if (!hung || patch.front === undefined && !('glass' in patch)) return {};
  const { type, decor, ...door } = hung.door ?? {}, keep: LeafSettings = { ...door, ...(type && !other ? { type } : {}), ...(decor && !('glass' in patch) ? { decor } : {}) };
  const next = { ...(Object.keys(keep).length ? { door: keep } : {}), ...(hung.leaves && !other ? { leaves: hung.leaves } : {}) };
  return { hung: patch.front === 'open' || !Object.keys(next).length ? undefined : next };
}
