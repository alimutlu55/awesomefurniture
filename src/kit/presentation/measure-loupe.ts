/**
 * Measure's magnifier: while a finger drags, the finger hides the very point it is placing, so the view around that
 * point is shown enlarged in a round glass above the finger, with the point at its middle, the edge that holds it lit,
 * the measure being drawn, and its length below. Only for a finger or a pen: a mouse pointer hides nothing. The view is
 * copied once as the drag begins and the glass shows parts of that copy, so following the finger costs next to nothing.
 */
export interface LoupeView {
  /** Where the finger is, in the view's box (px). */
  readonly finger: { x: number; y: number };
  /** The point being placed, on the canvas (px): the middle of the glass. */
  readonly centre: { x: number; y: number };
  /** Lines to draw in the glass, on the canvas (px): the edge that holds the point, the measure being drawn. */
  readonly lines: readonly { readonly a: { x: number; y: number }; readonly b: { x: number; y: number }; readonly kind: 'edge' | 'measure' }[];
  readonly snapped: boolean;
  /** The length so far; empty before the drag began. */
  readonly caption: string;
}
export interface MeasureLoupePorts {
  readonly view: HTMLElement;
  /** Copies the 3D view as it stands into a picture; gives how many of its pixels make one of the screen's. */
  viewCopy(into: HTMLCanvasElement): number;
}

/** The glass's width (px), how much it enlarges, and how far above the finger its lower edge stands (px). */
const GLASS = 124, ZOOM = 2.4, LIFT = 44, MARGIN = 8;

export function createMeasureLoupe({ view, viewCopy }: MeasureLoupePorts) {
  const doc = view.ownerDocument, scale = Math.min(3, doc.defaultView?.devicePixelRatio || 1);
  const loupe = doc.createElement('div');
  loupe.className = 'measure-loupe'; loupe.hidden = true;
  const glass = doc.createElement('canvas'), caption = doc.createElement('span');
  glass.width = glass.height = Math.round(GLASS * scale);
  loupe.append(glass, caption);
  view.append(loupe);
  const context = glass.getContext('2d'), still = doc.createElement('canvas');
  let perPixel = 0;

  /** A drag begins: the view is copied once, and the glass shows parts of that copy while the finger moves. */
  function begin() { perPixel = viewCopy(still); }

  function show({ finger, centre, lines, snapped, caption: text }: LoupeView) {
    if (!context) return;
    const full = glass.width, k = full / GLASS, to = (p: { x: number; y: number }) => ({ x: ((p.x - centre.x) * ZOOM + GLASS / 2) * k, y: ((p.y - centre.y) * ZOOM + GLASS / 2) * k });
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.fillStyle = '#ece8e1'; context.fillRect(0, 0, full, full);
    const span = GLASS / ZOOM * perPixel;
    if (perPixel) context.drawImage(still, centre.x * perPixel - span / 2, centre.y * perPixel - span / 2, span, span, 0, 0, full, full);
    context.lineCap = 'round';
    for (const line of lines) {
      const a = to(line.a), b = to(line.b);
      for (const [color, width] of line.kind === 'edge' ? [['#0a84ff59', 9], ['#0a84ff', 3.5]] as const : [['#ffffffe6', 4.6], ['#1d1d1f', 2.2]] as const) {
        context.strokeStyle = color; context.lineWidth = width * k;
        context.setLineDash(line.kind === 'measure' ? [.1 * k, 6 * k] : []);
        context.beginPath(); context.moveTo(a.x, a.y); context.lineTo(b.x, b.y); context.stroke();
      }
    }
    context.setLineDash([]);
    // The point itself: a ring to aim with, closed while a corner or an edge holds it.
    const middle = full / 2;
    context.beginPath(); context.arc(middle, middle, (snapped ? 6 : 9) * k, 0, Math.PI * 2);
    context.fillStyle = snapped ? '#fff' : '#ffffff59'; context.fill();
    context.strokeStyle = '#fff'; context.lineWidth = (snapped ? 5 : 4.5) * k; context.stroke();
    context.strokeStyle = snapped ? '#0a84ff' : '#1d1d1f'; context.lineWidth = (snapped ? 2.5 : 1.8) * k; context.stroke();
    if (!snapped) { context.beginPath(); context.arc(middle, middle, 2 * k, 0, Math.PI * 2); context.fillStyle = '#1d1d1f'; context.fill(); }
    caption.textContent = text; caption.hidden = !text;
    // Above the finger; beside it where the top of the view leaves no room.
    const box = view.getBoundingClientRect(), tall = GLASS + (text ? 34 : 0);
    let x = finger.x - GLASS / 2, y = finger.y - LIFT - tall;
    if (y < MARGIN) { y = finger.y - tall / 2; x = finger.x > box.width / 2 ? finger.x - GLASS - 56 : finger.x + 56; }
    x = Math.max(MARGIN, Math.min(box.width - GLASS - MARGIN, x)); y = Math.max(MARGIN, Math.min(box.height - tall - MARGIN, y));
    loupe.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
    loupe.hidden = false;
  }
  return { begin, show, hide: () => { loupe.hidden = true; }, dispose: () => loupe.remove() };
}
