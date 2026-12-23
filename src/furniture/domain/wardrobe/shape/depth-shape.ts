import type { ShapePoint, WardrobeShape } from '../../../../design/domain/wardrobe/shape/outline';


export type DepthSlope =
  | { readonly kind: 'none' }
  | {
      readonly kind: 'planar';
      readonly frontY: number;
      readonly rearY: number;
      readonly dropCm: number;
      readonly angleRad: number;
      readonly bevelDeg: number;
      readonly thicknessDropCm: number;
      readonly runCm: number;
      /** Outer roof height at cabinet depth `z` (0 = rear, `depth` = front), cm. */
      overAt(z: number): number;
      /** Inner underside height of the roof board at cabinet depth `z`, cm. */
      underAt(z: number): number;
    }
  | { readonly kind: 'compound'; readonly maxDiffCm: number };

const FLAT_EPS = 1e-4;

/** Classify a shape's front-to-back roof variation (`shape.back` vs `shape.top`):
 *  - `'none'`: front and rear match across the width;
 *  - `'planar'`: level front and level rear at different heights (a single-plane attic eaves roof, buildable from flat boards);
 *  - `'compound'`: doubly sloped or twisted across both X and Z (no flat-board stock/joinery model). */
export function depthSlopeOf(shape: WardrobeShape | undefined, depth: number, thickness: number): DepthSlope {
  if (!shape?.back?.length) return { kind: 'none' };
  const diffs = shape.back.map((y, i) => Math.abs(y - (shape.top[i]?.y ?? y)));
  const maxDiffCm = Math.max(0, ...diffs);
  if (maxDiffCm <= FLAT_EPS) return { kind: 'none' };

  const frontFlat = shape.top.length === 2 && Math.abs(shape.top[0]!.y - shape.top[1]!.y) <= FLAT_EPS;
  const rearFlat = shape.back.length === 2 && Math.abs(shape.back[0]! - shape.back[1]!) <= FLAT_EPS;
  if (!frontFlat || !rearFlat || depth <= FLAT_EPS) return { kind: 'compound', maxDiffCm };

  const frontY = shape.top[0]!.y, rearY = shape.back[0]!;
  const dropCm = frontY - rearY;
  const runCm = Math.hypot(depth, dropCm);
  const angleRad = Math.atan2(dropCm, depth);
  const bevelDeg = Math.abs(angleRad) * 180 / Math.PI;
  const thicknessDropCm = thickness * runCm / depth;
  const overAt = (z: number) => rearY + (z / depth) * dropCm;
  const underAt = (z: number) => overAt(z) - thicknessDropCm;
  return { kind: 'planar', frontY, rearY, dropCm, angleRad, bevelDeg, thicknessDropCm, runCm, overAt, underAt };
}

/** An independent rear profile shares the front board joins and can keep its own ceiling contact. */
export function rearShape(shape: WardrobeShape): WardrobeShape {
  return { template: shape.template, top: shape.top.map((p, i) => ({ ...p, y: shape.back?.[i] ?? p.y })) };
}
export interface SurfacePoint { x: number; y: number; z: number }
/** Triangles match the board renderer: a diagonal from rear-left to front-right. */
export function topSurface(shape: WardrobeShape, depth: number): SurfacePoint[][] {
  const back = rearShape(shape).top, out: SurfacePoint[][] = [];
  for (let i = 1; i < shape.top.length; i++) {
    const a = shape.top[i - 1]!, b = shape.top[i]!;
    if (b.x - a.x < 1e-8) continue;
    const ra = { ...back[i - 1]!, z: -depth / 2 }, rb = { ...back[i]!, z: -depth / 2 };
    const fa = { ...a, z: depth / 2 }, fb = { ...b, z: depth / 2 };
    out.push([ra, rb, fb], [ra, fb, fa]);
  }
  return out;
}
/** Apply topology edits to both profiles while preserving the rear heights. */
export function withRear(shape: WardrobeShape, top: ShapePoint[]): WardrobeShape {
  if (!shape.back) return { template: shape.template, top };
  const old = shape.top;
  const at = (x: number, frontY: number) => {
    const same = old.findIndex(p => Math.abs(p.x - x) < 1e-6 && Math.abs(p.y - frontY) < 1e-6);
    if (same >= 0) return shape.back![same]!;
    for (let i = 1; i < old.length; i++) {
      const a = old[i - 1]!, b = old[i]!;
      if (b.x > a.x && x >= a.x && x <= b.x) return shape.back![i - 1]! + (shape.back![i]! - shape.back![i - 1]!) * (x - a.x) / (b.x - a.x);
    }
    return shape.back![0]!;
  };
  return { template: shape.template, top, back: top.map(p => at(p.x, p.y)) };
}
