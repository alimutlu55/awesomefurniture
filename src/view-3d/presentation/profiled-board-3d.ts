import * as THREE from 'three';
import { insetAt, type BoardProfile, type EdgePoint, type EdgeSection } from '../../furniture/domain/wardrobe/top-edge';
import { BOARD_EDGE, boardSeed, boardUVs } from './board-geometry';

/** A board whose edges are shaped (`Board.profile`), as its box stands: cm. */
interface ProfiledBoard { readonly x0: number; readonly x1: number; readonly y0: number; readonly y1: number; readonly z0: number; readonly z1: number; readonly profile?: BoardProfile | undefined }

/** Two faces that meet at less than this are one curve: shaded smooth. The cosine of 30 degrees. */
const SMOOTH = .866;

/** An edge's section with its square corners eased as every other board's are (board-geometry.ts `boardBox`). */
function eased(section: EdgeSection, thickness: number, by: number): EdgePoint[] {
  const near = by * (1 - Math.SQRT1_2), first = section[0]!, last = section[section.length - 1]!, out = [...section];
  const square = (p: EdgePoint, next: EdgePoint) => p.in < 1e-6 && next.in < 1e-6;
  if (by && square(last, section[section.length - 2]!)) out.splice(-1, 1, { in: 0, up: thickness - by }, { in: near, up: thickness - near }, { in: by, up: thickness });
  if (by && square(first, section[1]!)) out.splice(0, 1, { in: by, up: 0 }, { in: near, up: near }, { in: 0, up: by });
  return out;
}

/**
 * A board drawn with its edges as they are cut: its outline at each height at which an edge turns, each a mitre at its
 * corners, joined into its faces. Centred on the board's box, like `boardBox`. `ease`: how far its square corners are
 * sanded (none for a drawing's outline).
 */
export function profiledBoardGeometry(b: ProfiledBoard, ease = BOARD_EDGE): THREE.BufferGeometry {
  const w = b.x1 - b.x0, h = b.y1 - b.y0, d = b.z1 - b.z0, square: EdgeSection = [{ in: 0, up: 0 }, { in: 0, up: h }];
  const { front, left, right } = b.profile ?? {}, sections = [front, right, undefined, left].map(s => eased(s ?? square, h, ease));
  const ups = [...new Set(sections.flatMap(s => s.map(p => Math.round(p.up * 1e6) / 1e6)))].sort((p, q) => p - q);
  /** The board's outline at a height, from its front left corner round to the right. */
  const outline = (up: number) => {
    const [f, r, k, l] = sections.map(s => insetAt(s, up)) as [number, number, number, number];
    const x0 = -w / 2 + l, x1 = w / 2 - r, z1 = d / 2 - f, z0 = -d / 2 + k, y = up - h / 2;
    return [new THREE.Vector3(x0, y, z1), new THREE.Vector3(x1, y, z1), new THREE.Vector3(x1, y, z0), new THREE.Vector3(x0, y, z0)];
  };
  const rings = ups.map(outline), positions: number[] = [], normals: number[] = [];
  const push = (p: THREE.Vector3, n: THREE.Vector3) => { positions.push(p.x, p.y, p.z); normals.push(n.x, n.y, n.z); };
  const quad = (a: THREE.Vector3, b_: THREE.Vector3, c: THREE.Vector3, e: THREE.Vector3, low: THREE.Vector3, high: THREE.Vector3) => {
    push(a, low); push(b_, low); push(c, high); push(a, low); push(c, high); push(e, high);
  };
  const up = new THREE.Vector3(0, 1, 0), down = new THREE.Vector3(0, -1, 0), first = rings[0]!, last = rings[rings.length - 1]!;
  for (let edge = 0; edge < 4; edge++) {
    const next = (edge + 1) % 4;
    const facets = rings.slice(1).map((ring, k) => {
      const below = rings[k]!, along = below[next]!.clone().sub(below[edge]!), rise = ring[edge]!.clone().sub(below[edge]!);
      return new THREE.Vector3().crossVectors(along, rise).normalize();
    });
    const shared = (k: number, own: THREE.Vector3) => {
      const near = [facets[k - 1], facets[k]].filter((n): n is THREE.Vector3 => !!n && n.dot(own) > SMOOTH);
      return near.reduce((sum, n) => sum.add(n), new THREE.Vector3()).normalize();
    };
    facets.forEach((n, k) => quad(rings[k]![edge]!, rings[k]![next]!, rings[k + 1]![next]!, rings[k + 1]![edge]!, shared(k, n), shared(k + 1, n)));
  }
  quad(last[0]!, last[1]!, last[2]!, last[3]!, up, up);
  quad(first[3]!, first[2]!, first[1]!, first[0]!, down, down);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(positions.length / 3 * 2), 2));
  return geometry;
}

/** Gives a board drawn as its box its shaped edges, its veneer laid on it as on the box. */
export function profileBoard(mesh: THREE.Mesh, b: ProfiledBoard): void {
  const material = (Array.isArray(mesh.material) ? mesh.material[0] : mesh.material) as THREE.Material | undefined, { x, y, z } = mesh.position;
  mesh.geometry = profiledBoardGeometry(b);
  if (material?.userData?.board) boardUVs(mesh.geometry, boardSeed(x, y, z), material.userData.grainDirection, material.userData.boardMapping);
}
