import * as THREE from 'three';

/**
 * Measure: the edges and corners of the part under the pointer. A part's edges are read once from its shape (a board's
 * are its box's; any other shape's are where two faces meet at an angle, and where a face ends) and kept with it; of those, the ones that bound the face that was met
 * are offered: the nearest corner within reach on screen, else the nearest point on an edge. So a measure starts and
 * ends on what is really there, whatever the part's shape or how the piece is turned.
 */
export interface FaceHit { readonly object: THREE.Object3D; readonly face?: THREE.Face | null | undefined; readonly point: THREE.Vector3; readonly instanceId?: number | undefined }
export interface EdgeSnap { readonly point: THREE.Vector3; readonly edge: readonly [THREE.Vector3, THREE.Vector3]; /** From the pointer, on screen. */ readonly pixels: number }
/** What a face offers the pointer: its corners and the nearest point on each of its edges, those within reach. */
export interface FaceSnaps { readonly corners: EdgeSnap[]; readonly edges: EdgeSnap[] }
export interface SnapReach { /** How near a corner takes the point (px). */ readonly corner: number; /** How near an edge does (px). */ readonly edge: number }

/** A part with more points than this is not read for edges (a garment, a tap): the point stays where it was put. */
const MOST_POINTS = 9000;
/** Faces that meet at less than this (degrees) are one surface: a curve's facets are not edges. */
const CREASE = 25;
/** How far off the met face an edge may be and still bound it (cm). */
const ON_FACE = .05;
const EDGES = new WeakMap<THREE.BufferGeometry, ArrayLike<number> | null>();
const a = new THREE.Vector3(), b = new THREE.Vector3(), on = new THREE.Vector3(), own = new THREE.Matrix4(), normal = new THREE.Vector3();

/** The twelve edges of a box, as pairs of its corners (each corner three of: 0 the least, 1 the most, along x, y, z). */
const BOX_EDGES = [[0, 0, 0, 1, 0, 0], [0, 1, 0, 1, 1, 0], [0, 0, 1, 1, 0, 1], [0, 1, 1, 1, 1, 1], [0, 0, 0, 0, 1, 0], [1, 0, 0, 1, 1, 0], [0, 0, 1, 0, 1, 1], [1, 0, 1, 1, 1, 1],
  [0, 0, 0, 0, 0, 1], [1, 0, 0, 1, 0, 1], [0, 1, 0, 0, 1, 1], [1, 1, 0, 1, 1, 1]] as const;

/** A part's edges in its own shape, as pairs of points. A board is a box, and its edges are its box's: its arrises are
 * eased round, so its faces meet in no sharp line, and a tape is held to the board's full size. Any other shape gives
 * the lines where its faces meet at an angle or end. */
function edgesOf(geometry: THREE.BufferGeometry): ArrayLike<number> | null {
  let edges = EDGES.get(geometry);
  if (edges === undefined) {
    const count = geometry.getAttribute('position')?.count ?? 0;
    edges = null;
    if (count && /Box/.test(geometry.type)) {
      if (!geometry.boundingBox) geometry.computeBoundingBox();
      const box = geometry.boundingBox!, at = (side: number, axis: 'x' | 'y' | 'z') => side ? box.max[axis] : box.min[axis];
      edges = BOX_EDGES.flatMap(([ax, ay, az, bx, by, bz]) => [at(ax, 'x'), at(ay, 'y'), at(az, 'z'), at(bx, 'x'), at(by, 'y'), at(bz, 'z')]);
    } else if (count && count <= MOST_POINTS) {
      const made = new THREE.EdgesGeometry(geometry, CREASE);
      edges = made.getAttribute('position').array;
      made.dispose();
    }
    EDGES.set(geometry, edges);
  }
  return edges;
}

/** Where a part's own shape stands in the room: its place, and for one of many drawn as one its own place among them. */
export function partMatrix(hit: FaceHit, into = new THREE.Matrix4()): THREE.Matrix4 {
  const mesh = hit.object as THREE.InstancedMesh;
  if (mesh.isInstancedMesh && hit.instanceId !== undefined) { mesh.getMatrixAt(hit.instanceId, own); return into.multiplyMatrices(mesh.matrixWorld, own); }
  return into.copy(hit.object.matrixWorld);
}

/** The way the met face looks, in the room, turned to face where the ray came from. */
export function faceNormal(hit: FaceHit, ray: THREE.Vector3, into = new THREE.Vector3()): THREE.Vector3 {
  into.copy(hit.face!.normal).transformDirection(partMatrix(hit, matrix));
  return into.dot(ray) > 0 ? into.negate() : into;
}
const matrix = new THREE.Matrix4();

/** The corners of the met face and the nearest point on each of its edges, those within reach of the pointer; none where
 * the part is not read for edges. All of them, not the nearest: which one is taken is judged across every face near the
 * pointer (scene-picking.js), where one in front is taken before one behind it. */
export function snapToFace(hit: FaceHit, ray: THREE.Ray, pixels: (point: THREE.Vector3) => number, reach: SnapReach): FaceSnaps {
  const geometry = (hit.object as THREE.Mesh).geometry as THREE.BufferGeometry | undefined, edges = geometry && hit.face ? edgesOf(geometry) : null;
  const found: FaceSnaps = { corners: [], edges: [] };
  if (!edges) return found;
  const place = partMatrix(hit, matrix);
  normal.copy(hit.face!.normal).transformDirection(place);
  for (let i = 0; i + 5 < edges.length; i += 6) {
    a.set(edges[i]!, edges[i + 1]!, edges[i + 2]!).applyMatrix4(place); b.set(edges[i + 3]!, edges[i + 4]!, edges[i + 5]!).applyMatrix4(place);
    if (Math.abs(normal.dot(on.subVectors(a, hit.point))) > ON_FACE || Math.abs(normal.dot(on.subVectors(b, hit.point))) > ON_FACE) continue;
    for (const end of [a, b]) {
      const at = pixels(end);
      if (at <= reach.corner) found.corners.push({ point: end.clone(), edge: [a.clone(), b.clone()], pixels: at });
    }
    ray.distanceSqToSegment(a, b, undefined, on);
    const at = pixels(on);
    if (at <= reach.edge) found.edges.push({ point: on.clone(), edge: [a.clone(), b.clone()], pixels: at });
  }
  return found;
}
