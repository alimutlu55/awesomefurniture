import { doorBuildProblem } from '../../../doors/domain/door-build';
import type { SketchCell, SketchItem, SketchPath, SketchRect } from '../../../design/domain/sketch/sketch';
import { boardOf, markSpace, movePanel, panelGaps, removePanel } from '../../domain/sketch/sketch-panels';
import { defaultCount, fillRange } from '../../../furniture/domain/sketch/sketch-rules';
import { itemName, quickFills, type QuickFills } from '../../../furniture/domain/sketch/sketch-fittings';
import { editBoards } from '../../domain/sketch/sketch-keep';
import { behindDoor, carryBoard, clearAround, setDoor, type CarryEdit } from '../../domain/sketch/sketch-carry';
import { asBoard, copyBoard, copyFitting, landFitting, putFitting, sizeFitting, takeHold, withoutFitting } from '../../domain/sketch/sketch-place';
import { cellOfPath, findObject, type SketchPiece } from '../../domain/sketch/sketch-objects';
import type { OffersFitting } from '../../../furniture/domain/wardrobe/fitting-offer';
import { measureNumber } from '../../../kit/presentation/editor-format.js';
import { boardMenuMarkup, fittingMenuMarkup, spaceChoice, spaceMenuMarkup } from './sketch-front-menu';
import { isLeafProblem, newProblem, type SketchDesk } from './sketch-desk';
import { requireStudioCtx, type StudioContext } from '../../../catalogue/domain/studio-context';

/**
 * What is picked, and everything done to it other than by hand: its panel (sketch-front-menu.ts), the sizes typed there,
 * Duplicate, Remove, and the arrow keys. A shelf a space spreads is a board from the first change to it; picking it
 * changes nothing.
 */
const NO_FILLS: QuickFills = { shelves: false, drawers: false, rail: false };
const cm = (v: number) => measureNumber(Math.round(v * 10) / 10);

export function createSketchPicked({ studioCtx, desk, offers }: { desk: SketchDesk; offers: OffersFitting } & { readonly studioCtx: StudioContext }) {
  requireStudioCtx(studioCtx, 'createSketchPicked');
  const cell = () => desk.read().seen.cells.find(c => c.path === desk.picked().cell);
  const thing = () => { const { piece } = desk.read(); return piece ? findObject(studioCtx, piece, desk.picked().item) : undefined; };
  /** The picked board, as a board of a drawing: the one drawn, or a shelf of an even set as one. */
  function board(): { piece: SketchPiece; id: string } | null {
    const { piece } = desk.read(), { panel, item } = desk.picked();
    return !piece ? null : panel ? { piece, id: panel } : item && thing()?.board ? asBoard(studioCtx, piece, item) : null;
  }
  const refused = (next: ReturnType<SketchDesk['drawing']>) => newProblem(desk, next);

  // Test exactly the drawing a tap would commit, including shared doors.
  // Readings are immutable, so panning the sheet needn't rebuild the hardware.
  const trials = new WeakMap<ReturnType<SketchDesk['read']>, Map<string, boolean>>();
  function fitsDoor(path: SketchPath, patch: Partial<SketchCell>, apart = false) {
    const current = desk.read(), key = JSON.stringify([path, patch, apart]);
    let cache = trials.get(current);
    if (!cache) { cache = new Map(); trials.set(current, cache); }
    if (!cache.has(key)) {
      const after = desk.read(setDoor(desk.drawing(), current.seen, path, patch, apart));
      cache.set(key, !!after.design && !after.problems.length && !doorBuildProblem(studioCtx, after.design));
    }
    return cache.get(key)!;
  }

  function markup(): string | null {
    const { seen, problems, design, piece } = desk.read(), space = cell(), o = thing();
    if (space) return spaceMenuMarkup(space.cell, space.rect, problems.find(p => p.path === space.path || space.parent !== undefined && p.path === space.parent)?.message,
      design ? quickFills(studioCtx, design, space.room, offers) : NO_FILLS, behindDoor(seen, space.path).length, (patch, apart) => fitsDoor(space.path, patch, apart));
    if (o?.item && piece) return fittingMenuMarkup(itemName(o.item), o.item.h, clearAround(studioCtx, piece, cellOfPath(piece, o.cell)!, o.rect));
    const b = board(), id = b?.id ?? desk.picked().panel, drawing = b?.piece.drawing ?? desk.drawing(), panel = drawing.panels.find(p => p.id === id);
    return panel ? boardMenuMarkup(panel.axis, (b?.piece.seen ?? seen).roles.get(panel.id), panelGaps(drawing, panel.id)) : null;
  }
  /** Where what is picked stands, for its panel to go beside. */
  function rect(): SketchRect | null {
    const { panel } = desk.picked(), p = panel ? desk.drawing().panels.find(x => x.id === panel) : undefined, t = boardOf(desk.drawing());
    return cell()?.rect ?? thing()?.rect ?? (!p ? null : p.axis === 'v' ? { x0: p.at - t / 2, x1: p.at + t / 2, y0: p.from, y1: p.to } : { x0: p.from, x1: p.to, y0: p.at - t / 2, y1: p.at + t / 2 });
  }

  /** What a space holds or how it closes: counts kept within what fits, a door set on every space it closes. `freely`: made
   * even if the space still has a problem (a fitting taken out of one that holds too much). */
  function setCell(path: SketchPath, patch: Partial<SketchCell>, freely = false) {
    const { seen } = desk.read(), c = seen.cells.find(x => x.path === path), drawing = desk.drawing();
    if (!c) return;
    if (patch.front !== undefined || patch.hinge !== undefined || 'glass' in patch) {
      if (patch.front === 'open' || fitsDoor(path, patch)) desk.commit(setDoor(drawing, seen, path, patch), desk.picked());
      return;
    }
    const t = boardOf(drawing), h = c.room.y1 - c.room.y0, next = { ...c.cell, ...patch }, range = fillRange(next.fill, h, t);
    if (next.fill === 'shelves' || next.fill === 'drawers') {
      if (!range) { desk.say(`This space is too low for ${next.fill}.`); return; }
      next.count = Math.min(range[1], Math.max(range[0], next.count ?? defaultCount(next.fill, h, t) ?? range[0]));
    }
    const result = markSpace(drawing, c.rect, { ...patch, ...(next.count !== undefined ? { count: next.count } : {}) });
    // A choice the space cannot take is not made: the reason is said instead (a rail too low, drawers too narrow).
    const after = desk.read(result), now = after.seen.cells.find(x => x.rect.x0 === c.rect.x0 && x.rect.y0 === c.rect.y0);
    const wrong = after.seen.sketch && now && !freely ? after.problems.find(p => p.path === now.path && !isLeafProblem(p)) : undefined;
    if (wrong) { desk.say(wrong.message); return; }
    desk.commit(result, desk.picked());
  }

  function remove() {
    const { piece } = desk.read(), { panel } = desk.picked(), o = thing();
    if (o?.item && piece) { desk.commit(withoutFitting(studioCtx, piece, o).drawing, {}); return; }
    const b = board();
    if (!b) { if (panel) desk.commit(removePanel(desk.drawing(), panel), {}); return; }
    const kept = editBoards(studioCtx, b.piece, d => removePanel(d, b.id));
    if (kept.ok === true) desk.commit(kept.drawing, {}); else desk.say(kept.message);
  }
  function duplicate() {
    const { piece } = desk.read(), o = thing();
    if (!piece) return;
    if (o?.item) {
      const held = takeHold(studioCtx, piece, o), landing = copyFitting(studioCtx, held.piece, held.ref);
      if (landing.ok === false) { desk.say(landing.message); return; }
      const { drawing, ref } = putFitting(studioCtx, landing);
      if (landing.cell.cell.front !== 'open') desk.showInside();
      desk.commit(drawing, { item: ref });
      return;
    }
    const b = board(), copy = b && copyBoard(studioCtx, b.piece, b.id);
    if (!copy) return;
    if (!('kept' in copy)) desk.say(copy.message);
    else if (copy.kept.ok === false) desk.say(copy.kept.message);
    else desk.commit(copy.kept.drawing, { panel: copy.panel.id });
  }
  /** A picked board carried by `by` centimetres, as far as it goes. */
  function carryBy(by: number) {
    const b = board();
    if (!b) return;
    const p = b.piece.drawing.panels.find(x => x.id === b.id)!, edit: CarryEdit = (d, v) => desk.fit(movePanel(d, b.id, v, 0).drawing);
    const { drawing, stopped } = carryBoard(studioCtx, b.piece, b.id, edit, p.at, p.at + by, refused);
    desk.commit(drawing, { panel: b.id });
    if (stopped) desk.say(stopped, false);
  }
  /** A picked fitting moved by so much, exactly, inside its space; or why it goes no further. */
  function shiftBy(by: number) {
    const { piece } = desk.read(), o = thing();
    if (!piece || !o?.item) return;
    const held = takeHold(studioCtx, piece, o), mid = { x: (o.rect.x0 + o.rect.x1) / 2, y: (o.rect.y0 + o.rect.y1) / 2 };
    const landing = landFitting(studioCtx, withoutFitting(studioCtx, held.piece, held.ref), o.item, { x: o.rect.x0, y: o.rect.y0 + by }, mid, { tolerance: 0, least: o.item.h });
    if (landing.ok === false) { desk.say(landing.message); return; }
    const { drawing, ref } = putFitting(studioCtx, landing);
    if (Math.abs(landing.rect.y0 - o.rect.y0) > .04) desk.commit(drawing, { item: ref });
    if (Math.abs(landing.rect.y0 - o.rect.y0 - by) > .06) desk.say('It goes no further here.', false);
  }

  return {
    markup, rect, remove, duplicate, setCell,
    /** A click in the panel. */
    click(target: HTMLElement) {
      const space = cell(), choice = spaceChoice(target, space?.cell);
      if (!choice) return;
      if (choice.kind === 'close') desk.pick({});
      else if (choice.kind === 'remove') remove();
      else if (choice.kind === 'copy') duplicate();
      else if (choice.kind === 'space') desk.pick({ cell: desk.picked().item?.cell });
      else if (choice.kind === 'apart') { if (space && fitsDoor(space.path, {}, true)) desk.commit(setDoor(desk.drawing(), desk.read().seen, space.path, {}, true), desk.picked()); }
      else if (space) setCell(space.path, choice.cell, !!target.closest('[data-take-out]'));
    },
    /** A size typed in the panel: true when it was the panel's. */
    change(input: HTMLInputElement, value: number): boolean {
      const { gap, fit } = input.dataset;
      if (!gap && !fit) return false;
      input.blur();
      const { piece } = desk.read(), o = thing();
      if (gap) {
        const b = board(), drawing = b?.piece.drawing ?? desk.drawing(), now = panelGaps(drawing, b?.id ?? desk.picked().panel ?? '')[gap as 'before' | 'after'];
        if (b && now !== null) carryBy(gap === 'before' ? value - now : now - value);
      } else if (piece && o?.item) {
        if (fit === 'height') {
          const held = takeHold(studioCtx, piece, o), next = sizeFitting(studioCtx, piece, o, 'top', o.rect.y0 + value, 0);
          desk.commit(next, { item: held.ref });
          const made = thing()?.item?.h;
          if (made !== undefined && Math.abs(made - value) > .06) desk.say(`Made ${cm(made)} cm, the ${made < value ? 'most' : 'least'} it can be here.`, false);
        } else { const { below, above } = clearAround(studioCtx, piece, cellOfPath(piece, o.cell)!, o.rect); shiftBy(fit === 'below' ? value - below : above - value); }
      }
      return true;
    },
    /** The arrow keys: what is picked goes that way, a centimetre or ten. */
    nudge(dx: number, dy: number) {
      const b = thing()?.item ? null : board(), p = b?.piece.drawing.panels.find(x => x.id === b.id);
      if (p) { const by = p.axis === 'v' ? dx : dy; if (by) carryBy(by); } else if (dy) shiftBy(dy);
    },
    /** The picked fitting as something to copy. */
    copied(): SketchItem | undefined { return thing()?.item; },
    thing,
  };
}
