import type { InstallationPose } from './end-panels';
import { cabinetBoards } from '../../../furniture/domain/boards/cabinet-boards';
import { cornerCabinetWidths } from '../../../furniture/domain/kitchen/corner-widths';
import { installationSolid, localSolid } from '../../../furniture/domain/kitchen/installation-parts';
import { installationKind } from '../../../design/domain/kitchen/kitchen-units';

import type { StudioContext } from '../../../catalogue/domain/studio-context';
/** Reserved footprints plus actual stock outside them. Finished fronts constrain installation parts
 * even where the front is beyond its carcass. Plain geometry-only clients need no fitting data. */
type Envelope = { state: { w: number; h: number; d: number } };
/**
 * A kitchen unit's boards at its front face (its fronts and what stands out with them), by its design and its corner
 * widths. Placing a new piece tries many poses and asks for every unit's solids at each (pieces/cabinet-placement.ts):
 * the boards of a unit that did not change are the same each time, so they are worked out once and kept, by the design's
 * content (a design may be changed in place) under the studio context they were read with: one runtime (the MCP
 * server) answers several businesses.
 */
const FACE_CACHE_SIZE = 400;
const faceCaches = new WeakMap<StudioContext, Map<string, ReturnType<typeof cabinetBoards>>>();
function frontFaces(studioCtx: StudioContext, unit: InstallationPose, widths: ReturnType<typeof cornerCabinetWidths>) {
  const faceCache = faceCaches.get(studioCtx) ?? new Map<string, ReturnType<typeof cabinetBoards>>();
  faceCaches.set(studioCtx, faceCache);
  const key = JSON.stringify([unit.state, widths]), kept = faceCache.get(key);
  if (kept) return kept;
  const faces = cabinetBoards(studioCtx, unit.state, widths).filter(b => b.z0 >= unit.state.d - 1e-7);
  if (faceCache.size >= FACE_CACHE_SIZE) faceCache.delete(faceCache.keys().next().value!);
  faceCache.set(key, faces);
  return faces;
}
export function installationCollisionSolids<T extends Envelope>(studioCtx: StudioContext, poses: readonly T[], context: readonly Envelope[] = poses) {
  return poses.flatMap<T | (ReturnType<typeof installationSolid> & { frontStock?: boolean; installationStock?: boolean })>(p => {
    const unit = p as unknown as InstallationPose;
    if (installationKind(unit.state)) return [p, { ...installationSolid(studioCtx, unit), installationStock: true }];
    if (!unit.state.secs || unit.state.product !== 'kitchen') return [p];
    const faces = frontFaces(studioCtx, unit, cornerCabinetWidths(studioCtx, unit, context as unknown as InstallationPose[]))
      .map(b => ({ ...localSolid(unit, b), frontStock: true }));
    return [p, ...faces];
  });
}
/** Front extensions apply to installation contact, leaving normal carcass/fixture rules intact. */
type CollisionPart = { id?: string | number; state: { w: number; h: number; d: number; unit?: unknown }; frontStock?: boolean; installationStock?: boolean;
  cornerGuardFor?: string | number; cornerFront?: boolean; worktop?: boolean };
export function installationPair(a: CollisionPart, b: CollisionPart) {
  // A corner guard is no part: it tests only the named neighbour's front, never a worktop (a unit beside a run's 2 cm
  // overhang would otherwise stop 2 cm short of the wall).
  if (a.cornerGuardFor !== undefined && b.cornerGuardFor !== undefined) return false;
  if (a.cornerGuardFor !== undefined) return b.cornerFront === true && b.id === a.cornerGuardFor;
  if (b.cornerGuardFor !== undefined) return a.cornerFront === true && a.id === b.cornerGuardFor;
  // Worktops are solid to everything else but each other: two runs' worktops meet in a corner joint.
  if (a.worktop || b.worktop) return !(a.worktop && b.worktop);
  if (a.cornerFront || b.cornerFront) return false;
  // A door or drawer front is as solid as the carcass behind it: nothing may stand in it.
  return true;
}
