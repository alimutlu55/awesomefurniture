import type { Studio } from '../../design/domain/studio/studio';
import { mergeCorners, moveCorner } from '../domain/studio-edit';
import { joinFreeEnd } from '../domain/studio-draw';
import { snapCorner } from './studio-drag';

/** Screen-sized snap targets, including a real shared junction along another wall. */
export function snapPlanCorner(studio: Studio, id: string, raw: { x: number; z: number }, zoom: number) {
  const tolerance = 14 / zoom, joined = joinFreeEnd(studio, id, raw, tolerance);
  if (joined) return { room: joined.room, guides: [{ a: joined.at, b: joined.at, label: 'Join walls' }] };
  const snap = snapCorner(studio, id, raw, { x: null, z: null, ray: null, join: null }, 10 / zoom, true);
  const moved = moveCorner(studio, id, snap.at.x, snap.at.z);
  return { room: moved && snap.locks.join ? mergeCorners(moved, id, snap.locks.join) : moved, guides: snap.guides };
}
