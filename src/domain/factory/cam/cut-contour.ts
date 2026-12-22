import { contourPath } from '../../make/part-dxf';
import type { PartProgram, RoundOp } from '../part-program';

/**
 * The outline a shaped part is routed to on the CNC, as the machine posts write it (`mpr-post.ts`, `cix-post.ts`): the
 * same cut outline the DXF draws (`dxf-post.ts`), anticlockwise from its first corner, each span a straight line or a
 * circular arc with its centre. A part cut square (its blank is its outline) has none: the saw cuts it. Millimetres in
 * the program's working datum.
 */

export type ContourSpan =
  | { readonly kind: 'line'; readonly x: number; readonly y: number }
  | { readonly kind: 'arc'; readonly x: number; readonly y: number; readonly cx: number; readonly cy: number; readonly anticlockwise: boolean };

export interface CutContour {
  readonly start: { readonly x: number; readonly y: number };
  /** Each span to its end point; the last ends at `start`. */
  readonly spans: readonly ContourSpan[];
}

const round = (v: number) => Math.round(v * 1000) / 1000;

/** The blank's size in the program's datum, as every post sets it out. */
export const blankOf = (program: PartProgram) => ({
  length: program.datum === 'pre-edge' ? program.cutMm.length : program.finishedMm.length,
  width: program.datum === 'pre-edge' ? program.cutMm.width : program.finishedMm.width,
});

/** The part's routed outline, or null when it is its rectangular blank. */
export function cutContour(program: PartProgram): CutContour | null {
  const { length: L, width: W } = blankOf(program);
  const points = program.contourCornersMm.length
    ? contourPath(0, L, 0, W, program.contourCornersMm)
    : program.outlineCutMm.map(p => ({ x: p.u, y: p.v }));
  const on = (v: number, a: number, b: number) => Math.abs(v - a) < .05 || Math.abs(v - b) < .05;
  if (points.length === 4 && points.every(p => !('bulge' in p && p.bulge) && on(p.x, 0, L) && on(p.y, 0, W))) return null;
  const spans = points.map((p, i): ContourSpan => {
    const q = points[(i + 1) % points.length]!, bulge = 'bulge' in p ? p.bulge ?? 0 : 0;
    if (!bulge) return { kind: 'line', x: round(q.x), y: round(q.y) };
    // A bulged span (DXF): its centre off the chord's middle, to the left for an anticlockwise arc.
    const dx = q.x - p.x, dy = q.y - p.y, k = (1 - bulge * bulge) / (4 * bulge);
    return { kind: 'arc', x: round(q.x), y: round(q.y), cx: round((p.x + q.x) / 2 - k * dy), cy: round((p.y + q.y) / 2 + k * dx), anticlockwise: bulge > 0 };
  });
  return { start: { x: round(points[0]!.x), y: round(points[0]!.y) }, spans };
}

/** A round hole's edge as two half circles, anticlockwise from its right: milled with the tool on the left, inside it. */
export function roundContour({ uMm: cx, vMm: cy, diameterMm }: RoundOp): CutContour {
  const half = (x: number): ContourSpan => ({ kind: 'arc', x: round(x), y: round(cy), cx: round(cx), cy: round(cy), anticlockwise: true });
  return { start: { x: round(cx + diameterMm / 2), y: round(cy) }, spans: [half(cx - diameterMm / 2), half(cx + diameterMm / 2)] };
}
/** The program's round holes that are milled. */
export const roundHoles = (program: PartProgram): RoundOp[] => program.operations.filter((op): op is RoundOp => op.kind === 'round');
