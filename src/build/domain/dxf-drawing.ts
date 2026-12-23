import { CORNER_STEPS, cornerCurve } from '../../basics/domain/geometry/corners';
import type { ContourCorner, FaceCorner } from '../../furniture/domain/drawings/board-shape';

/**
 * What a production drawing is made of: its entities, the layer of each operation, and a rounded outline as a polyline.
 * The CAM posts draw with these as part-dxf.ts does. Millimetres.
 */

/** The layer each operation is drawn on. A CAM's mapping reads layer names, and no standard names them: a client whose
 * CAM wants others changes this one table. */
export const DXF_LAYERS = {
  cut: 'CUT_OUTLINE',
  finished: 'FINISHED_OUTLINE',
  drill: (dMm: number, depthMm: number) => `DRILL_D${num(dMm)}_Z${depthMm ? num(depthMm) : 'THRU'}`,
  edgeDrill: (dMm: number, depthMm: number) => `EDGE_DRILL_D${num(dMm)}_Z${num(depthMm)}`,
  pocket: (kind: string, depthMm: number) => `${kind.toUpperCase()}_Z${num(depthMm)}`,
  slot: (widthMm: number, depthMm: number) => `KERF_SLOT_W${num(widthMm)}_Z${num(depthMm)}`,
  /** A joint's slot (a loose tenon's mortise, a biscuit's groove), cut with the joiner: its mouth in the face, or a line
   * into an end or an edge as deep as it goes. */
  jointSlot: (widthMm: number, depthMm: number) => `JOINER_SLOT_W${num(widthMm)}_Z${num(depthMm)}`,
  template: 'TEMPLATE_1TO1',
  text: 'MARK',
} as const;
const num = (v: number) => String(Math.round(v * 10) / 10).replace('.', '_');

export interface DxfVertex { readonly x: number; readonly y: number; /** tan(¼ of the arc's angle) to the next vertex; 0 straight. */ readonly bulge?: number }
export type DxfEntity =
  | { readonly kind: 'polyline'; readonly layer: string; readonly points: readonly DxfVertex[]; readonly closed: boolean }
  | { readonly kind: 'circle'; readonly layer: string; readonly x: number; readonly y: number; readonly r: number }
  | { readonly kind: 'line'; readonly layer: string; readonly a: DxfVertex; readonly b: DxfVertex }
  | { readonly kind: 'text'; readonly layer: string; readonly x: number; readonly y: number; readonly height: number; readonly text: string };
export interface DxfDrawing { readonly file: string; readonly entities: readonly DxfEntity[] }

/** The corners anticlockwise from the low corner, and the sides each runs along to the next. */
const ORDER: readonly FaceCorner[] = ['00', '10', '11', '01'];

/** A rectangle with rounded corners as DXF vertices, anticlockwise from its low corner: an arc corner as one bulged
 * span, a parabola as its line. Millimetres. */
export function contourPath(a0: number, a1: number, b0: number, b1: number, corners: readonly ContourCorner[]): DxfVertex[] {
  const box: Record<FaceCorner, { x: number; y: number; dx: number; dy: number; before: 'x' | 'y' }> = {
    '00': { x: a0, y: b0, dx: 1, dy: 1, before: 'y' }, '10': { x: a1, y: b0, dx: -1, dy: 1, before: 'x' },
    '11': { x: a1, y: b1, dx: -1, dy: -1, before: 'y' }, '01': { x: a0, y: b1, dx: 1, dy: -1, before: 'x' },
  };
  const out: DxfVertex[] = [];
  for (const at of ORDER) {
    const c = box[at], corner = corners.find(k => k.at === at && k.r > 0);
    if (!corner) { out.push({ x: c.x, y: c.y }); continue; }
    const r = Math.min(corner.r, (a1 - a0) / 2, (b1 - b0) / 2), curve = cornerCurve(corner.curve);
    const point = (u: number, v: number) => {
      const [along, across] = c.before === 'y' ? [u, v] : [v, u];
      return { x: c.x + c.dx * along, y: c.y + c.dy * across };
    };
    if (curve.circular) {
      // A quarter circle anticlockwise: bulge tan(π/8).
      out.push({ ...point(0, r), bulge: Math.tan(Math.PI / 8) }, point(r, 0));
    } else for (let k = 0; k <= CORNER_STEPS; k++) { const p = curve.at(r, k / CORNER_STEPS); out.push(point(p.u, p.v)); }
  }
  return out;
}
