import * as THREE from 'three';
import { divideRun, frontChoice, frontNumber, type FrontNumbers } from '../../domain/wardrobe/front-geometries';
import type { Point2 } from './frame-geometry';
import { inset, shape, slab, type FrontAt, type FrontBuilder } from './front-parts-3d';

/** A rectangular leaf's bounds. */
const bounds = (outline: readonly Point2[]) => {
  const xs = outline.map(p => p.x), ys = outline.map(p => p.y);
  return { x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) };
};
const rect = (x0: number, x1: number, y0: number, y1: number) =>
  shape([new THREE.Vector2(x0, y0), new THREE.Vector2(x1, y0), new THREE.Vector2(x1, y1), new THREE.Vector2(x0, y1)]);

/** A grooved front's grooves along its run, `[from, to]` cm from the run's start: the gaps between its boards, as
 * divideRun shares them (whole millimetres, the remainder and rhythm its numbers say). */
function grooves(lengthCm: number, n: FrontNumbers, offsetCm: number): [number, number][] {
  const width = frontNumber(n, 'grooveWidthMm'), boards = divideRun(Math.round(lengthCm * 10), {
    widthMm: frontNumber(n, 'pitchMm') - width, gapMm: width, offsetMm: Math.round(offsetCm * 10),
    remainder: frontChoice(n, 'remainder') as never, rhythm: frontChoice(n, 'rhythm') as never,
  });
  return boards.slice(1).map((board, k) => [boards[k]![1] / 10, board[0] / 10]);
}
/** The run a grooved front's grooves cross, and where it starts from the piece's left edge (only across its width). */
const run = (outline: readonly Point2[], n: FrontNumbers, at: FrontAt) => {
  const b = bounds(outline), across = frontChoice(n, 'direction') === 'vertical';
  return { b, across, length: across ? b.x1 - b.x0 : b.y1 - b.y0, offset: across ? at.offsetCm : 0 };
};

/** The groove's section on a board's long edges: a chamfer (V), a round (flute), or a square step. */
const EDGE: Readonly<Record<string, number>> = { v: 1, round: 3 };

export const GROOVE_BUILDERS = {
  // The face's boards stand proud of the grooves between them: one back board, and each board's face, merged.
  grooved: {
    parts: (outline, t, n, at) => {
      const { b, across, length, offset } = run(outline, n, at), depth = Math.min(frontNumber(n, 'grooveDepthMm') / 10, t / 2);
      const cuts = grooves(length, n, offset), raised = [0, ...cuts.flat(), length];
      const segments = EDGE[frontChoice(n, 'grooveShape')], bevel = segments ? frontNumber(n, 'grooveWidthMm') / 20 : 0;
      const face = [slab(rect(b.x0, b.x1, b.y0, b.y1), t - depth, -t / 2)];
      for (let k = 0; k < raised.length; k += 2) {
        const a = raised[k]! + bevel, z = raised[k + 1]! - bevel, bt = Math.min(bevel, depth / 2);
        if (z - a < .1) continue;
        const s = across ? rect(b.x0 + a, b.x0 + z, b.y0 + bevel, b.y1 - bevel) : rect(b.x0 + bevel, b.x1 - bevel, b.y0 + a, b.y0 + z);
        face.push(segments ? slab(s, depth - 2 * bt, t / 2 - depth + bt, { size: bevel, thickness: bt, segments }) : slab(s, depth, t / 2 - depth));
      }
      return { face };
    },
    lines: (outline, n, at) => {
      const { b, across, length, offset } = run(outline, n, at);
      return { loops: [], runs: grooves(length, n, offset).map(([from, to]) => {
        const mid = (from + to) / 2;
        return across ? [new THREE.Vector2(b.x0 + mid, b.y0), new THREE.Vector2(b.x0 + mid, b.y1)] : [new THREE.Vector2(b.x0, b.y0 + mid), new THREE.Vector2(b.x1, b.y0 + mid)];
      }) };
    },
  },
  // A groove its width wide, its inset in from the edge all round: the face outside it and the panel inside stand proud.
  'mock-inframe': {
    parts: (outline, t, n) => {
      const outer = outline.map(p => new THREE.Vector2(p.x, p.y)), depth = Math.min(frontNumber(n, 'grooveDepthMm') / 10, t / 2);
      const from = frontNumber(n, 'insetMm') / 10, to = from + frontNumber(n, 'grooveWidthMm') / 10, ring = shape(outer);
      ring.holes.push(new THREE.Path(inset(outline, from, from).reverse()));
      return { face: [slab(shape(outer), t - depth, -t / 2), slab(ring, depth, t / 2 - depth), slab(shape(inset(outline, to, to)), depth, t / 2 - depth)] };
    },
    lines: (outline, n) => {
      const from = frontNumber(n, 'insetMm') / 10, to = from + frontNumber(n, 'grooveWidthMm') / 10;
      return { loops: [inset(outline, from, from), inset(outline, to, to)], runs: [] };
    },
  },
} satisfies Record<string, FrontBuilder>;
