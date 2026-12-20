import { pointMeasure, rulerMarks, type Point3 } from '../../domain/geometry/space-measure';

/** A measure as it is drawn: its two points, the way the surface it started on faces, and whether it is still being drawn. */
export interface DrawnMeasure {
  readonly id: number; readonly from: Point3; readonly to: Point3; readonly normal: Point3; readonly live: boolean;
  /** The end under the pointer. */
  readonly moving?: 'from' | 'to';
  /** Its length is shown elsewhere (the magnifier): no label. */
  readonly quiet?: boolean;
}
/** Where the pointer aims: the point it would take, and the corner or edge that holds it. */
export interface MeasureAim { readonly point: Point3; readonly snap: 'corner' | 'edge' | null; readonly edge: readonly [Point3, Point3] | null }
export interface ScreenLine { readonly a: { x: number; y: number }; readonly b: { x: number; y: number }; readonly cutA: boolean; readonly cutB: boolean }
export interface MeasureMarksPorts {
  /** The 3D view's box. */
  readonly view: HTMLElement;
  screenAt(point: Point3): { x: number; y: number; behind: boolean };
  screenLine(from: Point3, to: Point3): ScreenLine | null;
  /** A length as the person reads it. */
  text(cm: number): string;
  /** Whether lengths are read in inches: the ruler's marks stand on the unit shown. */
  inches(): boolean;
}

const NS = 'http://www.w3.org/2000/svg';
/** A mark's length on screen by its size (px), and how long a leaving measure fades (ms). */
const MARK = [5, 8, 12] as const, FADE = 160;
/** How much of the edge that holds the point is lit, each way from the point (px). */
const LIT = 46;
/** Where a label may stand along its measure, the middle first. */
const ALONG = [.5, .34, .66, .2, .8] as const;
const add = (p: Point3, d: Point3, t: number): Point3 => ({ x: p.x + d.x * t, y: p.y + d.y * t, z: p.z + d.z * t });
const cross = (a: Point3, b: Point3): Point3 => ({ x: a.y * b.z - a.z * b.y, y: a.z * b.x - a.x * b.z, z: a.x * b.y - a.y * b.x });
const size = (p: Point3) => Math.hypot(p.x, p.y, p.z);

interface Mark { readonly g: SVGGElement; readonly lines: SVGLineElement[]; readonly ticks: SVGPathElement[]; readonly ends: SVGCircleElement[]; readonly tag: HTMLElement }

/**
 * Measure's drawing over the 3D view: each measure a tape between its two points, with an end dot at each, a ruler's
 * marks along it that lie on the surface it was drawn on (finer the closer it is seen), and its length on a label. One
 * still being drawn is dotted and carries no marks. Everything follows the room as the view turns: `place` runs each
 * frame and does nothing while nothing moved.
 */
export function createMeasureMarks({ view, screenAt, screenLine, text, inches }: MeasureMarksPorts) {
  const doc = view.ownerDocument;
  const layer = doc.createElement('div');
  layer.className = 'measure-layer'; layer.hidden = true;
  const svg = doc.createElementNS(NS, 'svg');
  const shape = <K extends 'g' | 'line' | 'path' | 'circle'>(name: K, cls: string) => { const node = doc.createElementNS(NS, name); node.setAttribute('class', cls); return node; };
  const edge = [shape('line', 'measure-edge-halo'), shape('line', 'measure-edge')], ring = shape('circle', 'measure-aim');
  const held = shape('g', 'measure-held');
  held.append(...edge, ring);
  svg.append(held);
  layer.append(svg);
  view.append(layer);
  const marks = new Map<number, Mark>();
  let shown: DrawnMeasure[] = [], aim: MeasureAim | null = null, last = '';

  function markFor(id: number): Mark {
    let mark = marks.get(id);
    if (!mark) {
      const g = shape('g', 'measure-mark'), lines = [shape('line', 'measure-halo'), shape('line', 'measure-line')];
      const ticks = [shape('path', 'measure-ticks-halo'), shape('path', 'measure-ticks')], ends = [shape('circle', 'measure-end'), shape('circle', 'measure-end')];
      // A dot's size is set here as well as in the styles: not every browser takes a circle's radius from a style.
      for (const end of ends) end.setAttribute('r', '5');
      const tag = doc.createElement('span');
      tag.className = 'measure-tag';
      g.append(...lines, ...ticks, ...ends);
      svg.insertBefore(g, held); layer.append(tag);
      marks.set(id, mark = { g, lines, ticks, ends, tag });
    }
    return mark;
  }
  /** What is drawn: the measures, and where the pointer aims. A measure no longer among them fades away. */
  function show(measures: readonly DrawnMeasure[], aimed: MeasureAim | null) {
    shown = [...measures]; aim = aimed; last = '';
    for (const [id, mark] of marks) if (!shown.some(m => m.id === id)) {
      marks.delete(id);
      mark.g.classList.add('gone'); mark.tag.classList.add('gone');
      view.ownerDocument.defaultView?.setTimeout(() => { mark.g.remove(); mark.tag.remove(); }, FADE);
    }
    for (const measure of shown) {
      const mark = markFor(measure.id);
      mark.g.classList.toggle('live', measure.live); mark.tag.classList.toggle('live', measure.live);
      mark.tag.textContent = text(pointMeasure(measure.from, measure.to).length);
    }
  }
  /** The ruler's marks of a measure as one path: each stands square to the measure, lying on its surface. */
  function ruler(measure: DrawnMeasure, length: number, pixels: number, dx: number, dy: number): string {
    const along = add({ x: 0, y: 0, z: 0 }, { x: measure.to.x - measure.from.x, y: measure.to.y - measure.from.y, z: measure.to.z - measure.from.z }, 1 / length);
    let across = cross(along, measure.normal);
    if (size(across) < .2) across = cross(along, { x: 0, y: 1, z: 0 });
    if (size(across) < .2) across = cross(along, { x: 1, y: 0, z: 0 });
    across = add({ x: 0, y: 0, z: 0 }, across, 1 / size(across));
    const middle = add(measure.from, along, length / 2), m0 = screenAt(middle), m1 = screenAt(add(middle, across, 1)), perCm = Math.hypot(m1.x - m0.x, m1.y - m0.y);
    // Seen edge on, the marks would lie along the measure itself: none are drawn.
    if (perCm < .05 || m0.behind || m1.behind) return '';
    // The marks stand on the upper side on screen, clear of a label that steps below a short measure.
    const side = m1.y > m0.y ? -1 : 1;
    let d = '';
    for (const mark of rulerMarks(length, pixels / length, inches())) {
      const foot = add(measure.from, along, mark.at), p = screenAt(foot), q = screenAt(add(foot, across, side * MARK[mark.size] / perCm));
      if (!p.behind && !q.behind) d += `M${(p.x + dx).toFixed(1)} ${(p.y + dy).toFixed(1)}L${(q.x + dx).toFixed(1)} ${(q.y + dy).toFixed(1)}`;
    }
    return d;
  }
  /** Keeps every measure on its place in the room. Does nothing while neither the view nor a measure changed. */
  function place() {
    if (layer.hidden) return;
    const canvas = view.querySelector('canvas'), box = view.getBoundingClientRect(), offset = canvas?.getBoundingClientRect() ?? box, dx = offset.left - box.left, dy = offset.top - box.top;
    const spots = shown.map(m => screenLine(m.from, m.to)), aimed = aim ? screenAt(aim.point) : null;
    const now = JSON.stringify([spots.map(s => s && [s.a.x.toFixed(1), s.a.y.toFixed(1), s.b.x.toFixed(1), s.b.y.toFixed(1)]), aimed && [aimed.x.toFixed(1), aimed.y.toFixed(1)], dx, dy]);
    if (now === last) return;
    last = now;
    const taken: { x: number; y: number; w: number; h: number }[] = [];
    // The one being drawn is placed first: its label keeps the middle, the others step aside.
    const order = shown.map((_, i) => i).sort((i, j) => Number(shown[j]!.live) - Number(shown[i]!.live));
    for (const i of order) {
      const measure = shown[i]!, spot = spots[i], mark = markFor(measure.id);
      mark.g.style.display = spot ? '' : 'none'; mark.tag.style.display = spot && !measure.quiet ? '' : 'none';
      if (!spot) continue;
      const ax = spot.a.x + dx, ay = spot.a.y + dy, bx = spot.b.x + dx, by = spot.b.y + dy, pixels = Math.hypot(bx - ax, by - ay), length = pointMeasure(measure.from, measure.to).length;
      for (const line of mark.lines) { line.setAttribute('x1', ax.toFixed(1)); line.setAttribute('y1', ay.toFixed(1)); line.setAttribute('x2', bx.toFixed(1)); line.setAttribute('y2', by.toFixed(1)); }
      const d = measure.live || spot.cutA || spot.cutB || length <= 0 ? '' : ruler(measure, length, pixels, dx, dy);
      for (const path of mark.ticks) path.setAttribute('d', d);
      mark.ends.forEach((end, at) => {
        const cut = at ? spot.cutB : spot.cutA, moving = measure.moving === (at ? 'to' : 'from');
        end.style.display = cut || moving ? 'none' : '';
        end.setAttribute('cx', (at ? bx : ax).toFixed(1)); end.setAttribute('cy', (at ? by : ay).toFixed(1));
      });
      // On the measure where it has the room; below a short one, so its ends stay in sight. Clear of the labels placed.
      const w = (mark.tag.textContent ?? '').length * 8.4 + 24, h = 26, short = pixels < w + 30;
      const nx = pixels ? -(by - ay) / pixels : 0, ny = pixels ? (bx - ax) / pixels : 1, down = ny < 0 ? -1 : 1;
      // Beside a short one the label stands clear of it by its own half, whichever way the measure runs.
      const off = short ? 12 + (Math.abs(nx) * w + Math.abs(ny) * h) / 2 : 0;
      const at = (t: number) => ({ x: ax + (bx - ax) * t + nx * off * down, y: ay + (by - ay) * t + ny * off * down });
      const clear = (p: { x: number; y: number }) => !taken.some(r => Math.abs(r.x - p.x) < (r.w + w) / 2 && Math.abs(r.y - p.y) < (r.h + h) / 2);
      const spotAt = ALONG.map(at).find(clear) ?? at(.5);
      if (!measure.quiet) taken.push({ x: spotAt.x, y: spotAt.y, w, h });
      mark.tag.style.transform = `translate(${spotAt.x.toFixed(1)}px, ${spotAt.y.toFixed(1)}px) translate(-50%, -50%)`;
    }
    // Where the pointer aims: a ring, closed on a corner or an edge, and the edge that holds it lit.
    held.style.display = aim && aimed && !aimed.behind ? '' : 'none';
    if (!aim || !aimed) return;
    ring.setAttribute('cx', (aimed.x + dx).toFixed(1)); ring.setAttribute('cy', (aimed.y + dy).toFixed(1));
    ring.setAttribute('class', 'measure-aim' + (aim.snap ? ' snapped' : '')); ring.setAttribute('r', aim.snap ? '6.5' : '11');
    const lit = aim.snap === 'edge' && aim.edge ? screenLine(aim.edge[0], aim.edge[1]) : null;
    // Only the stretch of the edge round the point: a whole wall's edge lit would cross the view.
    const far = lit ? Math.hypot(lit.b.x - lit.a.x, lit.b.y - lit.a.y) || 1 : 1, ux = lit ? (lit.b.x - lit.a.x) / far : 0, uy = lit ? (lit.b.y - lit.a.y) / far : 0;
    const on = lit ? (aimed.x - lit.a.x) * ux + (aimed.y - lit.a.y) * uy : 0, t0 = Math.max(0, on - LIT), t1 = Math.min(far, on + LIT);
    for (const line of edge) {
      line.style.display = lit ? '' : 'none';
      if (!lit) continue;
      line.setAttribute('x1', (lit.a.x + ux * t0 + dx).toFixed(1)); line.setAttribute('y1', (lit.a.y + uy * t0 + dy).toFixed(1));
      line.setAttribute('x2', (lit.a.x + ux * t1 + dx).toFixed(1)); line.setAttribute('y2', (lit.a.y + uy * t1 + dy).toFixed(1));
    }
  }
  return { layer, show, place, dispose: () => layer.remove() };
}
