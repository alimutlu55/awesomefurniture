import * as THREE from 'three';
import { frontChoice, frontNumber } from '../../furniture/domain/wardrobe/front-geometries';
import type { Point2 } from './frame-geometry';
import { recessedField } from './front-relief-3d';
import { inset, shape, slab, type FrontBuilder } from './front-parts-3d';

/** A raised field's border: a straight bevel, an ogee or a cove, as the bevel's segments. */
const EDGE_SEGMENTS: Readonly<Record<string, number>> = { bevel: 1, ogee: 4, cove: 3 };

/** A frame `frame` wide round the outline whose panel sits `recess` back: the back board and the frame's ring, with the
 * opening `hole` (its inner edge). */
function framedPanel(outline: readonly Point2[], t: number, recess: number, hole: readonly THREE.Vector2[]): THREE.BufferGeometry[] {
  const outer = outline.map(p => new THREE.Vector2(p.x, p.y)), ring = shape(outer);
  ring.holes.push(new THREE.Path([...hole].reverse()));
  return [...recessedField(slab(shape(outer), t - recess, -t / 2), hole, recess, t), slab(ring, recess, t / 2 - recess)];
}

/** The opening inside an arched frame: straight sides, the top rail's inner edge an arc `arch` high at its middle. */
function archedOpening(outline: readonly Point2[], frame: number, arch: number): THREE.Vector2[] {
  const xs = outline.map(p => p.x), ys = outline.map(p => p.y);
  const x0 = Math.min(...xs) + frame, x1 = Math.max(...xs) - frame, y0 = Math.min(...ys) + frame, peak = Math.max(...ys) - frame, spring = peak - arch;
  // The circle through both springing points and the peak: its radius from the chord and the rise.
  const half = (x1 - x0) / 2, radius = (half * half + arch * arch) / (2 * arch), cx = (x0 + x1) / 2, cy = peak - radius;
  const from = Math.atan2(spring - cy, x1 - cx), to = Math.atan2(spring - cy, x0 - cx), steps = 16;
  const arc = Array.from({ length: steps + 1 }, (_, k) => {
    const a = from + (to - from) * k / steps;
    return new THREE.Vector2(cx + radius * Math.cos(a), cy + radius * Math.sin(a));
  });
  return [new THREE.Vector2(x0, y0), new THREE.Vector2(x1, y0), ...arc];
}

export const PANEL_BUILDERS = {
  // A Shaker-like frame, and inside it a field standing up from its bevelled (ogee, cove) border to near the frame's face.
  raised: {
    parts: (outline, t, n) => {
      const frame = frontNumber(n, 'frameMm') / 10, recess = Math.min(frontNumber(n, 'recessMm') / 10, t / 2), raise = frontNumber(n, 'raiseMm') / 10;
      const rise = recess * .7, top = t / 2 - recess * .3, flat = .01;
      const field = slab(shape(inset(outline, frame + raise, frame + raise)), flat, top - rise / 2 - flat,
        { size: raise, thickness: rise / 2, segments: EDGE_SEGMENTS[frontChoice(n, 'panelEdge')] ?? 1 });
      return { face: [...framedPanel(outline, t, recess, inset(outline, frame, frame)), field] };
    },
    lines: (outline, n) => {
      const frame = frontNumber(n, 'frameMm') / 10, field = frame + frontNumber(n, 'raiseMm') / 10;
      return { loops: [inset(outline, frame, frame), inset(outline, field, field)], runs: [] };
    },
  },
  // A frame whose top rail's inner edge is an arch, round a recessed panel.
  arched: {
    parts: (outline, t, n) => {
      const recess = Math.min(frontNumber(n, 'recessMm') / 10, t / 2);
      return { face: framedPanel(outline, t, recess, archedOpening(outline, frontNumber(n, 'frameMm') / 10, frontNumber(n, 'archMm') / 10)) };
    },
    lines: (outline, n) => ({ loops: [archedOpening(outline, frontNumber(n, 'frameMm') / 10, frontNumber(n, 'archMm') / 10)], runs: [] }),
  },
} satisfies Record<string, FrontBuilder>;
