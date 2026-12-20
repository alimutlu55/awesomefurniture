import { icon } from './editor-format.js';
import { MEASURE_LEAST, MEASURE_REACH, measureSpace, pointMeasure, straightened, type Point3, type SpaceMeasure } from '../../domain/geometry/space-measure';
import { lengthWithUnit } from './length-unit-state';

export interface MeasureToolPorts {
  /** The 3D view's box: the bar and the measures float over it. */
  readonly view: HTMLElement;
  /** Where Escape is heard. */
  readonly keys: Pick<EventTarget, 'addEventListener' | 'removeEventListener'>;
  readonly lifetime: { listen(target: Pick<EventTarget, 'addEventListener' | 'removeEventListener'>, type: string, listener: (event: Event) => void): unknown };
  readonly picking: {
    /** The surface under the pointer; with `snap`, its point taken to an edge or corner within that many pixels. */
    surfaceAt(event: PointerEvent, snap?: number): { point: Point3; normal: Point3; snapped?: boolean } | null;
    reachFrom(origin: Point3, direction: Point3, reach: number): number | null;
    screenAt(point: Point3): { x: number; y: number };
  };
  /** Closes the settings panel, so the room can be tapped. */
  closePanel(): void;
  toast(message: string): void;
}

const NS = 'http://www.w3.org/2000/svg';
/** How near an edge or corner takes the point, and how near straight a measure is made straight (px on screen). */
const SNAP = 14, STRAIGHT = 9;
/** A press that moves less than this (px) is a tap. */
const TAP = 6;
/** A measure shorter than this on screen (px) carries its length beside it, not on it. */
const SHORT = 110;

interface Live { from: Point3; to: Point3; readonly normal: Point3; readonly x: number; readonly y: number; moved: boolean; snapped: boolean }

/**
 * Measure, a tool of More, as a tape held between two points: press on a surface, drag, and let go, and the length stays
 * drawn between the two points. The ends take an edge or a corner that is near, and a measure that is nearly level or
 * plumb is made so. A tap (no drag) reads the clear room around the point instead (space-measure.ts): a compartment's
 * width and height, a gap, a wall. Every measure stays until Clear or Done, and follows the room as the view turns; a
 * drag that starts off any surface still turns the view. A bar with Done takes the toolbar's place; Done or Escape ends
 * it. Nothing is changed or saved.
 */
export function createMeasureTool({ view, keys, lifetime, picking, closePanel, toast }: MeasureToolPorts) {
  const doc = view.ownerDocument, win = doc.defaultView;
  const bar = doc.createElement('div');
  bar.className = 'piece-picker tool-mode'; bar.hidden = true; bar.setAttribute('role', 'toolbar'); bar.setAttribute('aria-label', 'Measure');
  bar.innerHTML = '<span class="tm-icon" aria-hidden="true">' + icon('measure') + '</span><span class="pp-count"><b>Measure</b><small>Drag between two points</small></span>'
    + '<button type="button" class="tm-clear" data-tool-clear hidden>Clear</button><button type="button" class="pp-apply" data-tool-done>Done</button>';
  const clear = bar.querySelector<HTMLButtonElement>('[data-tool-clear]')!;
  const layer = doc.createElement('div');
  layer.className = 'measure-layer'; layer.hidden = true;
  const lines = doc.createElementNS(NS, 'svg');
  layer.append(lines);
  view.append(layer, bar);
  let active = false, frame = 0, kept: SpaceMeasure[] = [], live: Live | null = null;
  /** Every measure on show: the kept ones, then the one being drawn. */
  const all = (): SpaceMeasure[] => live?.moved ? [...kept, pointMeasure(live.from, live.to)] : kept;

  /** Keeps each measure on its place in the room as the view turns. */
  function place() {
    const canvas = view.querySelector('canvas'), box = view.getBoundingClientRect(), offset = canvas?.getBoundingClientRect() ?? box;
    const dx = offset.left - box.left, dy = offset.top - box.top, tags = layer.querySelectorAll<HTMLElement>('.measure-tag');
    all().forEach((measure, i) => {
      const a = picking.screenAt(measure.from), b = picking.screenAt(measure.to), ax = a.x + dx, ay = a.y + dy, bx = b.x + dx, by = b.y + dy;
      for (const line of lines.querySelectorAll<SVGLineElement>(`line[data-measure="${i}"]`)) {
        line.setAttribute('x1', String(ax)); line.setAttribute('y1', String(ay)); line.setAttribute('x2', String(bx)); line.setAttribute('y2', String(by));
      }
      for (const dot of lines.querySelectorAll<SVGCircleElement>(`circle[data-measure="${i}"]`)) {
        const end = dot.dataset.end === 'a';
        dot.setAttribute('cx', String(end ? ax : bx)); dot.setAttribute('cy', String(end ? ay : by));
      }
      const tag = tags[i], length = Math.hypot(bx - ax, by - ay);
      // On the line where it has the room; beside a short one, square to it, so the ends stay in sight.
      const off = length < SHORT ? 20 : 0, nx = length ? -(by - ay) / length : 0, ny = length ? (bx - ax) / length : -1, up = ny > 0 ? -1 : 1;
      if (tag) tag.style.transform = `translate(${(ax + bx) / 2 + nx * off * up}px, ${(ay + by) / 2 + ny * off * up}px) translate(-50%, -50%)`;
    });
    frame = win?.requestAnimationFrame(place) ?? 0;
  }
  function draw() {
    const measures = all(), drawing = live?.moved ? measures.length - 1 : -1;
    const shape = (name: string, cls: string, i: number, end?: string) => {
      const node = doc.createElementNS(NS, name);
      node.setAttribute('class', cls); node.dataset.measure = String(i);
      if (end) { node.dataset.end = end; node.setAttribute('r', cls.includes('measure-aim') ? '11' : '4.5'); }
      return node;
    };
    lines.replaceChildren(...measures.flatMap((_, i) => [shape('line', 'measure-halo', i), shape('line', 'measure-line', i), shape('circle', 'measure-end', i, 'a'), shape('circle', 'measure-end', i, 'b'),
      // The end under the finger: a ring to aim with, closed while it holds an edge or a corner.
      ...(i === drawing ? [shape('circle', 'measure-aim' + (live?.snapped ? ' snapped' : ''), i, 'b')] : [])]));
    layer.querySelectorAll('.measure-tag').forEach(tag => tag.remove());
    layer.append(...measures.map((measure, i) => {
      const tag = doc.createElement('span');
      tag.className = 'measure-tag' + (i === drawing ? ' live' : ''); tag.textContent = lengthWithUnit(measure.length);
      return tag;
    }));
    clear.hidden = !kept.length;
  }
  function render() {
    bar.hidden = layer.hidden = !active;
    view.classList.toggle('picking', active);
    view.classList.toggle('measuring', active);
    if (active && win && !frame) frame = win.requestAnimationFrame(place);
    if (!active && frame) { win?.cancelAnimationFrame(frame); frame = 0; }
  }
  function start() { active = true; kept = []; live = null; draw(); closePanel(); render(); }
  function stop() { active = false; kept = []; live = null; draw(); render(); }
  const apart = (a: Point3, b: Point3) => { const p = picking.screenAt(a), q = picking.screenAt(b); return Math.hypot(p.x - q.x, p.y - q.y); };

  /** A press while measuring: on a surface it starts a measure there; off every surface the drag turns the view. */
  function grab(event: PointerEvent): boolean {
    if (!active) return false;
    const at = picking.surfaceAt(event, SNAP);
    if (!at) return false;
    live = { from: at.point, to: at.point, normal: at.normal, x: event.clientX, y: event.clientY, moved: false, snapped: !!at.snapped };
    return true;
  }
  /** The drag: the measure's end follows the pointer over whatever surface is under it. */
  function move(event: PointerEvent) {
    if (!live) return;
    const begun = live.moved || Math.hypot(event.clientX - live.x, event.clientY - live.y) > TAP, at = begun ? picking.surfaceAt(event, SNAP) : null, from = live.from;
    if (!begun) return;
    live.moved = true;
    // Over no surface the end stays where it last was.
    // An end on an edge is still made level or plumb with the start along the edge it holds.
    if (at) { live.to = straightened(from, at.point, (candidate, end) => apart(candidate, end) <= STRAIGHT); live.snapped = !!at.snapped; }
    draw();
  }
  /** Let go: a drag leaves its measure; a tap reads the clear room around its point. Each is kept with the others. */
  function end() {
    const done = live;
    live = null;
    if (!done) return;
    if (done.moved) {
      const measure = pointMeasure(done.from, done.to);
      if (measure.length >= MEASURE_LEAST) kept = [...kept, measure];
    } else {
      const space = measureSpace(done.from, done.normal, (origin, direction) => picking.reachFrom(origin, direction, MEASURE_REACH));
      if (space.length) kept = [...kept, ...space];
      else toast('Drag between two points to measure them.');
    }
    draw();
  }
  function cancel() { if (live) { live = null; draw(); } }
  lifetime.listen(bar.querySelector('[data-tool-done]')!, 'click', stop);
  lifetime.listen(clear, 'click', () => { kept = []; live = null; draw(); });
  lifetime.listen(keys, 'keydown', e => { if ((e as KeyboardEvent).key === 'Escape' && active) stop(); });
  return { start, stop, active: () => active, grab, move, end, cancel, dragging: () => !!live, dispose: () => { stop(); bar.remove(); layer.remove(); } };
}
