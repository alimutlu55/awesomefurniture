import type { Studio } from '../../domain/studio/studio';
import { mergeCorners, moveCorner } from '../../domain/studio/studio-edit';
import { joinFreeEnd } from '../../domain/studio/studio-draw';
import { snapCorner } from './studio-drag';
import { requireStudioCtx, type StudioContext } from '../../domain/catalog/studio-context';

/** Points and corners snapped in the plan, under the studio's items. */
export function createStudio2dSnap({ studioCtx }: { readonly studioCtx: StudioContext }) {
  requireStudioCtx(studioCtx, 'createStudio2dSnap');

  /** Screen-sized snap targets, including a real shared junction along another wall. */
  function snapPlanCorner(studio: Studio, id: string, raw: { x: number; z: number }, zoom: number) {
    const tolerance = 14 / zoom, joined = joinFreeEnd(studioCtx, studio, id, raw, tolerance);
    if (joined) return { room: joined.room, guides: [{ a: joined.at, b: joined.at, label: 'Join walls' }] };
    const snap = snapCorner(studio, id, raw, { x: null, z: null, ray: null, join: null }, 10 / zoom, true);
    const moved = moveCorner(studioCtx, studio, id, snap.at.x, snap.at.z);
    return { room: moved && snap.locks.join ? mergeCorners(studioCtx, moved, id, snap.locks.join) : moved, guides: snap.guides };
  }
  return { snapPlanCorner };
}
