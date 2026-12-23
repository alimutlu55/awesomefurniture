import { plinthOf, type PanelStockDesign } from '../wardrobe/carcass';
import { plinthSetbackOf, sharesRunPlinth } from '../wardrobe/plinth-setback';
import { worktopThickness, type ConfiguredMaterialsState } from '../../../catalogue/domain/materials/configured-materials';
import { getDecor } from '../../../catalogue/domain/materials/decor-catalog';
import { kitchenUnit, installationKind, isWorktopFixture } from '../../../design/domain/kitchen/kitchen-units';
import { worktopOverhangOf } from './worktop-values';
import { panelAtSide } from './panel-values';
import type { KitchenUnitKey } from '../../../design/domain/kitchen/kitchen-units';

import type { StudioContext } from '../../../catalogue/domain/studio-context';
/**
 * Kitchen runs: units standing side by side along the same back line form a run, and share one worktop
 * and one plinth across it. Runs are not stored: they follow from where the units stand, so moving a unit
 * away leaves the run and pushing it back joins it again. Centimetres, scene coordinates.
 */
export interface UnitPose {
  readonly id: number | string;
  readonly x: number;
  readonly y?: number | undefined;
  readonly z: number;
  readonly angle: number;
  readonly state: { readonly plinthHeight?: number | undefined; readonly plinthSetback?: number | undefined; readonly worktopThickness?: number | undefined;
    readonly leftPanelThickness?: number | undefined; readonly rightPanelThickness?: number | undefined;
    readonly endPanelThickness?: number | undefined; readonly endPanelSides?: readonly (-1 | 1)[] | undefined;
    readonly materials?: ConfiguredMaterialsState | undefined;
    readonly construction?: PanelStockDesign['construction'];
    readonly w: number; readonly h: number; readonly d: number;
    readonly product?: 'kitchen' | undefined; readonly unit?: KitchenUnitKey | undefined };
}
export interface Pose { x: number; y: number; z: number; angle: number }
/** A slab along a run: `length` along the units' width, `depth` from `back` towards the front. */
export interface KitchenSpan {
  readonly kind: 'worktop' | 'plinth' | 'backsplash';
  /** Centre of the slab's footprint, its underside height, and the run's direction. */
  readonly x: number; readonly z: number; readonly y: number; readonly angle: number;
  readonly length: number; readonly depth: number; readonly height: number;
  readonly units: readonly (number | string)[];
}

/** Units this close (or overlapping this little) count as touching. */
export const RUN_TOLERANCE = 1;

const rad = (angle: number) => angle * Math.PI / 180;
/** Width direction (to the unit's right) and front direction of a unit at `angle`. */
export function unitAxes(angle: number) {
  const a = rad(angle);
  return { u: { x: Math.cos(a), z: -Math.sin(a) }, v: { x: Math.sin(a), z: Math.cos(a) } };
}
const along = (p: { x: number; z: number }, angle: number) => { const { u } = unitAxes(angle); return p.x * u.x + p.z * u.z; };
const across = (p: { x: number; z: number }, angle: number) => { const { v } = unitAxes(angle); return p.x * v.x + p.z * v.z; };
const toScene = (s: number, t: number, angle: number) => { const { u, v } = unitAxes(angle); return { x: u.x * s + v.x * t, z: u.z * s + v.z * t }; };
export const sameAngle = (a: number, b: number) => Math.abs(((a - b) % 360 + 540) % 360 - 180) < .5;

export const isKitchenUnit = (c: UnitPose) => c.state.product === 'kitchen';
const onFloor = (c: UnitPose) => Math.abs(c.y || 0) < .5;
/** Where a unit's back is, measured towards the front of units at `angle`. */
const backLine = (c: UnitPose, angle: number) => across(c, angle) - c.state.d / 2;

function jointReserve(studioCtx: StudioContext, a: UnitPose, b: UnitPose, side: -1 | 1) {
  const pA = panelAtSide(studioCtx, a.state, side), pB = panelAtSide(studioCtx, b.state, side === 1 ? -1 : 1);
  return pA.configured !== pB.configured ? (pA.configured ? pA.width : pB.width) : Math.max(pA.width, pB.width);
}

/** Groups of units that stand side by side, each sorted from left to right. */
export function kitchenRuns(studioCtx: StudioContext, units: readonly UnitPose[], joins: (a: UnitPose, b: UnitPose) => boolean = () => true): UnitPose[][] {
  const runs: UnitPose[][] = [];
  const pending = units.filter(isKitchenUnit).slice();
  while (pending.length) {
    const seed = pending.shift()!, angle = seed.angle, back = backLine(seed, angle);
    const line = [seed, ...pending.filter(c => sameAngle(c.angle, angle) && Math.abs(backLine(c, angle) - back) < RUN_TOLERANCE)];
    line.sort((a, b) => along(a, angle) - along(b, angle));
    let run: UnitPose[] = [];
    for (const c of line) {
      const prev = run[run.length - 1];
      const reserve = prev && !installationKind(prev.state) && !installationKind(c.state) ? jointReserve(studioCtx, prev, c, 1) : 0;
      // Flush units touch too: a side panel then stands only where the neighbour leaves the side free (above a worktop).
      const gap = prev ? (along(c, angle) - c.state.w / 2) - (along(prev, angle) + prev.state.w / 2) : 0;
      const touching = prev && (Math.abs(gap - reserve) <= RUN_TOLERANCE || Math.abs(gap) <= RUN_TOLERANCE) && joins(prev, c);
      if (prev && !touching) { runs.push(run); run = []; }
      run.push(c);
    }
    runs.push(run);
    for (const c of line) { const at = pending.indexOf(c); if (at >= 0) pending.splice(at, 1); }
  }
  return runs.filter(r => r.length);
}

function span(kind: KitchenSpan['kind'], run: readonly UnitPose[], y: number, height: number, back: number, depth: number): KitchenSpan {
  const angle = run[0]!.angle, left = Math.min(...run.map(c => along(c, angle) - c.state.w / 2)), right = Math.max(...run.map(c => along(c, angle) + c.state.w / 2));
  const centre = toScene((left + right) / 2, back + depth / 2, angle);
  return { kind, ...centre, y, angle, length: right - left, depth, height, units: [...run.filter(c => !installationKind(c.state)), ...run.filter(c => installationKind(c.state))].map(c => c.id) };
}

/** One worktop over each row of base units that touch at the same height, and one plinth under each row of
 * floor units that touch, set back from the shallowest front. */
export function kitchenSpans(studioCtx: StudioContext, units: readonly UnitPose[]): KitchenSpan[] {
  const spans: KitchenSpan[] = [];
  const top = (c: UnitPose) => (c.y || 0) + c.state.h;
  const worktop = units.filter(c => isKitchenUnit(c) && kitchenUnit(c.state.unit).worktop && onFloor(c));
  // One worktop has one height, decor, thickness and front edge: units that differ in any of them split the run.
  for (const run of kitchenRuns(studioCtx, worktop, (a, b) => Math.abs(top(a) - top(b)) < .5 && a.state.materials?.worktopDecorId === b.state.materials?.worktopDecorId
    && worktopThickness(studioCtx, a.state) === worktopThickness(studioCtx, b.state) && worktopOverhangOf(a.state) === worktopOverhangOf(b.state))) {
    if (!run.some(c => !installationKind(c.state))) continue;
    const angle = run[0]!.angle, back = Math.min(...run.map(c => backLine(c, angle)));
    spans.push(span('worktop', run, top(run[0]!), worktopThickness(studioCtx, run[0]!.state), back, Math.max(...run.map(c => backLine(c, angle) - back + c.state.d)) + worktopOverhangOf(run[0]!.state)));
  }
  const splash = worktop.filter(c => c.state.materials?.backsplashDecorId);
  for (const run of kitchenRuns(studioCtx, splash, (a, b) => Math.abs(top(a) - top(b)) < .5
    && a.state.materials?.backsplashDecorId === b.state.materials?.backsplashDecorId
    && worktopThickness(studioCtx, a.state) === worktopThickness(studioCtx, b.state))) {
    const first = run[0]!, back = Math.min(...run.map(c => backLine(c, first.angle)));
    const thickness = getDecor(studioCtx, first.state.materials!.backsplashDecorId!).thicknessMm / 10;
    spans.push(span('backsplash', run, top(first) + worktopThickness(studioCtx, first.state), 60, back, thickness));
  }
  const floor = units.filter(c => isKitchenUnit(c) && sharesRunPlinth(c.state) && plinthOf(c.state) > 0 && onFloor(c));
  // One plinth joins units of the same carcass finish, plinth height and setback.
  const samePlinth = (a: UnitPose, b: UnitPose) => a.state.materials?.carcassDecorId === b.state.materials?.carcassDecorId
    && plinthOf(a.state) === plinthOf(b.state) && plinthSetbackOf(a.state) === plinthSetbackOf(b.state);
  for (const run of kitchenRuns(studioCtx, floor, samePlinth)) {
    const angle = run[0]!.angle, back = Math.min(...run.map(c => backLine(c, angle)));
    const depth = Math.min(...run.map(c => backLine(c, angle) - back + c.state.d)) - plinthSetbackOf(run[0]!.state);
    spans.push(span('plinth', run, 0, plinthOf(run[0]!.state), back, depth));
  }
  return spans;
}

/** Where a run's worktop steps: each base unit whose top stands at another height than the base unit it touches, with
 * that neighbour and how much higher it stands (cm; negative: lower). One worktop has one height (kitchenSpans splits it
 * there), so a unit raised or lowered alone leaves a step. */
export function worktopSteps(studioCtx: StudioContext, units: readonly UnitPose[]): { readonly unit: UnitPose['id']; readonly beside: UnitPose['id']; readonly by: number }[] {
  const base = units.filter(c => isKitchenUnit(c) && kitchenUnit(c.state.unit).worktop && onFloor(c) && !installationKind(c.state));
  const steps: { unit: UnitPose['id']; beside: UnitPose['id']; by: number }[] = [];
  for (const run of kitchenRuns(studioCtx, base)) {
    for (let k = 1; k < run.length; k++) {
      const a = run[k - 1]!, b = run[k]!, by = Math.round((b.state.h - a.state.h) * 10) / 10;
      if (Math.abs(by) >= .5) steps.push({ unit: b.id, beside: a.id, by }, { unit: a.id, beside: b.id, by: -by });
    }
  }
  return steps;
}

/** Where a unit `w` wide and `d` deep stands right beside `anchor` (side 1: on its right, -1: on its left),
 * backs in line, at `y`. */
export function besidePose(anchor: UnitPose, w: number, d: number, side: 1 | -1, y = anchor.y || 0): Pose {
  const angle = anchor.angle, s = along(anchor, angle) + side * (anchor.state.w / 2 + w / 2), back = backLine(anchor, angle);
  return { ...toScene(s, back + d / 2, angle), y, angle };
}

/** Where a unit `d` deep stands over or under `anchor`, centred on it, backs in line, at `y`. */
export function stackedPose(anchor: UnitPose, d: number, y: number): Pose {
  const angle = anchor.angle;
  return { ...toScene(along(anchor, angle), backLine(anchor, angle) + d / 2, angle), y, angle };
}

/** Poses for `count` copies of `unit` laid side by side towards `side`, nearest first, starting beside `from`
 * (the unit itself, or the end of the run it stands in). */
export function arrayPoses(studioCtx: StudioContext, unit: UnitPose, count: number, side: 1 | -1, from: UnitPose = unit): Pose[] {
  const poses: Pose[] = [], fresh: UnitPose = { ...unit, state: { ...unit.state, leftPanelThickness: undefined, rightPanelThickness: undefined, endPanelThickness: undefined, endPanelSides: undefined } };
  let last: UnitPose = from;
  for (let n = 0; n < count; n++) {
    const pose = besidePanel(studioCtx, last, fresh, side, unit.y || 0);
    poses.push(pose);
    last = { ...fresh, ...pose };
  }
  return poses;
}

const sameLevel = (a: UnitPose, b: UnitPose) => onFloor(a) ? onFloor(b)
  : !onFloor(b) && (a.y || 0) < (b.y || 0) + b.state.h - .5 && (b.y || 0) < (a.y || 0) + a.state.h - .5;

/** The run a unit stands in among the units at its height, left to right. */
export function runOf(studioCtx: StudioContext, units: readonly UnitPose[], unit: UnitPose): UnitPose[] {
  const level = units.filter(c => isKitchenUnit(c) && sameLevel(c, unit));
  return kitchenRuns(studioCtx, level).find(r => r.some(c => c.id === unit.id)) ?? [unit];
}

/** The cabinet whose line along the wall a piece stands in: its own, and for a sink or hob, which may stand anywhere in
 * its worktop's depth, that of the cabinet under its middle. */
const lineOf = (units: readonly UnitPose[], c: UnitPose) => !isWorktopFixture(c.state) ? c : units.find(under => isKitchenUnit(under) && !isWorktopFixture(under.state)
  && onFloor(under) && sameAngle(under.angle, c.angle) && Math.abs(along(under, c.angle) - along(c, c.angle)) <= under.state.w / 2 + RUN_TOLERANCE
  && Math.abs(across(under, c.angle) - across(c, c.angle)) < under.state.d / 2) ?? c;

/** Every kitchen unit along the same wall as `unit` (same direction, backs in line), at any height, with the sinks and hobs
 * on its worktop: the kitchen it belongs to, for framing it whole. */
export function kitchenAlong(units: readonly UnitPose[], unit: UnitPose): UnitPose[] {
  const back = backLine(lineOf(units, unit), unit.angle);
  return units.filter(c => isKitchenUnit(c) && sameAngle(c.angle, unit.angle) && Math.abs(backLine(lineOf(units, c), unit.angle) - back) < RUN_TOLERANCE);
}

/** How far the ends of a unit's run are from its centre, along its width: [left (negative), right]. */
export function runReach(studioCtx: StudioContext, units: readonly UnitPose[], unit: UnitPose): [number, number] {
  const run = runOf(studioCtx, units, unit), angle = unit.angle, at = along(unit, angle);
  return [Math.min(...run.map(c => along(c, angle) - c.state.w / 2)) - at, Math.max(...run.map(c => along(c, angle) + c.state.w / 2)) - at];
}

/** How many copies of a unit `width` wide a pull of `distance` centimetres from its side asks for. A copy
 * appears once the pull passes 40% of its width, so it follows the pointer without waiting a whole width. */
/** Most copies one pull lays down: twelve standard 60 cm units make a 7.2 m run. */
export const MAX_ARRAY_COPIES = 12;
export const arrayCount = (distance: number, width: number, max = MAX_ARRAY_COPIES) => Math.max(0, Math.min(max, Math.floor(distance / width + .6)));


/** Existing stock remains between bodies when another module is placed beside it. */
export function besidePanel(studioCtx: StudioContext, anchor: UnitPose, next: UnitPose, side: -1 | 1, y = anchor.y ?? 0): Pose {
  const pose = besidePose(anchor, next.state.w, next.state.d, side, y), { u } = unitAxes(anchor.angle);
  const reserve = jointReserve(studioCtx, anchor, next, side);
  return { ...pose, x: pose.x + u.x * side * reserve, z: pose.z + u.z * side * reserve };
}
