import { snapToleranceCm } from '../../../basics/domain/geometry/alignment';
import { mm, type SketchItem, type SketchRect } from '../../../design/domain/sketch/sketch';
import { boardOf, movePanel, panelEndNear, panelNear, removePanel, stretchPanel, type SketchDrawing } from '../../domain/sketch/sketch-panels';
import { editBoards } from '../../domain/sketch/sketch-keep';
import { carryBoard, clearAround, type Carried, type CarryEdit } from '../../domain/sketch/sketch-carry';
import { asBoard, boardAcross, holdHeight, landFitting, newFitting, putFitting, sizeFitting, spaceAt, takeHold, withoutFitting, type Landing, type NoLanding, type Point } from '../../domain/sketch/sketch-place';
import { cellOfPath, findObject, holdOf, objectsOf, type ObjectRef, type SketchObject, type SketchPiece } from '../../domain/sketch/sketch-objects';
import type { SketchScene } from './sketch-canvas';
import type { createSketchCorners } from './sketch-corners';
import { isFrameBoard, newProblem, type SketchDesk } from './sketch-desk';
import type { createSketchInk } from './sketch-ink';
import type { createSketchView } from './sketch-view';
import type { KitThing } from './sketch-kit';
import type { SketchSheetPorts } from './sketch-sheet.ports';
import { requireStudioCtx, type StudioContext } from '../../../catalogue/domain/studio-context';

/**
 * The hands on the drawing. With Draw the pen draws, and a fitting pressed on is taken hold of; with Move anything is, and
 * the sheet is moved by what is empty; with Erase what is touched is taken out. Whatever is held shows where it will stand
 * as it is moved, and letting go puts it exactly there, or back where it was with the reason.
 */
type Held =
  | { kind: 'ink'; touch: boolean; path: Point[] }
  /** Pressed on something that comes along once the hand moves; let go before that, it was a tap. */
  | { kind: 'press'; touch: boolean; at: Point; begin: (p: Point) => Held }
  /** A board moved, or one of its ends. Before the boards make a piece (`piece` null) nothing holds it back. */
  | { kind: 'board'; touch: boolean; id: string; piece: SketchPiece | null; along: 'x' | 'y'; edit: CarryEdit; offset: number; last: Carried }
  | { kind: 'fitting'; touch: boolean; piece: SketchPiece; item: SketchItem; grip: Point; from?: SketchObject | undefined; fresh?: boolean; landing?: Landing | NoLanding | undefined; path: Point[] }
  | { kind: 'size'; touch: boolean; piece: SketchPiece; ref: ObjectRef; edge: 'top' | 'bottom'; offset: number; next: SketchDrawing }
  | { kind: 'erase'; touch: boolean; next: SketchDrawing; at: Point; moved: boolean }
  | { kind: 'place'; touch: boolean } | { kind: 'pan'; client: Point } | { kind: 'pinch' } | { kind: 'curve' };
type Ghost = NonNullable<NonNullable<SketchScene['preview']>['ghost']>;

/** How near the floor of a space, or the top of what is in it, a fitting let go stands on it, cm. */
const REST = 8;
/** A finger covers what it holds: a new fitting is held this far over it, px. */
const OVER_FINGER = 46;

export interface SketchHandsPorts {
  /** The studio's items, by id: what the lookups read. */
  readonly studioCtx: StudioContext;
  readonly svg: SVGSVGElement;
  readonly lifetime: SketchSheetPorts['lifetime'];
  readonly desk: SketchDesk;
  readonly view: ReturnType<typeof createSketchView>;
  readonly corners: ReturnType<typeof createSketchCorners>;
  readonly ink: ReturnType<typeof createSketchInk>;
  /** A stroke drawn: read, and what it means kept. */
  inked(path: readonly Point[], touch: boolean): void;
  /** Where a stroke would put its board if the pen lifted now, or nothing. */
  foresee(path: readonly Point[], touch: boolean): SketchScene['preview'];
  /** What was taken in hand from the cards, and that it is put. */
  inHand(): KitThing | null;
  putBack(): void;
  /** The view was moved by hand. */
  looked(): void;
}

export function createSketchHands({ svg, lifetime, desk, view, corners, ink, inked, foresee, inHand, putBack, looked, studioCtx }: SketchHandsPorts) {
  requireStudioCtx(studioCtx, 'createSketchHands');
  let held: Held | null = null, hover: Point | undefined, tapped = -Infinity, foreseeing = false;
  const pointers = new Map<number, Point>();
  const tolerance = (touch = false) => snapToleranceCm(1 / view.px(), touch);
  const reach = (touch = false) => (touch ? 26 : 10) * view.px();
  const hit = (touch = false) => Math.max(tolerance(touch), reach(touch) / 2);
  const slack = (touch: boolean) => (touch ? 10 : 4) * view.px();

  /** What is at a point that a person can see there: behind a shut door nothing is, until See inside. */
  function thingAt(p: Point, touch: boolean): SketchObject | undefined {
    const { piece } = desk.read();
    if (!piece) return undefined;
    const all = objectsOf(studioCtx, piece).filter(o => desk.insideShown() || cellOfPath(piece, o.cell)?.cell.front === 'open');
    const item = all.find(o => o.item && inside(holdOf(o), p)), by = hit(touch) / (item ? 3 : 1);
    return all.find(o => o.board && inside(pad(o.rect, by), p)) ?? item;
  }
  /** The board at a point. Pressed on a fitting, only a board right under the point comes before it. */
  const boardAt = (p: Point, touch: boolean) => panelNear(desk.drawing(), p.x, p.y, hit(touch) / (thingAt(p, touch)?.item ? 3 : 1));
  /** The edge of the picked fitting under a point: dragged, it makes it taller or lower. */
  function edgeAt(p: Point, touch: boolean): 'top' | 'bottom' | undefined {
    const { piece } = desk.read(), o = piece && findObject(studioCtx, piece, desk.picked().item);
    if (!o?.item || p.x < o.rect.x0 || p.x > o.rect.x1) return undefined;
    const by = Math.min(reach(touch), (o.rect.y1 - o.rect.y0) / 3);
    return Math.abs(p.y - o.rect.y1) <= by ? 'top' : Math.abs(p.y - o.rect.y0) <= by ? 'bottom' : undefined;
  }
  const refused = (next: SketchDrawing) => newProblem(desk, next);

  function holdBoard(piece: SketchPiece | null, id: string, p: Point, touch: boolean): Held {
    const drawing = piece?.drawing ?? desk.drawing(), panel = drawing.panels.find(x => x.id === id)!, along = panel.axis === 'v' ? 'x' : 'y';
    const edit: CarryEdit = (d, v, free) => desk.fit(movePanel(d, id, v, free ? 0 : tolerance(touch)).drawing);
    return { kind: 'board', touch, id, piece, along, edit, offset: p[along] - panel.at, last: { drawing, at: panel.at } };
  }
  function holdFitting(o: SketchObject, p: Point, touch: boolean, copy: boolean): Held {
    const { piece, ref } = takeHold(studioCtx, desk.read().piece!, o);
    return { kind: 'fitting', touch, piece: copy ? piece : withoutFitting(studioCtx, piece, ref), item: o.item!, grip: { x: p.x - o.rect.x0, y: p.y - o.rect.y0 }, from: o, path: [p] };
  }

  /** Where what is held would stand, drawn there; where it cannot, drawn at the hand with the reason. */
  function carry(h: Extract<Held, { kind: 'fitting' }>, p: Point) {
    h.path.push(p);
    const at = { x: p.x - h.grip.x, y: p.y - h.grip.y }, landing = h.landing = landFitting(studioCtx, h.piece, h.item, at, p, { tolerance: tolerance(h.touch), rest: REST, fill: h.fresh });
    const width = h.item.w ?? (h.from ? h.from.rect.x1 - h.from.rect.x0 : 50);
    const ghost: Ghost = landing.ok ? { item: landing.item, rect: landing.rect, gaps: clearAround(studioCtx, landing.piece, landing.cell, landing.rect) }
      : { item: h.item, rect: { x0: at.x, x1: at.x + width, y0: at.y, y1: at.y + h.item.h }, bad: !!landing.cell };
    desk.show(landing.ok ? landing.piece.drawing : h.piece.drawing, { ghost, guides: landing.ok ? landing.guides : [] }, landing.ok === true ? undefined : { message: landing.message, bad: !!landing.cell });
  }
  function letFittingGo(h: Extract<Held, { kind: 'fitting' }>) {
    const { landing, from } = h;
    if (!landing) { desk.show(null); return; }
    if (landing.ok === false) { desk.show(null); desk.say(landing.message); return; }
    const same = from && landing.cell.rect.x0 === cellOfPath(desk.read().piece!, from.cell)?.rect.x0 && (['x0', 'x1', 'y0', 'y1'] as const).every(k => Math.abs(landing.rect[k] - from.rect[k]) < .05);
    if (same) {
      desk.show(null);
      // Drawn across with the pen rather than carried: a line over a fitting is a board beside it.
      const a = h.path[0]!, b = h.path.at(-1)!, w = from.rect.x1 - from.rect.x0;
      if (desk.tool() === 'draw' && Math.abs(b.x - a.x) > .35 * w && Math.abs(b.y - a.y) < .2 * w) inked(h.path, h.touch);
      return;
    }
    const { drawing, ref } = putFitting(studioCtx, landing);
    if (landing.cell.cell.front !== 'open') desk.showInside();
    desk.commit(drawing, { item: ref });
  }

  /** A thing from the cards over the drawing: a board shown right across the space it is over, a fitting where it lands. */
  let fresh: Extract<Held, { kind: 'fitting' }> | null = null;
  const boardHeld = (piece: SketchPiece, axis: 'h' | 'v', p: Point, touch: boolean) => boardAcross(studioCtx, piece, axis, p, tolerance(touch));
  function offer(thing: KitThing, p: Point, touch: boolean) {
    const { piece } = desk.read();
    if (!piece) return;
    if ('board' in thing) {
      const put = boardHeld(piece, thing.board, p, touch);
      if ('kept' in put && put.kept.ok) { desk.show(put.kept.drawing, { panel: put.panel }); return; }
      const half = thing.board === 'h' ? 25 : 40, at = thing.board === 'h' ? p.y : p.x, mid = thing.board === 'h' ? p.x : p.y;
      const message = 'kept' in put ? (put.kept.ok === true ? '' : put.kept.message) : put.message;
      desk.show(null, { panel: { id: 'held', axis: thing.board, at, from: mid - half, to: mid + half }, bad: !!spaceAt(piece, p) }, { message, bad: !!spaceAt(piece, p) });
      return;
    }
    if (fresh?.piece.drawing !== piece.drawing || fresh.item.k !== thing.fitting) {
      const item = newFitting(studioCtx, piece, thing.fitting);
      fresh = { kind: 'fitting', fresh: true, touch, piece, item, grip: { x: (item.w ?? 50) / 2, y: holdHeight(item) }, path: [] };
    }
    carry(fresh, p);
  }
  function put(thing: KitThing, p: Point, touch: boolean) {
    const { piece } = desk.read();
    if (!piece) return;
    if ('board' in thing) {
      const at = boardHeld(piece, thing.board, p, touch);
      if ('kept' in at && at.kept.ok) desk.commit(at.kept.drawing, { panel: at.panel.id });
      else { desk.show(null); desk.say('kept' in at ? (at.kept.ok === true ? '' : at.kept.message) : at.message); }
      return;
    }
    offer(thing, p, touch);
    const h = fresh;
    fresh = null;
    if (h) letFittingGo(h);
  }

  /** What the eraser touches goes: a fitting, a shelf or an upright; pressed on its own, also a door or a side. */
  function rub(h: Extract<Held, { kind: 'erase' }>, p: Point, pressed: boolean) {
    const { piece, seen } = desk.read(h.next);
    const panel = panelNear(h.next, p.x, p.y, hit(h.touch) / 2);
    if (panel && (!piece || pressed || seen.roles.get(panel.id) === 'inner')) {
      if (!piece) { h.next = removePanel(h.next, panel.id); return; }
      const kept = editBoards(studioCtx, piece, d => removePanel(d, panel.id));
      if (kept.ok === true) h.next = kept.drawing; else if (pressed) desk.say(kept.message);
      return;
    }
    if (!piece) return;
    const o = objectsOf(studioCtx, piece).filter(x => desk.insideShown() || cellOfPath(piece, x.cell)?.cell.front === 'open').find(x => inside(x.board ? pad(x.rect, hit(h.touch) / 2) : holdOf(x), p));
    if (!o) return;
    if (o.item) { h.next = withoutFitting(studioCtx, piece, o).drawing; return; }
    const board = asBoard(studioCtx, piece, o), kept = board && editBoards(studioCtx, board.piece, d => removePanel(d, board.id));
    if (kept?.ok) h.next = kept.drawing;
  }

  /** What a press begins. */
  function press(p: Point, touch: boolean, ev: PointerEvent): Held {
    const tool = desk.tool(), now = desk.read(), picked = desk.picked(), drawing = desk.drawing();
    if (inHand()) return { kind: 'place', touch };
    if (tool === 'erase') { const h: Held = { kind: 'erase', touch, next: drawing, at: p, moved: false }; rub(h, p, true); desk.show(h.next); return h; }
    const edge = edgeAt(p, touch);
    if (edge) {
      const { piece, ref } = takeHold(studioCtx, now.piece!, picked.item!), o = findObject(studioCtx, piece, ref)!;
      return { kind: 'press', touch, at: p, begin: () => ({ kind: 'size', touch, piece, ref, edge, offset: p.y - (edge === 'top' ? o.rect.y1 : o.rect.y0), next: desk.drawing() }) };
    }
    const own = picked.panel ? drawing.panels.find(x => x.id === picked.panel) : undefined, end = own && !isFrameBoard(now.seen, own.id) && panelEndNear(own, p.x, p.y, reach(touch), boardOf(drawing));
    if (own && end) return stretching(now.piece, own.id, end, touch);
    if (corners.down(p, reach(touch))) return { kind: 'curve' };
    const panel = boardAt(p, touch);
    if (panel && (tool === 'move' || panel.id === picked.panel)) return { kind: 'press', touch, at: p, begin: () => holdBoard(now.piece, panel.id, p, touch) };
    const thing = panel ? undefined : thingAt(p, touch);
    if (thing?.item) return { kind: 'press', touch, at: p, begin: () => holdFitting(thing, p, touch, ev.altKey) };
    if (thing && now.piece && (tool === 'move' || picked.item?.ref === thing.ref && picked.item.cell === thing.cell)) {
      return { kind: 'press', touch, at: p, begin: () => { const board = asBoard(studioCtx, now.piece!, thing); return board ? holdBoard(board.piece, board.id, p, touch) : { kind: 'pinch' }; } };
    }
    if (tool === 'move') { const client = { x: ev.clientX, y: ev.clientY }; return { kind: 'press', touch, at: p, begin: () => ({ kind: 'pan', client }) }; }
    ink.hush(); ink.start(ev.clientX, ev.clientY);
    return { kind: 'ink', touch, path: [p] };
  }
  function stretching(piece: SketchPiece | null, id: string, end: 'from' | 'to', touch: boolean): Held {
    const drawing = desk.drawing(), panel = drawing.panels.find(x => x.id === id)!, edit: CarryEdit = (d, v, free) => stretchPanel(d, id, end, v, free ? 0 : tolerance(touch)).drawing;
    return { kind: 'board', touch, id, piece, along: panel.axis === 'v' ? 'y' : 'x', edit, offset: 0, last: { drawing, at: panel[end] } };
  }

  function move(h: Held, p: Point, ev: PointerEvent) {
    if (h.kind === 'press') {
      if (Math.hypot(p.x - h.at.x, p.y - h.at.y) <= slack(h.touch)) return;
      held = h.begin(p);
      svg.style.cursor = 'grabbing';
      move(held, p, ev);
    } else if (h.kind === 'ink') {
      for (const c of ev.getCoalescedEvents?.() ?? [ev]) { h.path.push(view.toWorld(c.clientX, c.clientY)); ink.add(c.clientX, c.clientY); }
      if (!foreseeing) { foreseeing = true; lifetime.frame(() => { foreseeing = false; if (held === h) desk.show(null, foresee(h.path, h.touch)); }); }
    } else if (h.kind === 'board') {
      const to = mm(p[h.along] - h.offset);
      h.last = h.piece ? carryBoard(studioCtx, h.piece, h.id, h.edit, h.last.at, to, refused) : { drawing: h.edit(desk.drawing(), to, false), at: to };
      const { drawing, stopped } = h.last;
      desk.show(drawing, { panel: drawing.panels.find(x => x.id === h.id) }, stopped ? { message: stopped, bad: false } : undefined);
    } else if (h.kind === 'fitting') carry(h, p);
    else if (h.kind === 'size') {
      h.next = sizeFitting(studioCtx, h.piece, h.ref, h.edge, p.y - h.offset, tolerance(h.touch));
      const { piece } = desk.read(h.next), o = piece && findObject(studioCtx, piece, h.ref);
      desk.show(h.next, o?.item ? { ghost: { item: o.item, rect: o.rect, gaps: clearAround(studioCtx, piece!, cellOfPath(piece!, o.cell)!, o.rect) } } : undefined);
    } else if (h.kind === 'erase') {
      const steps = Math.max(1, Math.ceil(Math.hypot(p.x - h.at.x, p.y - h.at.y) / (4 * view.px())));
      if (!h.moved && steps < 2) return;
      h.moved = true;
      for (let k = 1; k <= steps; k++) rub(h, { x: h.at.x + (p.x - h.at.x) * k / steps, y: h.at.y + (p.y - h.at.y) * k / steps }, false);
      h.at = p;
      desk.show(h.next);
    } else if (h.kind === 'place') { const thing = inHand(); if (thing) offer(thing, p, h.touch); }
    else if (h.kind === 'pan') { view.panBy(ev.clientX - h.client.x, ev.clientY - h.client.y); h.client = { x: ev.clientX, y: ev.clientY }; desk.redraw(); }
    else if (h.kind === 'curve') { if (corners.move(p, tolerance(ev.pointerType === 'touch'))) desk.redraw(); }
  }

  function letGo(h: Held, p: Point) {
    if (h.kind === 'press') tap(p, h.touch);
    else if (h.kind === 'ink') {
      const first = h.path[0]!;
      h.path.push(p);
      // A press that stays within a fingertip is a tap.
      if (h.path.every(q => Math.hypot(q.x - first.x, q.y - first.y) <= slack(h.touch) * 1.25)) { ink.drop(); tap(p, h.touch); } else { desk.show(null); inked(h.path, h.touch); }
    } else if (h.kind === 'board') { const { drawing, stopped } = h.last; desk.commit(drawing, { panel: h.id }); if (stopped) desk.say(stopped, false); }
    else if (h.kind === 'fitting') letFittingGo(h);
    else if (h.kind === 'size') desk.commit(h.next, { item: h.ref });
    else if (h.kind === 'erase') {
      const door = desk.read().seen.cells.find(c => inside(c.rect, p));
      if (h.next === desk.drawing() && !h.moved && door && door.cell.front !== 'open') erasedDoor(door.path); else desk.commit(h.next, {});
    } else if (h.kind === 'place') { const thing = inHand(); putBack(); if (thing) put(thing, p, h.touch); }
    else if (h.kind === 'curve') { corners.up(); desk.redraw(); }
    else desk.show(null);
  }
  let erasedDoor: (path: string) => void = () => {};

  /** A tap picks what is there: a curved corner, a board, a fitting, or else the space. What is picked already gives way to
   * its space, and a space picked twice is let go. */
  function tap(p: Point, touch: boolean) {
    if (touch) tapped = performance.now();
    if (corners.tap(p, reach(touch))) { desk.pick({}); return; }
    const picked = desk.quiet() ? {} : desk.picked(), panel = boardAt(p, touch);
    if (panel) { desk.pick(picked.panel === panel.id ? {} : { panel: panel.id }); return; }
    const thing = thingAt(p, touch), space = desk.read().seen.cells.find(c => inside(c.rect, p));
    if (thing && !(picked.item?.cell === thing.cell && picked.item.ref === thing.ref) && !(picked.cell === thing.cell)) desk.pick({ item: { cell: thing.cell, ref: thing.ref } });
    else desk.pick(space && picked.cell !== space.path ? { cell: space.path } : {});
  }

  /** The pointer says what a press would do here. */
  function pointAt(p: Point) {
    const tool = desk.tool(), thing = inHand() ? undefined : thingAt(p, false), panel = boardAt(p, false);
    const grab = !inHand() && tool !== 'erase' && (edgeAt(p, false) ? 'ns-resize' : panel && (tool === 'move' || panel.id === desk.picked().panel) ? panel.axis === 'v' ? 'ew-resize' : 'ns-resize'
      : panel ? undefined : thing?.item ? 'grab' : thing && tool === 'move' ? 'ns-resize' : undefined);
    svg.style.cursor = grab || (inHand() ? 'copy' : tool === 'move' ? 'default' : tool === 'erase' ? 'cell' : 'crosshair');
  }

  function drop() { held = null; fresh = null; ink.drop(); corners.cancel(); desk.show(null); desk.redraw(); }
  lifetime.listen(svg, 'pointerdown', (e: Event) => {
    const ev = e as PointerEvent, p = view.toWorld(ev.clientX, ev.clientY), touch = ev.pointerType === 'touch';
    looked();
    pointers.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });
    svg.setPointerCapture?.(ev.pointerId);
    ev.preventDefault();
    svg.focus({ preventScroll: true });
    if (pointers.size === 2) { drop(); held = { kind: 'pinch' }; view.pinchStart([...pointers.values()]); return; }
    if (pointers.size > 2) return;
    held = ev.button === 1 ? { kind: 'pan', client: { x: ev.clientX, y: ev.clientY } } : press(p, touch, ev);
  });
  lifetime.listen(svg, 'pointermove', (e: Event) => {
    const ev = e as PointerEvent, p = view.toWorld(ev.clientX, ev.clientY);
    hover = p;
    if (!pointers.has(ev.pointerId)) {
      pointAt(p);
      const thing = inHand();
      if (thing) offer(thing, p, false); else desk.show(null);
      return;
    }
    pointers.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });
    if (held?.kind === 'pinch') { view.pinchMove([...pointers.values()]); desk.redraw(); } else if (held) move(held, p, ev);
  });
  const end = (cancelled: boolean) => (e: Event) => {
    const ev = e as PointerEvent;
    if (!pointers.delete(ev.pointerId) || pointers.size > 0) return;
    const h = held;
    held = null;
    if (!h) return;
    if (cancelled || h.kind === 'pinch' || h.kind === 'pan') { drop(); return; }
    letGo(h, view.toWorld(ev.clientX, ev.clientY));
    pointAt(view.toWorld(ev.clientX, ev.clientY));
  };
  lifetime.listen(svg, 'pointerup', end(false));
  lifetime.listen(svg, 'pointercancel', end(true));
  lifetime.listen(svg, 'pointerleave', () => { hover = undefined; if (!held) desk.show(null); });

  const onPaper = (x: number, y: number) => { const b = svg.getBoundingClientRect(); return x > b.left && x < b.right && y > b.top && y < b.bottom; };
  return {
    get hover() { return hover; },
    /** The boards or the stroke held, for the rulers. */
    get held() { return held; },
    get busy() { return !!held && held.kind !== 'press'; },
    /** Given up (Esc): everything is as it was. */
    giveUp(): boolean { const was = !!held && held.kind !== 'pinch'; if (was) drop(); return was; },
    reset() { held = null; fresh = null; hover = undefined; pointers.clear(); },
    /** A click a touch makes after the tap that opened a panel lands on that panel: told apart by how soon it comes. */
    justTapped: () => performance.now() - tapped < 500,
    untapped() { tapped = -Infinity; },
    onErasedDoor(fn: (path: string) => void) { erasedDoor = fn; },
    /** Something dragged in from the cards, over the drawing: true once it shows there. */
    holdOver(thing: KitThing, x: number, y: number, touch: boolean): boolean {
      const up = touch ? OVER_FINGER : 0;
      if (!onPaper(x, y - up)) { desk.show(null); return false; }
      offer(thing, view.toWorld(x, y - up), touch);
      return true;
    },
    dropOver(thing: KitThing, x: number, y: number, touch: boolean) {
      const up = touch ? OVER_FINGER : 0;
      if (onPaper(x, y - up)) put(thing, view.toWorld(x, y - up), touch); else { fresh = null; desk.show(null); }
    },
    /** A copy of a fitting put where the pointer is, when it is over a space. */
    pasteAt(item: SketchItem): boolean {
      const { piece } = desk.read();
      if (!piece || !hover || !spaceAt(piece, hover)) return false;
      const h: Extract<Held, { kind: 'fitting' }> = { kind: 'fitting', touch: false, piece, item, grip: { x: (item.w ?? 50) / 2, y: holdHeight(item) }, path: [] };
      carry(h, hover);
      letFittingGo(h);
      return true;
    },
  };
}
const inside = (r: SketchRect, p: Point) => p.x >= r.x0 && p.x <= r.x1 && p.y >= r.y0 && p.y <= r.y1;
const pad = (r: SketchRect, by: number): SketchRect => ({ x0: r.x0 - by, x1: r.x1 + by, y0: r.y0 - by, y1: r.y1 + by });
