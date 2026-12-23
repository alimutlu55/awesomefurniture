import type { FrontNumbers } from '../../catalogue/domain/wardrobe/front-style-items';
import * as THREE from 'three';
import { divideRun, frontChoice, frontNumber } from '../../furniture/domain/wardrobe/front-geometries';
import type { Point2 } from './frame-geometry';
import { inset, shape, slab, type FrontAt, type FrontBuilder } from './front-parts-3d';

const bounds = (outline: readonly Point2[]) => {
  const xs = outline.map(p => p.x), ys = outline.map(p => p.y);
  return { x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) };
};
const rect = (x0: number, x1: number, y0: number, y1: number) =>
  shape([new THREE.Vector2(x0, y0), new THREE.Vector2(x1, y0), new THREE.Vector2(x1, y1), new THREE.Vector2(x0, y1)]);

/** Slats `[from, to]` cm along a run `lengthCm` long, as divideRun shares them (whole millimetres). */
function slats(lengthCm: number, n: FrontNumbers, offsetCm: number, rhythm = frontChoice(n, 'rhythm')): [number, number][] {
  return divideRun(Math.round(lengthCm * 10), { widthMm: frontNumber(n, 'slatWidthMm'), gapMm: frontNumber(n, 'gapMm'),
    remainder: frontChoice(n, 'remainder') as never, rhythm: rhythm as never, offsetMm: Math.round(offsetCm * 10) })
    .map(([a, b]) => [a / 10, b / 10]);
}
/** A slatted front's run: across its width for upright slats (where a row's rhythm is read), else up its height. */
const run = (outline: readonly Point2[], n: FrontNumbers, at: FrontAt) => {
  const b = bounds(outline), across = frontChoice(n, 'direction') === 'vertical';
  return { b, across, length: across ? b.x1 - b.x0 : b.y1 - b.y0, offset: across ? at.offsetCm : 0 };
};
/** A strip from `a` to `z` along the run, the whole leaf the other way. */
const strip = (b: ReturnType<typeof bounds>, across: boolean, a: number, z: number) =>
  across ? rect(b.x0 + a, b.x0 + z, b.y0, b.y1) : rect(b.x0, b.x1, b.y0 + a, b.y0 + z);

/** A batten behind open slats stands this far in from the leaf's ends, this wide. Cm. */
const BATTEN = { in: 8, wide: 6 };

export const SLAT_BUILDERS = {
  // The slats stand their depth from a backing board, or, open, on two battens across them.
  slatted: {
    parts: (outline, t, n, at) => {
      const { b, across, length, offset } = run(outline, n, at), depth = Math.min(frontNumber(n, 'slatDepthMm') / 10, t * .8);
      const face = slats(length, n, offset).map(([a, z]) => slab(strip(b, across, a, z), depth, t / 2 - depth));
      const other = across ? b.y1 - b.y0 : b.x1 - b.x0;
      if (frontChoice(n, 'backing') === 'board') face.push(slab(rect(b.x0, b.x1, b.y0, b.y1), t - depth, -t / 2));
      else for (const from of [Math.min(BATTEN.in, other / 4), other - Math.min(BATTEN.in, other / 4) - Math.min(BATTEN.wide, other / 4)]) {
        const to = from + Math.min(BATTEN.wide, other / 4);
        face.push(slab(across ? rect(b.x0, b.x1, b.y0 + from, b.y0 + to) : rect(b.x0 + from, b.x0 + to, b.y0, b.y1), t - depth, -t / 2));
      }
      return { face };
    },
    lines: (outline, n, at) => {
      const { b, across, length, offset } = run(outline, n, at), cut = slats(length, n, offset);
      return { loops: [], runs: cut.slice(1).map(([a], k) => {
        const mid = (cut[k]![1] + a) / 2;
        return across ? [new THREE.Vector2(b.x0 + mid, b.y0), new THREE.Vector2(b.x0 + mid, b.y1)] : [new THREE.Vector2(b.x0, b.y0 + mid), new THREE.Vector2(b.x1, b.y0 + mid)];
      }) };
    },
  },
  // A frame its width all round, and level slats across its opening tilted by their angle, kept inside the leaf's depth.
  louvre: {
    parts: (outline, t, n) => {
      const frame = frontNumber(n, 'frameMm') / 10, inner = bounds(inset(outline, frame, frame)), outer = outline.map(p => new THREE.Vector2(p.x, p.y));
      const ring = shape(outer); ring.holes.push(new THREE.Path(inset(outline, frame, frame).reverse()));
      const angle = frontNumber(n, 'angleDeg') * Math.PI / 180, thin = Math.min(.6, t / 3);
      const width = Math.min(frontNumber(n, 'slatWidthMm') / 10, angle > 0 ? (t * .95 - thin * Math.cos(angle)) / Math.sin(angle) : Infinity);
      const face: THREE.BufferGeometry[] = [slab(ring, t, -t / 2)];
      for (const [a, z] of slats(inner.y1 - inner.y0, n, 0, 'leaf')) {
        const slat = new THREE.BoxGeometry(inner.x1 - inner.x0, width, thin).rotateX(angle).translate((inner.x0 + inner.x1) / 2, inner.y0 + (a + z) / 2, 0);
        face.push(slat.toNonIndexed());
      }
      return { face };
    },
    lines: (outline, n) => ({ loops: [inset(outline, frontNumber(n, 'frameMm') / 10, frontNumber(n, 'frameMm') / 10)], runs: [] }),
  },
} satisfies Record<string, FrontBuilder>;
