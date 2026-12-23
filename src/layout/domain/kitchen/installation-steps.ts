/**
 * The steps of an installation plan: which pieces stand in one run and move together, and how far a run moves for its
 * boards, corner strips and walls. The plan itself, with the order of the steps, is installation-layout.ts.
 */
import { unitAxes } from '../../../basics/domain/geometry/turned';
import type { InstallationPose, PanelPose } from './end-panels';
import { automaticInstallationParts } from './automatic-installation';
import { resolvePanelJoints } from './panel-joints';
import { sidePanelThickness } from '../../../furniture/domain/kitchen/panel-values';
import { matchingPanelLine, samePanelBack, flatPanel } from './shared-panels';
import { installationSolid, localSolid } from '../../../furniture/domain/kitchen/installation-parts';
import { RUN_TOLERANCE } from '../../../furniture/domain/kitchen/kitchen-runs';
import { installationKind, isFixture, isWorktopFixture } from '../../../design/domain/kitchen/kitchen-units';
import { cabinetBoards } from '../../../furniture/domain/boards/cabinet-boards';
import { cornerCabinetWidths } from '../../../furniture/domain/kitchen/corner-widths';
import { boxAxes, boxesOverlap, boxRadius } from '../../../basics/domain/geometry/box-collision';
import { worktopThickness } from '../../../catalogue/domain/materials/configured-materials';
import type { StudioContext } from '../../../catalogue/domain/studio-context';

const EPS = 1e-7;
const geometry = { cabinetOverlaps: boxesOverlap, cabinetAxes: boxAxes, cabinetRadius: boxRadius };
const sameDirection = (a: PanelPose, b: PanelPose) => Math.abs(Math.sin((a.angle - b.angle) * Math.PI / 180)) < EPS
  && Math.cos((a.angle - b.angle) * Math.PI / 180) > 0;
const normal = (p: InstallationPose) => p.state.product === 'kitchen' && !installationKind(p.state) && !isFixture(p.state);
const at = (p: PanelPose, axis: { x: number; z: number }) => p.x * axis.x + p.z * axis.z;
const vertical = (a: PanelPose, b: PanelPose) => (a.y ?? 0) < (b.y ?? 0) + b.state.h - EPS && (b.y ?? 0) < (a.y ?? 0) + a.state.h - EPS;

/** A floor run carries its aligned upper row with it, preserving appliance/upper alignment.
 * Include explicit separators and supported fixtures. Editing an upper row never shifts the floor row. */
function run<T extends InstallationPose>(studioCtx: StudioContext, boxes: T[], seed: T, blocked = new Set<number | string>()) {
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
function shift<T extends InstallationPose>(members: Set<T>, dir: { x: number; z: number }, distance: number) {
  for (const p of members) { p.x += dir.x * distance; p.z += dir.z * distance; }
}
/** Exact positive translation needed to leave an intersecting OBB, from its separating axes. */
function exitDistance(a: PanelPose, b: PanelPose, dir: { x: number; z: number }) {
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
const fronts = (studioCtx: StudioContext, p: InstallationPose, boxes: InstallationPose[]) => normal(p)
  ? cabinetBoards(studioCtx, p.state, cornerCabinetWidths(studioCtx, p, boxes)).filter(b => b.z0 >= p.state.d - EPS).map(b => localSolid(p, b)) : [];

/** Whether two separators can be one board: as thick, and on one side profile or one standing flat on the other. */
function mayShareBoard(a: InstallationPose, b: InstallationPose) {
  if (installationKind(a.state) !== 'end-panel' || installationKind(b.state) !== 'end-panel' || Math.abs(a.state.w - b.state.w) > EPS) return false;
  return matchingPanelLine(a, b) || samePanelBack(a, b) && flatPanel(a) && flatPanel(b)
    && Math.max(a.y ?? 0, b.y ?? 0) <= Math.min((a.y ?? 0) + a.state.h, (b.y ?? 0) + b.state.h) + EPS;
}
/** Board `a` made as large as `a` and `b` together, of the stock of the larger. */
function takeBoard(a: InstallationPose, b: InstallationPose) {
  const bottom = Math.min(a.y ?? 0, b.y ?? 0), height = Math.max((a.y ?? 0) + a.state.h, (b.y ?? 0) + b.state.h) - bottom;
  const depth = Math.max(a.state.d, b.state.d), across = (depth - a.state.d) / 2, { v: normal } = unitAxes(a.angle);
  const stock = a.state.h * a.state.d >= b.state.h * b.state.d ? a : b, shape = flatPanel(a) && flatPanel(b) ? undefined : a.state.shape;
  a.state = { ...structuredClone(stock.state), w: a.state.w, h: height, d: depth, shape };
  a.y = bottom; a.x += normal.x * across; a.z += normal.z * across;
}
/** The run that stood against board `b` moved up to board `a`, which took its place `distance` cm before it. */
function closeDoubledJoint<T extends InstallationPose>(studioCtx: StudioContext, boxes: T[], a: T, b: T, distance: number) {
  const { u, v } = unitAxes(a.angle);
  const after = boxes.filter(p => at(p, u) > at(b, u) + EPS && vertical(p, a) && sameDirection(p, a)
    && Math.abs(at(p, v) - p.state.d / 2 - at(a, v) + a.state.d / 2) < EPS);
  const next = after.filter(p => !isFixture(p.state)).sort((p, q) => at(p, u) - at(q, u))[0];
  if (next && at(next, u) - next.state.w / 2 - at(b, u) - b.state.w / 2 <= RUN_TOLERANCE) shift(run(studioCtx, boxes, next, new Set(boxes.filter(p => at(p, u) <= at(a, u) + EPS).map(p => p.id))), u, -distance);
}
/** Coincident duplicates share one board: the others are taken out of `boxes`, and which board each became is given back.
 * Closing a doubled joint requires explicit repositioning. */
export function mergeSharedBoards<T extends InstallationPose>(studioCtx: StudioContext, boxes: T[], repositionCabinets: boolean) {
  const removed = new Map<number | string, number | string>();
  for (const a of [...boxes]) for (const b of [...boxes]) {
    if (a === b || !boxes.includes(a) || !boxes.includes(b) || !mayShareBoard(a, b)) continue;
    const { u } = unitAxes(a.angle), distance = at(b, u) - at(a, u);
    if (distance < -EPS || distance > a.state.w + EPS || !repositionCabinets && distance > EPS) continue;
    takeBoard(a, b);
    const index = boxes.indexOf(b); boxes.splice(index, 1); removed.set(b.id, a.id);
    for (const [id, target] of removed) if (target === b.id) removed.set(id, a.id);
    if (repositionCabinets) closeDoubledJoint(studioCtx, boxes, a, b, distance);
  }
  return removed;
}

/** How far `b` moves along the run of `a` for the panels they face each other with to be one board; undefined where they
 * are not two halves of one joint, or stand clear of each other on purpose. */
function facingShift(studioCtx: StudioContext, a: InstallationPose, b: InstallationPose): number | undefined {
  const { u, v } = unitAxes(a.angle), gap = at(b, u) - at(a, u) - (a.state.w + b.state.w) / 2;
  const wA = sidePanelThickness(studioCtx, a.state, 1), wB = sidePanelThickness(studioCtx, b.state, -1);
  if (wA <= 0 || gap <= RUN_TOLERANCE + EPS || gap > wA + wB + EPS
    || Math.abs(wA - wB) > EPS
    || Math.abs(at(a, v) - at(b, v)) > EPS || !matchingPanelLine(a, b)
    || a.state.fin !== b.state.fin || JSON.stringify(a.state.materials) !== JSON.stringify(b.state.materials)) return undefined;
  const width = wA;
  return gap >= width - EPS && Math.abs(gap - 2 * width) > EPS ? undefined : width - gap;
}
/** Facing automatic end panes share one stock thickness. Preserve deliberate clearance beyond it. */
export function closeFacingPanels<T extends InstallationPose>(studioCtx: StudioContext, boxes: T[]) {
  for (const a of boxes.filter(normal)) for (const b of boxes.filter(normal)) {
    const distance = facingShift(studioCtx, a, b);
    if (distance === undefined) continue;
    const { u } = unitAxes(a.angle), blocked = new Set(boxes.filter(p => at(p, u) <= at(a, u) + EPS).map(p => p.id));
    shift(run(studioCtx, boxes, b, blocked), u, distance);
  }
}

/** What going over the plan once did: a run was moved, everything stands, or a part has no way out of what it runs into. */
type Pass = 'moved' | 'still' | 'stuck';
/** From a unit's side towards its middle: the way its run moves to make room at that side. */
const inward = (owner: PanelPose, side: number) => { const { u } = unitAxes(owner.angle); return { x: -side * u.x, z: -side * u.z }; };

/** The runs moved to the boards between them, one joint at a time: whether one was. A floor run takes the row over it along; an
 * upper run moves with what hangs mostly beside it. */
export function settlePanelJoints<T extends InstallationPose>(studioCtx: StudioContext, boxes: T[]): boolean {
  return resolvePanelJoints(studioCtx, boxes, (owner, delta, blocked) => {
    const row = (owner.y ?? 0) < .5 ? boxes : boxes.filter(p => p.id === owner.id
      || Math.min((p.y ?? 0) + p.state.h, (owner.y ?? 0) + owner.state.h) - Math.max(p.y ?? 0, owner.y ?? 0) > Math.min(p.state.h, owner.state.h) / 2);
    shift(run(studioCtx, row, owner, blocked), unitAxes(owner.angle).u, delta);
  });
}
/** Room made for each corner strip beside its owner. A strip is additional to its owner's nominal width. Reserve its envelope
 * AND its actual front stock, checking the neighbouring finished fronts as well as carcasses. No millimetre stepping or rounding. */
export function clearCornerStrips<T extends InstallationPose>(studioCtx: StudioContext, boxes: T[]): Pass {
  let pass: Pass = 'still';
  for (const strip of automaticInstallationParts(studioCtx, boxes).filter(p => p.state.unit === 'filler')) {
    const owner = boxes.find(p => p.id === strip.ownerId)!, members = run(studioCtx, boxes, owner), dir = inward(owner, strip.side);
    let distance = 0;
    for (const other of boxes.filter(p => !members.has(p) && !isFixture(p.state))) {
      for (const solid of [installationSolid(studioCtx, other), ...fronts(studioCtx, other, boxes)]) {
        distance = Math.max(distance, exitDistance(installationSolid(studioCtx, strip), solid, dir));
        distance = Math.max(distance, exitDistance(strip, solid, dir));
      }
    }
    if (!Number.isFinite(distance)) return 'stuck';
    if (distance > EPS) { shift(members, dir, distance); pass = 'moved'; }
  }
  return pass;
}
/** Every board and strip beside a unit moved out of the walls with its run: never further than it is wide. */
export function clearWalls<T extends InstallationPose>(studioCtx: StudioContext, boxes: T[], obstacles: readonly PanelPose[]): Pass {
  let pass: Pass = 'still';
  for (const panel of automaticInstallationParts(studioCtx, boxes)) {
    const owner = boxes.find(p => p.id === panel.ownerId)!, dir = inward(owner, panel.side);
    const distance = Math.max(0, ...obstacles.flatMap(wall => [exitDistance(panel, wall, dir), exitDistance(installationSolid(studioCtx, panel), wall, dir)]));
    if (!Number.isFinite(distance) || distance > panel.state.w + EPS) return 'stuck';
    if (distance > EPS) { shift(run(studioCtx, boxes, owner), dir, distance); pass = 'moved'; }
  }
  return pass;
}
