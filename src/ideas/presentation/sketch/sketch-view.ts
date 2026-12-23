import type { SketchRect } from '../../../design/domain/sketch/sketch';
import type { SketchDrawing } from '../../domain/sketch/sketch-panels';

/**
 * Where the sketch sheet looks: the world point at the middle of the drawing and its zoom (screen pixels per
 * centimetre). Pans with a drag, zooms about the pointer with the wheel or two fingers, frames the drawing (or, blank,
 * a wardrobe's worth of sheet).
 */
export function createSketchView(svg: SVGSVGElement, frame: (fn: () => void) => void) {
  let x = 100, y = 110, s = 2.5, pinch: { d: number; mid: { x: number; y: number }; s: number } | null = null;
  const box = () => {
    const r = svg.getBoundingClientRect();
    return { w: r.width || 800, h: r.height || 500, left: r.left, top: r.top };
  };
  const clamp = (v: number) => Math.min(40, Math.max(.4, v));
  const toWorld = (cx: number, cy: number) => {
    const b = box();
    return { x: x + (cx - b.left - b.w / 2) / s, y: y - (cy - b.top - b.h / 2) / s };
  };
  function zoomAt(cx: number, cy: number, factor: number) {
    const before = toWorld(cx, cy);
    s = clamp(s * factor);
    const after = toWorld(cx, cy);
    x += before.x - after.x; y += before.y - after.y;
  }
  const spread = (p: readonly { x: number; y: number }[]) => ({ d: Math.hypot(p[0]!.x - p[1]!.x, p[0]!.y - p[1]!.y) || 1, mid: { x: (p[0]!.x + p[1]!.x) / 2, y: (p[0]!.y + p[1]!.y) / 2 } });
  return {
    px: () => 1 / s,
    toWorld,
    /** A world point on screen, from the drawing's top left corner. */
    toScreen(wx: number, wy: number) { const b = box(); return { x: b.w / 2 + (wx - x) * s, y: b.h / 2 - (wy - y) * s }; },
    visible(): SketchRect { const b = box(); return { x0: x - b.w / 2 / s, x1: x + b.w / 2 / s, y0: y - b.h / 2 / s, y1: y + b.h / 2 / s }; },
    apply() { const b = box(); svg.setAttribute('viewBox', `${x - b.w / 2 / s} ${-(y + b.h / 2 / s)} ${b.w / s} ${b.h / s}`); },
    panBy(dx: number, dy: number) { x -= dx / s; y += dy / s; },
    zoomAt,
    pinchStart(p: readonly { x: number; y: number }[]) { pinch = { ...spread(p), s }; },
    pinchMove(p: readonly { x: number; y: number }[]) {
      if (!pinch) return;
      const now = spread(p);
      this.panBy(now.mid.x - pinch.mid.x, now.mid.y - pinch.mid.y);
      zoomAt(now.mid.x, now.mid.y, clamp(pinch.s * now.d / pinch.d) / s);
      pinch = { ...pinch, mid: now.mid };
    },
    /** The drawing framed with room round it for its sizes; blank, a sheet a piece is drawn on at a size it can be built
     * at: 3 m of it up the screen and at least 1.9 m across, on a phone as on a desk. */
    fit(d: SketchDrawing, room: { top: number; bottom: number; right?: number } = { top: 24, bottom: 82 }) {
      const b = box(), ps = d.panels;
      const r = ps.length
        ? { x0: Math.min(...ps.map(p => p.axis === 'v' ? p.at : p.from)), x1: Math.max(...ps.map(p => p.axis === 'v' ? p.at : p.to)),
          y0: Math.min(...ps.map(p => p.axis === 'h' ? p.at : p.from)), y1: Math.max(...ps.map(p => p.axis === 'h' ? p.at : p.to)) }
        : { x0: 0, x1: 170, y0: 0, y1: 290 };
      // Room above for the tool bars, below for the sizes and bottom ruler, to the left for the height and left ruler.
      const { top, bottom } = room, right = room.right ?? 0, side = ps.length ? 68 : 34;
      s = clamp(Math.min((b.w - right - 2 * side) / (r.x1 - r.x0 + 20), (b.h - top - bottom) / (r.y1 - r.y0 + 10)));
      x = (r.x0 + r.x1) / 2 + right / 2 / s;
      y = r.y0 + (b.h / 2 - bottom) / s;
    },
    /** The view as it is now, to go back to. */
    keep() { const was = { x, y, s }; return () => { ({ x, y, s } = was); }; },
    later: frame,
  };
}

/** A panel put beside the piece, level with what is picked (`r`): never over the drawing, so the next space stays free to
 * tap. On a phone it is in the bar under the drawing. */
export function placeBeside(pop: HTMLElement, stage: HTMLElement, view: Pick<ReturnType<typeof createSketchView>, 'toScreen'>, piece: SketchRect, r: SketchRect) {
  const box = stage.getBoundingClientRect(), w = pop.offsetWidth || 260, h = pop.offsetHeight || 200;
  const right = view.toScreen(piece.x1, r.y1), left = view.toScreen(piece.x0, r.y1);
  const x = right.x + 40 + w < box.width ? right.x + 40 : left.x - 40 - w >= 0 ? left.x - 40 - w : box.width - w - 8;
  pop.style.left = Math.max(8, Math.min(box.width - w - 8, x)) + 'px';
  pop.style.top = Math.max(8, Math.min(box.height - h - 8, right.y)) + 'px';
}
