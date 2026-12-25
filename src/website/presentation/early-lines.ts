/** A line drawn on the page's drawing: its points in the drawing's own centimetres (y up), and whether a finger drew it. */
export interface DrawnLine { readonly path: { x: number; y: number }[]; readonly touch: boolean }

/**
 * The lines a visitor draws before the Sketch has loaded. The first touch is what loads it (marketing.ts), and on a phone
 * the drawing stands on the first screen, so that touch is often the first line: it shows as ink at once, and `take`
 * gives it to the Sketch (wardrobe-planner.ts), after the pen has lifted.
 */
export function keepEarlyLines(svg: SVGSVGElement) {
  const listening = new AbortController(), lines: DrawnLine[] = [];
  let stroke: (DrawnLine & { readonly id: number; readonly ink: SVGPathElement }) | null = null, lifted = () => {};
  const add = (e: PointerEvent) => {
    const toDrawing = svg.getScreenCTM()?.inverse();
    if (!stroke || !toDrawing) return;
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(toDrawing);
    stroke.path.push({ x: p.x, y: -p.y });
    stroke.ink.setAttribute('d', stroke.path.map((q, i) => `${i ? 'L' : 'M'}${q.x.toFixed(1)} ${(-q.y).toFixed(1)}`).join(''));
  };
  const on = (type: 'pointerdown' | 'pointermove' | 'pointerup' | 'pointercancel', run: (e: PointerEvent) => void) =>
    svg.addEventListener(type, run, { signal: listening.signal });

  on('pointerdown', e => {
    if (stroke || e.button !== 0) return;
    e.preventDefault();
    svg.setPointerCapture?.(e.pointerId);
    const ink = svg.ownerDocument.createElementNS('http://www.w3.org/2000/svg', 'path');
    for (const [name, value] of Object.entries({ fill: 'none', stroke: 'currentColor', 'stroke-opacity': '.75', 'stroke-linecap': 'round',
      'stroke-linejoin': 'round', 'stroke-width': '2.4', 'vector-effect': 'non-scaling-stroke' })) ink.setAttribute(name, value);
    svg.append(ink);
    stroke = { path: [], touch: e.pointerType === 'touch', id: e.pointerId, ink };
    add(e);
  });
  on('pointermove', e => { if (stroke?.id === e.pointerId) add(e); });
  const end = (keep: boolean) => (e: PointerEvent) => {
    if (stroke?.id !== e.pointerId) return;
    add(e);
    if (keep) lines.push({ path: stroke.path, touch: stroke.touch }); else stroke.ink.remove();
    stroke = null;
    lifted();
  };
  on('pointerup', end(true));
  on('pointercancel', end(false));

  return {
    /** The lines drawn so far, once the one being drawn is let go; from then on the page's first drawing keeps none. */
    async take(): Promise<readonly DrawnLine[]> {
      if (stroke) await new Promise<void>(done => { lifted = done; });
      listening.abort();
      return lines;
    },
  };
}
