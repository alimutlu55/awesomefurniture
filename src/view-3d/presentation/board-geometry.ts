import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { createRenderAssetCache } from './render-asset-cache';
import { plyLayers } from './plywood-look';
import { VENEER_TILE } from './wood-textures';
import type { BoardDecorSKU } from '../../catalogue/domain/materials/decor-types';

/** A sanded, lacquered board edge: 1.5 mm, enough to catch a line of light, not a rounded edge. */
export const BOARD_EDGE = .15;

/** A board w × h × d (centimetres) with its edges eased by BOARD_EDGE. Its size is the board's nominal size,
 * so joins, hit areas and measurements are unchanged. */
export function boardBox(w: number, h: number, d: number) {
  const r = Math.min(BOARD_EDGE, Math.min(w, h, d) / 2 - .01);
  return r > .02 ? new RoundedBoxGeometry(w, h, d, 1, r) : new THREE.BoxGeometry(w, h, d);
}

/** The vertices of every eased board, as RoundedBoxGeometry lays them at one segment: the corner of its box each stands at
 * (three signs) and the way it faces from there (three numbers). Read once: only the size differs from board to board. */
let easedVertices: { readonly corner: Float64Array; readonly normal: Float64Array; readonly groups: THREE.BufferGeometry['groups'] } | undefined;
function easedBox() {
  const unit = new THREE.BoxGeometry(1, 1, 1, 3, 3, 3), at = unit.toNonIndexed().attributes.position!.array, halfSegment = .5 / 3;
  const corner = new Float64Array(at.length), normal = new Float64Array(at.length), n = new THREE.Vector3();
  for (let i = 0; i < at.length; i += 3) {
    n.fromArray(at, i).toArray(corner, i);
    for (let k = 0; k < 3; k++) { corner[i + k] = Math.sign(corner[i + k]!); n.setComponent(k, n.getComponent(k) - corner[i + k]! * halfSegment); }
    n.normalize().toArray(normal, i);
  }
  return { corner, normal, groups: unit.groups };
}
/** `boardBox` for a board that is given its UVs next (`boardUVs`): the same geometry without the UVs three works out for it,
 * which take most of the time a board does and are written over. */
function bareBoard(w: number, h: number, d: number): THREE.BufferGeometry {
  const r = Math.min(BOARD_EDGE, Math.min(w, h, d) / 2 - .01);
  if (!(r > .02)) return boardBox(w, h, d);
  const { corner, normal, groups } = easedVertices ??= easedBox();
  const flat = [w, h, d].map(size => size * .5 - r), positions = new Float32Array(corner.length);
  for (let i = 0; i < corner.length; i++) positions[i] = flat[i % 3]! * corner[i]! + normal[i]! * r;
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(normal), 3));
  geometry.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(corner.length / 3 * 2), 2));
  for (const g of groups) geometry.addGroup(g.start, g.count, g.materialIndex);
  return Object.assign(geometry, { type: 'RoundedBoxGeometry', parameters: { width: w, height: h, depth: d, segments: 1, radius: r } });
}

/** A decor's scan: the size it shows (its image's u and v, centimetres) and which way its grain runs in it. */
export interface BoardMapping {
  readonly sizeCm: readonly [number, number];
  readonly grainAxis: 'u' | 'v';
  /** A plywood's layers, drawn on its raw edges (plywood-look.ts): its geometry then carries the `ply` attribute. */
  readonly plies?: number | undefined;
}
export const scanMapping = (sku: Pick<BoardDecorSKU, 'pbr' | 'plies'>): BoardMapping => ({ sizeCm: sku.pbr.textureSizeCm ?? [231.1, 130], grainAxis: sku.pbr.textureGrainAxis ?? 'u',
  ...(sku.plies ? { plies: sku.plies } : {}) });

/** Where a front lies on its decor's scan, on the x and the y of its face, centimetres: where the scan stands at its lower
 * left corner. `corner` is that corner in the geometry's own coordinates; unset, its bounding box's. */
export interface ScanPlace { readonly start: readonly [number, number]; readonly corner?: readonly [number, number] | undefined }

/** UVs at the veneer's true scale, with the grain along the board: one UV unit is one VENEER_TILE, u runs
 * along the board's longer edge in the front view (up a side or a back, across a shelf or a top) on every face
 * that contains it, and each board starts at its own place on the sheet (`seed`, from where it stands), so
 * boards do not repeat one another and keep their figure when the wardrobe is rebuilt.
 * A front whose figure runs on from its neighbour's starts at its place in the panel they are cut from instead (`place`).
 * Works for any geometry: each vertex is mapped in the plane its normal faces most. */
export function boardUVs(geometry: THREE.BufferGeometry, seed: number, direction?: 'vertical' | 'horizontal' | 'none', mapping?: BoardMapping, place?: ScanPlace) {
  geometry.computeBoundingBox();
  const box = geometry.boundingBox!, size = box.getSize(new THREE.Vector3());
  // Plywood is cut with its face grain along the part, whichever way the part stands.
  const longest = [0, 1, 2].reduce((best, a) => size.getComponent(a) > size.getComponent(best) + 1e-6 ? a : best, 0);
  const grain = mapping?.plies ? longest : direction === 'vertical' && size.y > Math.min(size.x, size.z) ? 1 : direction === 'horizontal' ? 0 : size.y > size.x ? 1 : 0;
  const pos = geometry.attributes.position as THREE.BufferAttribute, normal = geometry.attributes.normal as THREE.BufferAttribute | undefined;
  const uv = (geometry.attributes.uv as THREE.BufferAttribute | undefined) ?? new THREE.BufferAttribute(new Float32Array(pos.count * 2), 2);
  const du = fraction(seed * 12.9898), dv = fraction(seed * 78.233);
  const p = [0, 0, 0], n = [0, 0, 0];
  const imageSize = mapping?.sizeCm ?? (direction ? [231.1, 130] : [VENEER_TILE, VENEER_TILE]);
  const verticalImageGrain = mapping?.grainAxis === 'v';
  const minimum = box.min.toArray(), extent = size.toArray(), corner = place?.corner ?? minimum;
  function cut(axis: number, tile: number, offset: number) {
    if (place && axis < 2) return (place.start[axis]! + p[axis]! - corner[axis]!) / tile;
    if (!mapping || extent[axis]! > tile) return p[axis]! / tile + offset;
    return (p[axis]! - minimum[axis]! + offset * (tile - extent[axis]!)) / tile;
  }
  for (let i = 0; i < pos.count; i++) {
    p[0] = pos.getX(i); p[1] = pos.getY(i); p[2] = pos.getZ(i);
    n[0] = Math.abs(normal?.getX(i) ?? 0); n[1] = Math.abs(normal?.getY(i) ?? 0); n[2] = Math.abs(normal?.getZ(i) ?? 1);
    const facing = n[0]! >= n[1]! && n[0]! >= n[2]! ? 0 : n[1]! >= n[2]! ? 1 : 2;
    const inFace = [0, 1, 2].filter(a => a !== facing);
    const u = inFace.includes(grain) ? grain : inFace[0]!, v = inFace.find(a => a !== u)!;
    // Egger full-board scans have horizontal grain; the Swiss Krono sample has vertical grain.
    // Keep a cut that fits inside a single scan. Crossing a mirrored tile edge
    // halfway across a door makes every knot appear twice, reflected in place.
    const a = verticalImageGrain ? v : u, b = verticalImageGrain ? u : v;
    uv.setXY(i, cut(a, imageSize[0]!, du), cut(b, imageSize[1]!, dv));
  }
  uv.needsUpdate = true;
  geometry.setAttribute('uv', uv);
  if (mapping?.plies) plyLayers(geometry, mapping.plies);
  return geometry;
}

/** A stable seed for a board from where it stands. */
export const boardSeed = (x: number, y: number, z: number) => fraction(Math.sin(x * 12.9898 + y * 78.233 + z * 37.719) * 43758.5453) * 1000;

function fraction(x: number) { return x - Math.floor(x); }

/** One editor's immutable board buffers. A rebuild may replace the mesh and its
 * material while keeping the same cut and veneer coordinates on the GPU. */
export function createBoardGeometryCache() {
  const cache = createRenderAssetCache();
  function get(w: number, h: number, d: number, seed: number, direction?: Parameters<typeof boardUVs>[2], mapping?: BoardMapping, place?: ScanPlace) {
    // A front that runs on is told from others by its place on the scan, wherever it stands.
    const key = JSON.stringify([w, h, d, place?.start ?? seed, direction, mapping?.sizeCm, mapping?.grainAxis, mapping?.plies]);
    return cache.geometry(key, () => boardUVs(bareBoard(w, h, d), seed, direction, mapping, place));
  }
  return { ...cache, get };
}
