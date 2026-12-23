/**
 * The steps of an installation plan: which pieces stand in one run and move together, and how far a run moves for its
 * boards, corner strips and walls. The plan itself, with the order of the steps, is installation-layout.ts.
 */
import type { PanelPose } from './end-panels';
import type { InstallationPose } from './installation-layout';
import { sidePanelThickness } from './panel-values';
import { localSolid } from './installation-parts';
import { unitAxes, RUN_TOLERANCE } from './kitchen-runs';
import { installationKind, isFixture, isWorktopFixture } from './kitchen-units';
import { cabinetBoards } from '../drawings/cabinet-boards';
import { cornerCabinetWidths } from './corner-widths';
import { boxAxes, boxesOverlap, boxRadius } from '../geometry/box-collision';
import { worktopThickness } from '../materials/configured-materials';
import type { StudioContext } from '../catalog/studio-context';

export const EPS = 1e-7;
const geometry = { cabinetOverlaps: boxesOverlap, cabinetAxes: boxAxes, cabinetRadius: boxRadius };
export const sameDirection = (a: PanelPose, b: PanelPose) => Math.abs(Math.sin((a.angle - b.angle) * Math.PI / 180)) < EPS
  && Math.cos((a.angle - b.angle) * Math.PI / 180) > 0;
export const normal = (p: InstallationPose) => p.state.product === 'kitchen' && !installationKind(p.state) && !isFixture(p.state);
export const at = (p: PanelPose, axis: { x: number; z: number }) => p.x * axis.x + p.z * axis.z;
export const vertical = (a: PanelPose, b: PanelPose) => (a.y ?? 0) < (b.y ?? 0) + b.state.h - EPS && (b.y ?? 0) < (a.y ?? 0) + a.state.h - EPS;

/** A floor run carries its aligned upper row with it, preserving appliance/upper alignment.
 * Include explicit separators and supported fixtures. Editing an upper row never shifts the floor row. */
export function run<T extends InstallationPose>(studioCtx: StudioContext, boxes: T[], seed: T, blocked = new Set<number | string>()) {
  const { u, v } = unitAxes(seed.angle), members = new Set<T>([seed]);
  for (let n = 0; n < boxes.length; n++) {
    const before = members.size;
    for (const b of boxes) {
      if (blocked.has(b.id) || isFixture(b.state) || members.has(b) || ((seed.y ?? 0) >= .5 && (b.y ?? 0) < .5)) continue;
      if (b.state.product !== seed.state.product || !sameDirection(b, seed)
        || Math.abs(at(b, v) - b.state.d / 2 - at(seed, v) + seed.state.d / 2) > RUN_TOLERANCE) continue;
      if ([...members].some(a => Math.abs(at(a, u) - at(b, u)) - (a.state.w + b.state.w) / 2
        <= sidePanelThickness(studioCtx, a.state, at(b, u) >= at(a, u) ? 1 : -1)
        + sidePanelThickness(studioCtx, b.state, at(a, u) >= at(b, u) ? 1 : -1) + EPS)) members.add(b);
    }
    if (members.size === before) break;
  }
  for (const f of boxes.filter(p => isWorktopFixture(p.state))) {
    if ([...members].some(p => Math.abs((f.y ?? 0) - (p.y ?? 0) - p.state.h - worktopThickness(studioCtx, p.state)) < .01
      && Math.abs(at(f, u) - at(p, u)) <= p.state.w / 2 + EPS && Math.abs(at(f, v) - at(p, v)) <= p.state.d / 2 + EPS)) members.add(f);
  }
  return members;
}
export function shift<T extends InstallationPose>(members: Set<T>, dir: { x: number; z: number }, distance: number) {
  for (const p of members) { p.x += dir.x * distance; p.z += dir.z * distance; }
}
/** Exact positive translation needed to leave an intersecting OBB, from its separating axes. */
export function exitDistance(a: PanelPose, b: PanelPose, dir: { x: number; z: number }) {
  if (!geometry.cabinetOverlaps(a, b)) return 0;
  let distance = Infinity;
  for (const axis of [...geometry.cabinetAxes(a), ...geometry.cabinetAxes(b)]) {
    const velocity = dir.x * axis.x + dir.z * axis.z;
    if (Math.abs(velocity) < EPS) continue;
    const offset = at(a, axis) - at(b, axis), radius = geometry.cabinetRadius(a, axis) + geometry.cabinetRadius(b, axis);
    distance = Math.min(distance, (Math.sign(velocity) * radius - offset) / velocity);
  }
  return distance;
}
export const fronts = (studioCtx: StudioContext, p: InstallationPose, boxes: InstallationPose[]) => normal(p)
  ? cabinetBoards(studioCtx, p.state, cornerCabinetWidths(studioCtx, p, boxes)).filter(b => b.z0 >= p.state.d - EPS).map(b => localSolid(p, b)) : [];
