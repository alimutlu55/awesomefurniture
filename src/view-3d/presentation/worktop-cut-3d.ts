import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { BOARD_EDGE, boardBox, boardSeed, boardUVs } from './board-geometry';

/**
 * Boards with a sink let into them: the worktop with its hole, and the top of the cabinet under it, open where the bowl
 * hangs. Centimetres; a board lies flat, x along it, z to its front, from its middle.
 */
export interface FlatPoint { readonly x: number; readonly z: number }

/** A flat outline (with holes in it) as a slab `h` thick round y = 0, its edges eased by `edge`. */
export function flatSlab(shape: THREE.Shape, h: number, edge = 0): THREE.BufferGeometry {
  return new THREE.ExtrudeGeometry(shape, { depth: h - 2 * edge, bevelEnabled: edge > 0, bevelSize: edge, bevelThickness: edge, bevelSegments: 1, curveSegments: 6 })
    .rotateX(-Math.PI / 2).translate(0, edge - h / 2, 0);
}
/** Lying flat, a shape's y runs to the back. */
const flat = (points: readonly FlatPoint[]) => points.map(p => new THREE.Vector2(p.x, -p.z));

/** A slab along a run with a hole for each sink; its texture runs along it and over its edges as on one without. */
export function slabGeometry(length: number, height: number, depth: number, material: THREE.Material, holes: readonly (readonly FlatPoint[])[] = []): THREE.BufferGeometry {
  const { board, boardMapping } = material.userData, edge = board ? BOARD_EDGE : 0;
  let geometry: THREE.BufferGeometry;
  if (holes.length) {
    const x = length / 2 - edge, z = depth / 2 - edge;
    const shape = new THREE.Shape(flat([{ x: -x, z: -z }, { x: -x, z }, { x, z }, { x, z: -z }]));
    shape.holes = holes.map(hole => new THREE.Path(flat(hole)));
    geometry = flatSlab(shape, height, edge);
  } else geometry = board ? boardBox(length, height, depth) : new THREE.BoxGeometry(length, height, depth);
  return board ? boardUVs(geometry, 0, 'horizontal', boardMapping) : geometry;
}

/** The part of a convex outline on one side of the line through `a` and `b`: the side `inside` is on, or the other. */
function sideOf(outline: readonly FlatPoint[], a: FlatPoint, b: FlatPoint, inside: FlatPoint, same: boolean): FlatPoint[] {
  const off = (p: FlatPoint) => (b.x - a.x) * (p.z - a.z) - (b.z - a.z) * (p.x - a.x), way = Math.sign(off(inside)) * (same ? 1 : -1);
  return outline.flatMap((p, i) => {
    const q = outline[(i + 1) % outline.length]!, at = off(p) * way, to = off(q) * way, share = at / (at - to);
    const met = at * to < 0 ? [{ x: p.x + (q.x - p.x) * share, z: p.z + (q.z - p.z) * share }] : [];
    return at >= 0 ? [p, ...met] : met;
  });
}
/** What is left of a convex outline round a hole, as convex pieces, also where the hole runs out over its edge. */
export function roundHole(outline: readonly FlatPoint[], hole: readonly FlatPoint[]): FlatPoint[][] {
  const middle = { x: hole.reduce((sum, p) => sum + p.x, 0) / hole.length, z: hole.reduce((sum, p) => sum + p.z, 0) / hole.length };
  const left: FlatPoint[][] = [];
  let rest: readonly FlatPoint[] = outline;
  hole.forEach((a, i) => {
    const b = hole[(i + 1) % hole.length]!;
    left.push(sideOf(rest, a, b, middle, false));
    rest = sideOf(rest, a, b, middle, true);
  });
  return left.filter(piece => piece.length > 2);
}
/** The top board or rail `mesh` draws (its whole geometry `whole`) without the places bowls hang in; `holes` in the axes of
 * the cabinet it is drawn in. */
export function boardRoundHoles(mesh: THREE.Mesh, whole: THREE.BufferGeometry, holes: readonly (readonly FlatPoint[])[]): THREE.BufferGeometry {
  whole.computeBoundingBox();
  const { min, max } = whole.boundingBox!, { x, y, z } = mesh.position;
  let pieces: readonly (readonly FlatPoint[])[] = [[{ x: min.x, z: min.z }, { x: min.x, z: max.z }, { x: max.x, z: max.z }, { x: max.x, z: min.z }]];
  for (const hole of holes) pieces = pieces.flatMap(piece => roundHole(piece, hole.map(p => ({ x: p.x - x, z: p.z - z }))));
  if (!pieces.length) return new THREE.BufferGeometry();
  const geometry = mergeGeometries(pieces.map(piece => flatSlab(new THREE.Shape(flat(piece)), max.y - min.y)))!;
  const { board, grainDirection, boardMapping } = (mesh.material as THREE.Material).userData;
  return board ? boardUVs(geometry, boardSeed(x, y, z), grainDirection, boardMapping) : geometry;
}
