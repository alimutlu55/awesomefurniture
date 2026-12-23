import * as THREE from 'three';
import { frontNumber } from '../../furniture/domain/wardrobe/front-geometries';
import type { Point2 } from './frame-geometry';
import { inset, shape, slab, type FrontBuilder } from './front-parts-3d';
import { aluminiumFrame } from './front-surface';

/** An infill's pane: glass, mirror or cane a few millimetres thick, in the middle of the leaf's depth. Cm. */
const PANE = .4;
const pane = (inner: readonly THREE.Vector2[], t: number) => ({
  infill: [slab(shape(inner), Math.min(PANE, t / 3), -Math.min(PANE, t / 3) / 2)], pane: { outline: inner, depth: Math.min(PANE, t / 3) } });

export const FRAME_BUILDERS = {
  // A frame of the leaf's board its width all round, the infill held in its opening.
  'framed-infill': {
    parts: (outline, t, n) => {
      const frame = frontNumber(n, 'frameMm') / 10, inner = inset(outline, frame, frame), ring = shape(outline.map(p => new THREE.Vector2(p.x, p.y)));
      ring.holes.push(new THREE.Path([...inner].reverse()));
      return { face: [slab(ring, t, -t / 2)], ...pane(inner, t) };
    },
    lines: (outline, n) => ({ loops: [inset(outline, frontNumber(n, 'frameMm') / 10, frontNumber(n, 'frameMm') / 10)], runs: [] }),
  },
  // The glass door's aluminium frame (front-surface.ts aluminiumFrame), its profile wide, the infill held inside it.
  'aluminium-frame': {
    parts: (outline, t, n) => {
      const profile = frontNumber(n, 'profileWidthMm') / 10, frame = aluminiumFrame(outline, profile, t).translate(0, 0, -t / 2);
      return { metal: [frame], ...pane(innerOf(outline, profile), t) };
    },
    lines: (outline, n) => ({ loops: [innerOf(outline, frontNumber(n, 'profileWidthMm') / 10)], runs: [] }),
  },
} satisfies Record<string, FrontBuilder>;

/** The opening inside an aluminium frame `profile` wide, as aluminiumFrame leaves it. */
function innerOf(outline: readonly Point2[], profile: number): THREE.Vector2[] {
  const xs = outline.map(p => p.x), ys = outline.map(p => p.y), w = Math.max(...xs) - Math.min(...xs), h = Math.max(...ys) - Math.min(...ys);
  const border = Math.min(profile, w / 5, h / 5), cx = (Math.min(...xs) + Math.max(...xs)) / 2, cy = (Math.min(...ys) + Math.max(...ys)) / 2;
  return outline.map(p => new THREE.Vector2(cx + (p.x - cx) * (1 - 2 * border / w), cy + (p.y - cy) * (1 - 2 * border / h)));
}
