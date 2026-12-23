import { icon } from '../../kit/presentation/editor-format.js';
import { levelOnEdge, MEASURE_LEAST, MEASURE_ON, offEdge, offSurface, pointMeasure, straightened, type Point3 } from '../../basics/domain/geometry/space-measure';
import { lengthWithUnit } from '../../kit/presentation/length-unit-state';
import { createMeasureLoupe } from '../../kit/presentation/measure-loupe';
import { createMeasureMarks, type DrawnMeasure, type MeasureAim, type ScreenLine } from '../../furniture/presentation/measure-marks';

/** A corner, or a point on an edge, that the pointer is near: where, how near on screen (px), and the edge it is on. */
export interface MeasureHold { readonly point: Point3; readonly pixels: number; readonly edge: readonly [Point3, Point3] }
/** The room under the pointer: the point of the surface, which way it faces, and the corner and edge near it. */
export interface MeasurePoint { readonly point: Point3; readonly normal: Point3; readonly corner: MeasureHold | null; readonly edge: MeasureHold | null }
/** The point the pointer takes. */
interface Aimed extends MeasureAim { readonly normal: Point3 }
export interface MeasureToolPorts {
  /** The 3D view's box: the bar, the measures and the magnifier float over it. */
  readonly view: HTMLElement;
  /** Where Escape is heard. */
  readonly keys: Pick<EventTarget, 'addEventListener' | 'removeEventListener'>;
  readonly lifetime: { listen(target: Pick<EventTarget, 'addEventListener' | 'removeEventListener'>, type: string, listener: (event: Event) => void, options?: boolean): unknown };
  readonly picking: {
    /** The surface under the pointer, with the corner and the edge within `reach` px of it; `wide` also offers the faces beside it. */
    measureAt(event: PointerEvent, reach?: { corner: number; edge: number } | null, wide?: boolean): MeasurePoint | null;
    screenAt(point: Point3): { x: number; y: number; behind: boolean };
    screenLine(from: Point3, to: Point3): ScreenLine | null;
    viewCopy(into: HTMLCanvasElement): number;
  };
  /** Closes the settings panel, so the room can be reached. */
  closePanel(): void;
  /** A short tap felt in the hand, where the device gives one: a corner or an edge took the point, a measure was kept. */
  readonly feel?: (() => void) | undefined;
}

/** How near a corner and an edge take the point, and how near an end of a measure is taken up again (px): a finger's, a mouse's. */
const FINGER = { corner: 18, edge: 12, end: 26, tap: 8 }, MOUSE = { corner: 12, edge: 9, end: 13, tap: 4 };
/** How near straight a measure is made level or plumb (px). */
const STRAIGHT = 8;
/** Slower than this (px a millisecond) the pointer is placing a point: the parts beside it are offered too. */
const SLOW = .6;
/** A finger slides as it lifts: where it was this long before (ms) is taken, if it barely moved since (px). */
const LIFT = 70, LIFT_SLIDE = 14;
/** How many steps Undo goes back. */
const MOST_UNDO = 60;

interface Kept { readonly id: number; from: Point3; to: Point3; readonly normal: Point3 }
interface Live {
  readonly id: number; readonly fixed: Point3; moving: Point3; readonly normal: Point3;
  /** The measure whose end was taken up again, and whether that end is its start. */
  readonly adjust: Kept | null; readonly start: boolean;
  readonly x: number; readonly y: number; readonly finger: boolean; moved: boolean; aim: MeasureAim; held: string; at: PointerEvent;
  readonly trail: { t: number; event: PointerEvent }[];
}

/**
 * Measure, a tool of More, as a tape held between two points: press on a surface, drag, and let go, and the length
 * stays drawn between the two points until Clear or Done. While a finger drags, a magnifier above it shows the point
 * being placed. The point takes the corner or edge of the part under it, or right beside it, that is near, and the end
 * of another measure; a measure nearly level or plumb is made so. An end of a kept measure can be dragged again, and
 * Undo takes back the last thing done to the measures (one drawn, an end moved, Clear), one step at a time. A tap
 * measures nothing; a press off every surface, and two fingers, still move the view. Nothing is changed or saved.
 */
export function createMeasureTool({ view, keys, lifetime, picking, closePanel, feel = () => { /* no haptics */ } }: MeasureToolPorts) {
  const doc = view.ownerDocument, win = doc.defaultView;
  const bar = doc.createElement('div');
  bar.className = 'piece-picker tool-mode'; bar.hidden = true; bar.setAttribute('role', 'toolbar'); bar.setAttribute('aria-label', 'Measure');
  bar.innerHTML = '<span class="tm-icon" aria-hidden="true">' + icon('measure') + '</span><span class="pp-count"><b>Measure</b><small data-tool-hint></small></span>'
    + '<button type="button" class="tm-undo" data-tool-undo hidden aria-label="Undo" title="Undo">' + icon('undo') + '</button>'
    + '<button type="button" class="tm-clear" data-tool-clear hidden>Clear</button><button type="button" class="pp-apply" data-tool-done>Done</button>';
  const clear = bar.querySelector<HTMLButtonElement>('[data-tool-clear]')!, back = bar.querySelector<HTMLButtonElement>('[data-tool-undo]')!, hint = bar.querySelector<HTMLElement>('[data-tool-hint]')!;
  const marks = createMeasureMarks({ view, screenAt: picking.screenAt, screenLine: picking.screenLine, text: lengthWithUnit });
  const loupe = createMeasureLoupe({ view, viewCopy: picking.viewCopy });
  view.append(bar);
  let active = false, frame = 0, count = 0, kept: Kept[] = [], live: Live | null = null, hover: MeasureAim | null = null;
  let pending: PointerEvent | null = null, queued = 0;
  /** The measures as they stood before each thing done to them, the latest last: what Undo goes back to. */
  let past: Kept[][] = [];
  const remember = () => { past.push(kept.map(k => ({ ...k }))); if (past.length > MOST_UNDO) past.shift(); };

  const canvasBox = () => (view.querySelector('canvas') ?? view).getBoundingClientRect();
  const onCanvas = (e: PointerEvent) => { const box = canvasBox(); return { x: e.clientX - box.left, y: e.clientY - box.top }; };
  const apart = (a: Point3, b: Point3) => { const p = picking.screenAt(a), q = picking.screenAt(b); return Math.hypot(p.x - q.x, p.y - q.y); };
  const reachOf = (e: PointerEvent) => e.pointerType === 'mouse' ? MOUSE : FINGER;

  /**
   * The point the pointer takes. The end of another measure that is near, so measures join end to end; else a corner;
   * else the nearest point of an edge; else the surface itself. Drawn from `fixed`, a point on an edge or a surface is
   * made level or plumb with it where it nearly is and stays on that edge or surface, and such a level point on an edge
   * is taken before a corner the pointer is no nearer to: a width drawn across a bay stays level past a shelf's corner.
   */
  function aimAt(event: PointerEvent, fixed: Point3 | null, own: Kept | null, wide: boolean): Aimed | null {
    const reach = reachOf(event), at = picking.measureAt(event, reach, wide);
    if (!at) return null;
    const pointer = onCanvas(event), normal = at.normal, away = (p: Point3) => { const spot = picking.screenAt(p); return spot.behind ? Infinity : Math.hypot(spot.x - pointer.x, spot.y - pointer.y); };
    let joined: Point3 | null = null, nearest = reach.corner;
    for (const other of kept) if (other !== own) for (const end of [other.from, other.to]) { const far = away(end); if (far <= nearest) { nearest = far; joined = end; } }
    if (joined) return { point: joined, normal, snap: 'corner', edge: null };
    const straight = (point: Point3, stays: (candidate: Point3) => boolean) => fixed ? straightened(fixed, point, (candidate, end) => stays(candidate) && apart(candidate, end) <= STRAIGHT) : point;
    if (at.edge) {
      const [a, b] = at.edge.edge, point = straight(at.edge.point, c => offEdge(c, a, b) < MEASURE_ON);
      if (!at.corner || (fixed && levelOnEdge(fixed, point, a, b) && away(point) <= at.corner.pixels)) return { point, normal, snap: 'edge', edge: at.edge.edge };
    }
    if (at.corner) return { point: at.corner.point, normal, snap: 'corner', edge: null };
    return { point: straight(at.point, c => offSurface(c, at.point, normal) < MEASURE_ON), normal, snap: null, edge: null };
  }
  const drawn = (): DrawnMeasure[] => {
    const now = live, rest = kept.filter(k => k !== now?.adjust).map(k => ({ ...k, live: false }));
    if (!now || (!now.moved && !now.adjust)) return rest;
    const from = now.start ? now.moving : now.fixed, to = now.start ? now.fixed : now.moving;
    // Under a finger the magnifier carries the length: the measure itself shows no label until it is let go.
    return [...rest, { id: now.id, from, to, normal: now.normal, live: now.moved, quiet: now.moved && now.finger, ...(now.moved ? { moving: now.start ? 'from' as const : 'to' as const } : {}) }];
  };
  function show() {
    const now = live;
    marks.show(drawn(), now ? (now.moved || !now.adjust ? now.aim : null) : hover);
    clear.hidden = !kept.length; back.hidden = !past.length;
    hint.textContent = kept.length ? 'Drag an end to move it' : 'Drag between two points';
    if (!now?.finger) { loupe.hide(); return; }
    // The magnifier: the point being placed at its middle, the edge that holds it, the measure so far.
    const box = view.getBoundingClientRect(), centre = picking.screenAt(now.aim.point), lines: { a: { x: number; y: number }; b: { x: number; y: number }; kind: 'edge' | 'measure' }[] = [];
    const edge = now.aim.snap === 'edge' && now.aim.edge ? picking.screenLine(now.aim.edge[0], now.aim.edge[1]) : null, tape = now.moved ? picking.screenLine(now.fixed, now.moving) : null;
    if (edge) lines.push({ a: edge.a, b: edge.b, kind: 'edge' });
    if (tape) lines.push({ a: tape.a, b: tape.b, kind: 'measure' });
    loupe.show({ finger: { x: now.at.clientX - box.left, y: now.at.clientY - box.top }, centre, lines, snapped: !!now.aim.snap,
      caption: now.moved ? lengthWithUnit(pointMeasure(now.fixed, now.moving).length) : '' });
  }
  function tick() { marks.place(); frame = win?.requestAnimationFrame(tick) ?? 0; }
  function render() {
    bar.hidden = marks.layer.hidden = !active;
    view.classList.toggle('picking', active);
    view.classList.toggle('measuring', active);
    if (active && win && !frame) frame = win.requestAnimationFrame(tick);
    if (!active && frame) { win?.cancelAnimationFrame(frame); frame = 0; }
  }
  function reset() { kept = []; past = []; live = null; hover = null; pending = null; show(); }
  /** Clear: every measure goes, and Undo brings them back. */
  function empty() { if (!kept.length) return; remember(); kept = []; live = null; pending = null; show(); }
  /** Undo: the measures as they stood before the last thing done to them. */
  function undo() { const before = live ? undefined : past.pop(); if (before) { kept = before; feel(); show(); } }
  function start() { active = true; reset(); closePanel(); render(); }
  function stop() { active = false; reset(); render(); }
  /** What holds the point, as a word to tell one hold from the next: the hand feels each new one once. */
  const holdOf = (aim: MeasureAim) => !aim.snap ? '' : aim.snap + (aim.edge ? aim.edge.flatMap(p => [p.x, p.y, p.z]).map(n => n.toFixed(1)).join() : [aim.point.x, aim.point.y, aim.point.z].map(n => n.toFixed(1)).join());

  /** A press while measuring: on an end of a measure it takes that end up again; on a surface it starts a measure there;
   * off every surface the drag turns the view. */
  function grab(event: PointerEvent): boolean {
    if (!active) return false;
    hover = null;
    const reach = reachOf(event), pointer = onCanvas(event), finger = event.pointerType !== 'mouse', seed = { x: event.clientX, y: event.clientY, finger, moved: false, at: event, trail: [] };
    let taken: { kept: Kept; start: boolean } | null = null, nearest = reach.end;
    for (const measure of kept) for (const start of [true, false]) {
      const spot = picking.screenAt(start ? measure.from : measure.to), far = Math.hypot(spot.x - pointer.x, spot.y - pointer.y);
      if (!spot.behind && far <= nearest) { nearest = far; taken = { kept: measure, start }; }
    }
    if (taken) {
      const { kept: measure, start } = taken, moving = start ? measure.from : measure.to;
      live = { ...seed, id: measure.id, fixed: start ? measure.to : measure.from, moving, normal: measure.normal, adjust: measure, start, aim: { point: moving, snap: null, edge: null }, held: '' };
    } else {
      const at = aimAt(event, null, null, true);
      if (!at) return false;
      live = { ...seed, id: ++count, fixed: at.point, moving: at.point, normal: at.normal, adjust: null, start: false, aim: at, held: holdOf(at) };
      if (at.snap) feel();
    }
    if (finger) loupe.begin();
    show();
    return true;
  }
  function follow(event: PointerEvent, placing = false) {
    const now = live;
    if (!now) return;
    if (!now.moved && Math.hypot(event.clientX - now.x, event.clientY - now.y) <= reachOf(event).tap) return;
    now.moved = true;
    const t = win?.performance.now() ?? 0, before = now.trail[now.trail.length - 1];
    const speed = before ? Math.hypot(event.clientX - before.event.clientX, event.clientY - before.event.clientY) / Math.max(1, t - before.t) : 0;
    if (!placing) { now.trail.push({ t, event }); if (now.trail.length > 16) now.trail.shift(); }
    now.at = event;
    // Over no surface the end stays where it last was.
    const aim = aimAt(event, now.fixed, now.adjust, placing || speed < SLOW);
    if (aim) {
      const held = holdOf(aim);
      if (held && held !== now.held) feel();
      now.moving = aim.point; now.aim = aim; now.held = held;
    }
    show();
  }
  /** The drag: the measure's end follows the pointer, once a frame. */
  function move(event: PointerEvent) {
    if (!live) return;
    pending = event;
    if (!queued && win) queued = win.requestAnimationFrame(() => { queued = 0; const next = pending; pending = null; if (next) follow(next); });
    else if (!win) follow(event);
  }
  /** Let go: the measure stays, with the others. A press that never moved measures nothing. */
  function end() {
    if (queued) { win?.cancelAnimationFrame(queued); queued = 0; }
    if (pending) { follow(pending); pending = null; }
    const done = live;
    if (!done) return;
    if (done.moved) {
      // Where the finger rested before it lifted, with the parts beside it offered: the point as it was placed.
      const t = win?.performance.now() ?? 0, last = done.trail[done.trail.length - 1], rested = [...done.trail].reverse().find(s => t - s.t >= LIFT);
      const settled = done.finger && last && rested && Math.hypot(last.event.clientX - rested.event.clientX, last.event.clientY - rested.event.clientY) <= LIFT_SLIDE ? rested.event : last?.event;
      if (settled) follow(settled, true);
      if (pointMeasure(done.fixed, done.moving).length >= MEASURE_LEAST) {
        remember();
        if (done.adjust) { if (done.start) done.adjust.from = done.moving; else done.adjust.to = done.moving; }
        else kept = [...kept, { id: done.id, from: done.fixed, to: done.moving, normal: done.normal }];
        feel();
      }
    }
    // A tap measured nothing: the bar's own line says what does.
    else if (!done.adjust) hint.animate?.([{ opacity: 1 }, { opacity: .35 }, { opacity: 1 }], { duration: 420 });
    live = null;
    show();
  }
  function cancel() { if (live) { live = null; pending = null; show(); } }
  /** A mouse over the room, no button down: the point a press would take is shown before the press. */
  function point(event: Event) {
    const e = event as PointerEvent, over = active && !live && e.pointerType === 'mouse' && !e.buttons && (e.target as Element | null)?.tagName === 'CANVAS';
    const next = over ? aimAt(e, null, null, true) : null;
    if (next || hover) { hover = next; if (!live) show(); }
  }
  lifetime.listen(view, 'pointermove', point);
  lifetime.listen(view, 'pointerleave', () => { if (hover) { hover = null; if (!live) show(); } });
  lifetime.listen(bar.querySelector('[data-tool-done]')!, 'click', stop);
  lifetime.listen(clear, 'click', empty);
  lifetime.listen(back, 'click', undo);
  // Escape ends Measure alone: heard before the editor's own, which would let go of the selected piece too.
  lifetime.listen(keys, 'keydown', e => { if ((e as KeyboardEvent).key === 'Escape' && active) { e.preventDefault(); e.stopImmediatePropagation(); stop(); } }, true);
  // While measuring, the undo key takes back a measure, not a change to the design: heard before the editor's own.
  lifetime.listen(keys, 'keydown', event => {
    const e = event as KeyboardEvent;
    if (!active || !(e.metaKey || e.ctrlKey) || e.altKey || e.shiftKey || e.key.toLowerCase() !== 'z') return;
    e.preventDefault(); e.stopImmediatePropagation(); undo();
  }, true);
  return { start, stop, active: () => active, grab, move, end, cancel, dragging: () => !!live, dispose: () => { stop(); bar.remove(); marks.dispose(); loupe.dispose(); } };
}
