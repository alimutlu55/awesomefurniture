import type * as THREE from 'three';
import { VENEER_TILE } from './wood-textures';
import type { Point2 } from './frame-geometry';

/**
 * A formed corner board as built (docs/handoffs/rounded-corners.md, D12): the frame extrudes its band from its outline as
 * any shaped board; this bends its look. The faces along the curve shade smooth (each vertex takes the curve's own normal
 * where it stands) and the grain runs round the bend (u is the length along the curve), as on the formed board itself.
 * The board's flat ends and its front and back faces keep their own normals and veneer. Centimetres, cabinet-centred.
 */

/** Where `p` falls on `line`: its length along it and the line's unit tangent there. */
function along(line: readonly Point2[], p: Point2): { s: number; tx: number; ty: number } {
  let best = { d: Infinity, s: 0, tx: 1, ty: 0 }, run = 0;
  for (let k = 0; k + 1 < line.length; k++) {
    const a = line[k]!, b = line[k + 1]!, dx = b.x - a.x, dy = b.y - a.y, len = Math.hypot(dx, dy);
    if (len < 1e-9) continue;
    const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / (len * len)));
    const d = Math.hypot(a.x + t * dx - p.x, a.y + t * dy - p.y);
    if (d < best.d) best = { d, s: run + t * len, tx: dx / len, ty: dy / len };
    run += len;
  }
  return best;
}

/** Bends a formed board's mesh: `line` is its outer line, as the outline gives it. */
export function bendFormedBoard(mesh: THREE.Mesh, line: readonly Point2[]): void {
  const geometry = mesh.geometry as THREE.BufferGeometry, pos = geometry.getAttribute('position'), normal = geometry.getAttribute('normal');
  const uv = geometry.getAttribute('uv'), material = (Array.isArray(mesh.material) ? mesh.material[0] : mesh.material) as THREE.Material | undefined;
  if (!pos || !normal || line.length < 2) return;
  const mapping = material?.userData?.boardMapping as { sizeCm?: readonly [number, number]; grainAxis?: 'u' | 'v' } | undefined;
  const size = mapping?.sizeCm ?? [VENEER_TILE, VENEER_TILE], vertical = mapping?.grainAxis === 'v';
  for (let i = 0; i < pos.count; i++) {
    const nx = normal.getX(i), ny = normal.getY(i), nz = normal.getZ(i);
    // The front and back faces (along the depth) and the flat ends (square to the curve) stay as extruded.
    if (Math.abs(nz) > .5) continue;
    const at = along(line, { x: pos.getX(i) + mesh.position.x, y: pos.getY(i) + mesh.position.y });
    if (Math.abs(nx * at.tx + ny * at.ty) > .5) continue;
    // The curve's own normal, on the side the face looks to.
    const side = nx * -at.ty + ny * at.tx >= 0 ? 1 : -1;
    normal.setXYZ(i, -at.ty * side, at.tx * side, 0);
    if (uv) {
      const u = at.s / size[0]!, v = pos.getZ(i) / size[1]!;
      uv.setXY(i, vertical ? v : u, vertical ? u : v);
    }
  }
  normal.needsUpdate = true;
  if (uv) uv.needsUpdate = true;
}
