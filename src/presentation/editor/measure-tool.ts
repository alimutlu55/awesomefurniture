import { icon } from './editor-format.js';
import { MEASURE_REACH, measureSpace, type Point3, type SpaceMeasure } from '../../domain/geometry/space-measure';
import { lengthWithUnit } from './length-unit-state';

export interface MeasureToolPorts {
  /** The 3D view's box: the bar and the measures float over it. */
  readonly view: HTMLElement;
  /** Where Escape is heard. */
  readonly keys: Pick<EventTarget, 'addEventListener' | 'removeEventListener'>;
  readonly lifetime: { listen(target: Pick<EventTarget, 'addEventListener' | 'removeEventListener'>, type: string, listener: (event: Event) => void): unknown };
  readonly picking: {
    surfaceAt(event: PointerEvent): { point: Point3; normal: Point3 } | null;
    reachFrom(origin: Point3, direction: Point3, reach: number): number | null;
    screenAt(point: Point3): { x: number; y: number };
  };
  /** Closes the settings panel, so the room can be tapped. */
  closePanel(): void;
  toast(message: string): void;
}

const NS = 'http://www.w3.org/2000/svg';

/**
 * Measure, a tool of More: while it is on, a tap on any surface shows the clear room around that point (space-measure.ts):
 * the width and height of a compartment, the gap between a piece and the wall, the length of a wall. A bar with Done takes
 * the toolbar's place, as the finish picker's does; Done or Escape ends it and the measures go. Nothing is changed or saved.
 */
export function createMeasureTool({ view, keys, lifetime, picking, closePanel, toast }: MeasureToolPorts) {
  const doc = view.ownerDocument, win = doc.defaultView;
  const bar = doc.createElement('div');
  bar.className = 'piece-picker tool-mode'; bar.hidden = true; bar.setAttribute('role', 'toolbar'); bar.setAttribute('aria-label', 'Measure');
  bar.innerHTML = '<span class="tm-icon" aria-hidden="true">' + icon('measure') + '</span><span class="pp-count"><b>Measure</b><small>Tap any space, gap or wall</small></span>'
    + '<button type="button" class="pp-apply" data-tool-done>Done</button>';
  const layer = doc.createElement('div');
  layer.className = 'measure-layer'; layer.hidden = true;
  const lines = doc.createElementNS(NS, 'svg');
  layer.append(lines);
  view.append(layer, bar);
  let active = false, frame = 0, shown: SpaceMeasure[] = [];

  /** Keeps each measure on its place in the room as the view turns. */
  function place() {
    const canvas = view.querySelector('canvas'), box = view.getBoundingClientRect(), offset = canvas?.getBoundingClientRect() ?? box;
    const dx = offset.left - box.left, dy = offset.top - box.top, tags = layer.querySelectorAll<HTMLElement>('.measure-tag');
    shown.forEach((measure, i) => {
      const a = picking.screenAt(measure.from), b = picking.screenAt(measure.to);
      for (const line of lines.querySelectorAll<SVGLineElement>(`[data-measure="${i}"]`)) {
        line.setAttribute('x1', String(a.x + dx)); line.setAttribute('y1', String(a.y + dy));
        line.setAttribute('x2', String(b.x + dx)); line.setAttribute('y2', String(b.y + dy));
      }
      const tag = tags[i];
      if (tag) tag.style.transform = `translate(${(a.x + b.x) / 2 + dx}px, ${(a.y + b.y) / 2 + dy}px) translate(-50%, -50%)`;
    });
    frame = win?.requestAnimationFrame(place) ?? 0;
  }
  function draw() {
    lines.replaceChildren(...shown.flatMap((_, i) => ['measure-halo', 'measure-line'].map(name => {
      const line = doc.createElementNS(NS, 'line');
      line.setAttribute('class', name); line.dataset.measure = String(i);
      return line;
    })));
    layer.querySelectorAll('.measure-tag').forEach(tag => tag.remove());
    layer.append(...shown.map(measure => {
      const tag = doc.createElement('span');
      tag.className = 'measure-tag'; tag.textContent = lengthWithUnit(measure.length);
      return tag;
    }));
  }
  function render() {
    bar.hidden = layer.hidden = !active;
    view.classList.toggle('picking', active);
    if (active && win && !frame) frame = win.requestAnimationFrame(place);
    if (!active && frame) { win?.cancelAnimationFrame(frame); frame = 0; }
  }
  function start() { active = true; shown = []; draw(); closePanel(); render(); }
  function stop() { active = false; shown = []; draw(); render(); }
  /** A tap while measuring: the room around the point under it. True whenever measuring: the tap is the tool's. */
  function tap(event: PointerEvent): boolean {
    if (!active) return false;
    const at = picking.surfaceAt(event);
    shown = at ? measureSpace(at.point, at.normal, (origin, direction) => picking.reachFrom(origin, direction, MEASURE_REACH)) : [];
    if (!shown.length) toast('Nothing to measure there. Tap a space between two things.');
    draw();
    return true;
  }
  lifetime.listen(bar.querySelector('[data-tool-done]')!, 'click', stop);
  lifetime.listen(keys, 'keydown', e => { if ((e as KeyboardEvent).key === 'Escape' && active) stop(); });
  return { start, stop, tap, active: () => active, dispose: () => { stop(); bar.remove(); layer.remove(); } };
}
