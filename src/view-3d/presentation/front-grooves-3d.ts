import type { FrontNumbers } from '../../catalogue/domain/wardrobe/front-style-items';
import * as THREE from 'three';
import { divideRun, frontChoice, frontNumber } from '../../furniture/domain/wardrobe/front-geometries';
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

/** The quarter of a rounded flute's section from the face down to its bottom, as points `[along, down]` of one (0 to 1). */
const ROUND = [0, .25, .5, .75, 1].map(k => [1 - Math.cos(k * Math.PI / 2), Math.sin(k * Math.PI / 2)] as const);

/**
 * One board between grooves, as its section across the run extruded along the leaf: its face from `a` to `z` (cm along the
 * run), its sides going down the groove's depth to the groove's middle, as a V (straight), a flute (round) or a square
 * step. A side at the leaf's edge stands upright. So each groove is exactly its width at the face and meets its bottom.
 */
function board(b: ReturnType<typeof bounds>, across: boolean, a: number, z: number, length: number, shape: string, half: number, top: number, depth: number) {
  const side = (at: number, out: 1 | -1, edge: boolean): [number, number][] => edge || shape === 'square' ? [[at, top], [at, top - depth]]
    : shape === 'round' ? ROUND.map(([along, down]) => [at + out * along * half, top - down * depth]) : [[at, top], [at + out * half, top - depth]];
  const left = side(a, -1, a <= 1e-6), right = side(z, 1, z >= length - 1e-6);
  // The section in (along the run, through the leaf): its face, down its right side, back along the bottom, up its left.
  const section = [...right, ...left.slice().reverse()].map(([u, v]) => new THREE.Vector2(u, across ? -v : v));
  const g = new THREE.ExtrudeGeometry(new THREE.Shape(section), { depth: across ? b.y1 - b.y0 : b.x1 - b.x0, bevelEnabled: false });
  g.clearGroups();
  // Section x along the run, section y through the leaf, extruded along the leaf's other way (an upright run: up it).
  return g.applyMatrix4(across ? new THREE.Matrix4().set(1, 0, 0, b.x0, 0, 0, 1, b.y0, 0, -1, 0, 0, 0, 0, 0, 1)
    : new THREE.Matrix4().set(0, 0, 1, b.x0, 1, 0, 0, b.y0, 0, 1, 0, 0, 0, 0, 0, 1));
}

export const GROOVE_BUILDERS = {
  // The face's boards stand proud of the grooves between them: one back board, and each board drawn from its section.
  grooved: {
    parts: (outline, t, n, at) => {
      const { b, across, length, offset } = run(outline, n, at), depth = Math.min(frontNumber(n, 'grooveDepthMm') / 10, t / 2);
      const cuts = grooves(length, n, offset), raised = [0, ...cuts.flat(), length], half = frontNumber(n, 'grooveWidthMm') / 20;
      const face: THREE.BufferGeometry[] = [slab(rect(b.x0, b.x1, b.y0, b.y1), t - depth, -t / 2)];
      for (let k = 0; k < raised.length; k += 2) {
        if (raised[k + 1]! - raised[k]! < .05) continue;
        face.push(board(b, across, raised[k]!, raised[k + 1]!, length, frontChoice(n, 'grooveShape'), half, t / 2, depth));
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
