import { wallLine, type Studio } from '../../design/domain/studio/studio';
import { door2DPlan, wall2DPlan } from '../../room/domain/studio-plan';
import { fixturePlace } from '../../room/domain/fixtures/fixture-place';
import { fixturePiece } from '../domain/pieces/pieces';
import { moveOpening } from '../../room/domain/studio-edit';
import type { Point2D } from '../../room/presentation/studio-2d-canvas';
import { requireStudioCtx, type StudioContext } from '../../catalogue/domain/studio-context';

export interface WallAsset { kind: 'opening' | 'fixture'; id: string }
/** How far, in screen pixels, a finger may land from a thin wall, opening or fixture and still take it. */
export const FINGER_REACH = 22;
const distanceToSegment = (p: Point2D, a: Point2D, b: Point2D) => {
  const dx = b.x - a.x, dz = b.z - a.z, length = dx * dx + dz * dz;
  const t = length ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.z - a.z) * dz) / length)) : 0;
  return Math.hypot(p.x - a.x - t * dx, p.z - a.z - t * dz);
};

/** A finger may land anywhere inside a door swing, or within 22 px of a wall asset's footprint. */
export function nearbyWallAsset(studio: Studio, point: Point2D, zoom: number): WallAsset | null {
  const hits: { asset: WallAsset; distance: number }[] = [];
  for (const o of studio.openings) {
    const w = studio.walls.find(w => w.id === o.wall), line = w && wallLine(studio, w);
    if (!w || !line) continue;
    const at = (s: number) => ({ x: line.a.x + line.ux * s + line.nx * w.thickness / 2, z: line.a.z + line.uz * s + line.nz * w.thickness / 2 });
    let distance = distanceToSegment(point, at(o.offset - o.width / 2), at(o.offset + o.width / 2));
    const door = o.kind === 'door' ? door2DPlan(studio, o) : null;
    if (door) {
      const dx = point.x - door.hingePoint.x, dz = point.z - door.hingePoint.z;
      const ux = (door.closedPoint.x - door.hingePoint.x) / door.radius, uz = (door.closedPoint.z - door.hingePoint.z) / door.radius;
      const fx = (door.openPoint.x - door.hingePoint.x) / door.radius, fz = (door.openPoint.z - door.hingePoint.z) / door.radius;
      if (dx * ux + dz * uz >= 0 && dx * fx + dz * fz >= 0 && Math.hypot(dx, dz) <= door.radius) distance = 0;
      distance = Math.min(distance, distanceToSegment(point, door.hingePoint, door.openPoint));
    }
    hits.push({ asset: { kind: 'opening', id: o.id }, distance: distance * zoom });
  }
  for (const f of studio.fixtures ?? []) {
    const place = fixturePlace(studio, f); if (!place) continue;
    const c = place.solid, a = c.angle * Math.PI / 180, dx = point.x - c.x, dz = point.z - c.z;
    const x = Math.abs(dx * Math.cos(a) - dz * Math.sin(a)), z = Math.abs(dx * Math.sin(a) + dz * Math.cos(a));
    const distance = Math.hypot(Math.max(0, x - c.state.w / 2), Math.max(0, z - c.state.d / 2)) * zoom;
    hits.push({ asset: { kind: 'fixture', id: f.id }, distance });
  }
  return hits.filter(h => h.distance <= FINGER_REACH).sort((a, b) => a.distance - b.distance)[0]?.asset ?? null;
}

/** The wall whose plan outline is nearest `point` and within `reach` screen pixels of it: a wall is a few pixels thick
 * on a phone, thinner than a fingertip. Inside the outline is a distance of 0. */
export function nearbyWall(studio: Studio, point: Point2D, zoom: number, reach = FINGER_REACH): string | null {
  let best: { id: string; distance: number } | null = null;
  for (const w of studio.walls) {
    const solid = wall2DPlan(studio, w)?.solid;
    if (!solid) continue;
    const edges = solid.map((a, i) => distanceToSegment(point, a, solid[(i + 1) % solid.length]!));
    const distance = (insidePolygon(point, solid) ? 0 : Math.min(...edges)) * zoom;
    if (distance <= reach && (!best || distance < best.distance)) best = { id: w.id, distance };
  }
  return best?.id ?? null;
}
const insidePolygon = (p: Point2D, poly: readonly Point2D[]) => poly.reduce((inside, a, i) => {
  const b = poly[(i + poly.length - 1) % poly.length]!;
  return (a.z > p.z) !== (b.z > p.z) && p.x < (b.x - a.x) * (p.z - a.z) / (b.z - a.z) + a.x ? !inside : inside;
}, false);

/** Preserve direct furniture/visible corner hits, while allowing a finger to miss a thin window or utility. */
export function pickWallAsset(studio: Studio | null, point: Point2D, zoom: number, target: Element): WallAsset | null {
  for (const [attribute, kind] of [['data-opening-id', 'opening'], ['data-fixture-id', 'fixture']] as const) {
    const el = target.closest(`[${attribute}]`);
    if (el) return { kind, id: el.getAttribute(attribute)! };
  }
  if (!studio || target.closest('[data-cabinet-id]')) return null;
  const corner = target.closest('[data-corner-id]');
  const c = corner && studio.corners.find(c => c.id === corner.getAttribute('data-corner-id'));
  if (c && Math.hypot(c.x - point.x, c.z - point.z) * zoom <= 10) return null;
  return nearbyWallAsset(studio, point, zoom);
}

/** Doors and windows slid along a wall in the plan, under the studio's items. */
export function createStudio2dAssets({ studioCtx }: { readonly studioCtx: StudioContext }) {
  requireStudioCtx(studioCtx, 'createStudio2dAssets');

  /** Slide by the pointer's travel, not its absolute position: grabbing an edge never recentres the item. */
  function slideWallAsset(studio: Studio, original: Studio, asset: WallAsset, from: Point2D, to: Point2D): Studio | null {
    const fixture = asset.kind === 'fixture' ? original.fixtures?.find(f => f.id === asset.id) : undefined;
    const item = asset.kind === 'opening' ? original.openings.find(o => o.id === asset.id) : fixture;
    const wall = item && original.walls.find(w => w.id === item.wall), line = wall && wallLine(original, wall);
    if (!item || !wall || !line) return null;
    const offset = item.offset + (to.x - from.x) * line.ux + (to.z - from.z) * line.uz;
    if (!fixture) return moveOpening(studioCtx, studio, asset.id, Math.round(offset));
    const piece = fixturePiece(studioCtx, fixture), limits = piece.range(original);
    return limits ? piece.slide(studio, Math.max(limits[0], Math.min(limits[1], Math.round(offset)))) : null;
  }
  return { slideWallAsset };
}
