import type { PlacedPiece } from '../../../furniture/domain/placed-piece';
import { unitAxes } from '../../../basics/domain/geometry/turned';
import { group, inTheWay, type Obstacle } from '../../../layout/domain/drawings/obstacles';
import { overlapDepth } from '../../../basics/domain/drawings/overlap';
import { footprint, local } from '../../../basics/domain/drawings/plan-point';
import { common } from '../../../basics/domain/geometry/outline-overlap';
import { heightOver } from '../../../basics/domain/geometry/height-over';
import { sameKey } from '../../../layout/domain/pieces/piece-model';
import { mm } from '../../../basics/domain/drawings/drawing';
import { type Clearance, clearance, floorNeeded, narrowWays, pieceAcross, turnBetween, walkedPast, workedBetween } from '../drawings/walking-space';
import { standsInRuns, takesSlidingDoors } from '../../../design/domain/furniture/furniture-traits';
import { kitchenRuns } from '../../../furniture/domain/kitchen/kitchen-runs';
import { studioPlacementObstacles } from '../../../layout/domain/pieces/room-things';
import { boxSolid, type Solid } from '../../../room/domain/collidable';
import { wallAgainst } from '../../../room/domain/scene-gaps';
import type { BuildModel } from '../../../build/domain/build-model';
import { type EngineFinding, type Fix, showPiece } from './engine-rules';

import type { StudioContext } from '../../../catalogue/domain/studio-context';
/**
 * The way between two runs: whether a person can walk past in front of a piece, or work between two kitchen fronts
 * (walking-space.ts has the measure and the figures, the plan drawing's too). Said once for each pair of facing runs, at
 * its tightest place, as advice: the furniture is right, the floor between is narrow. Where one of the two stands free
 * with room behind it, moving it back is offered; between two walls only shallower or sliding furniture helps.
 */

/** A front that opens over the floor, and how far out of the piece it comes, centimetres. */
export interface Opening { readonly what: 'door' | 'drawer' | 'shelves'; readonly out: number }

/** A measured length as a person reads it on a tape, and a figure in whole centimetres. */
const cm = (millimetres: number) => String(Math.round(millimetres) / 10), whole = (millimetres: number) => String(Math.round(millimetres / 10));
const pairOf = (gap: Clearance) => [group(gap.piece), gap.target.group].sort().join('|');
/** A furnishing or a fixture: neither a piece nor part of the room itself. */
const isThing = (target: Obstacle) => target.of.family === 'furnishing' || target.of.family === 'fixture';
/** What a person calls it: a piece by its mark, anything else by its name ("the bed"). */
export const called = (model: BuildModel, target: Obstacle, from: PlacedPiece): string => pieceAcross(model.placed, { target, to: local(from, 0, 0) })?.mark ?? 'the ' + target.name;

/** The pieces that move as one with `piece`: a kitchen run's units with their panels and what stands on the worktop. */
function movesWith(studioCtx: StudioContext, model: BuildModel, piece: PlacedPiece): PlacedPiece[] {
  const floor = model.placed.filter(p => !p.raised && !p.fixture).map(p => ({ ...p, state: p.design }));
  const run = standsInRuns(piece.design) ? kitchenRuns(studioCtx, floor).find(r => r.some(u => u.id === piece.id)) : undefined;
  const ids = new Set(run?.map(u => Number(u.id)) ?? [piece.id]), members = model.placed.filter(p => ids.has(p.id) || p.attachedTo !== undefined && ids.has(p.attachedTo));
  const over = (p: PlacedPiece) => p.y > .5 && members.some(m => overlapDepth(footprint(p, p.design.w, p.design.d), footprint(m, m.design.w, m.design.d)) > 1);
  return [...members, ...model.placed.filter(p => !members.includes(p) && over(p))];
}

/** Moving `piece` (with its run) `by` cm straight back, where it stands free and has that much room behind it: clear of
 * walls, pieces and doorways, and leaving nobody else's way narrower than a person needs. Else null. */
function moveBack(studioCtx: StudioContext, model: BuildModel, solids: readonly Obstacle[], piece: PlacedPiece, by: number): Fix | null {
  const { studio } = model.input, members = movesWith(studioCtx, model, piece), ids = new Set(members.map(p => p.id)), { v } = unitAxes(piece.angle);
  if (members.some(p => p.wall !== null)) return null;
  // Whatever is hard at all there, and the room kept free in front of a door.
  const inTheRoom: Solid[] = [...inTheWay(studioCtx, 'front', studio, model.placed).filter(s => !s.owners.some(id => ids.has(id))), ...studioPlacementObstacles(studioCtx, studio).map(o => boxSolid(o))];
  const free = members.every(p => {
    const { w, d, h } = p.design, behind = [local(p, -w / 2, -d / 2 - by), local(p, w / 2, -d / 2 - by), local(p, w / 2, -d / 2), local(p, -w / 2, -d / 2)];
    return !inTheRoom.some(s => s.bottom < p.y + h && s.top > p.y && overlapDepth(behind, s.points) > 1
      && common(behind, s.points).some(q => heightOver(s.points, s.bottoms, s.bottom)(q) < p.y + h));
  });
  if (!free) return null;
  const shift = { x: -v.x * by, z: -v.z * by }, moved = model.placed.map(p => !ids.has(p.id) ? p
    : { ...p, x: p.x + shift.x, z: p.z + shift.z, wall: wallAgainst({ x: p.x + shift.x, z: p.z + shift.z, angle: p.angle, d: p.design.d }, studio)?.id ?? null });
  const after = solids.map(s => s.owners.some(id => ids.has(id)) ? { ...s, group: moved.find(p => p.id === s.owners[0])!.wall ?? s.group,
    points: s.points.map(q => ({ x: q.x + mm(shift.x), y: q.y - mm(shift.z) })) } : s);
  const before = narrowWays(model.placed, solids);
  if (narrowWays(moved, after).some(g => !before.some(b => b.piece.id === g.piece.id && sameKey(b.target.of, g.target.of) && b.distance <= g.distance))) return null;
  const tenth = (n: number) => Math.round(n * 10) / 10;
  return { label: `Move ${members.length > 1 ? 'the island' : piece.mark} back ${by} cm`, action: { kind: 'move-pieces', piece: piece.id,
    to: moved.filter(p => ids.has(p.id) && p.id > 0).map(p => ({ piece: p.id, x: tenth(p.x), z: tenth(p.z), angle: p.angle })) } };
}

/** The move that opens a way that is too narrow, of the piece in front of it or of the one that faces it across it. */
function widened(studioCtx: StudioContext, model: BuildModel, solids: readonly Obstacle[], gap: Clearance, other: PlacedPiece | undefined, need: number) {
  const by = Math.ceil((need - gap.distance) / 10), faces = other && turnBetween(unitAxes(gap.piece.angle).v, unitAxes(other.angle).v) <= -.5;
  for (const piece of [gap.piece, ...(faces ? [other] : [])]) {
    const fix = moveBack(studioCtx, model, solids, piece, by);
    if (fix) return { piece, fix };
  }
  return null;
}

/** For a front that cannot open: how far off what stands in its way is, and the move that frees it, if one of the two stands free. */
export function inFront(studioCtx: StudioContext, model: BuildModel, solids: readonly Obstacle[], piece: PlacedPiece, target: Obstacle) {
  const gap = clearance(piece, solids.filter(s => s.group === target.group), walkedPast);
  if (!gap) return { away: '', fixes: [] };
  const other = pieceAcross(model.placed, gap), move = widened(studioCtx, model, solids, gap, other, floorNeeded(piece, other).width);
  return { away: ` There is ${cm(gap.distance)} cm between them.`, fixes: move ? [move.fix] : [] };
}

/** The move that clears the floor before `piece` of what faces it there: a piece by its scene id, or a wall. */
export function moveClear(studioCtx: StudioContext, model: BuildModel, solids: readonly Obstacle[], piece: PlacedPiece, by: number | 'wall'): Fix | undefined {
  const facing = solids.filter(s => by === 'wall' ? s.of.family === 'wall' : s.owners.includes(by)), gap = clearance(piece, facing, walkedPast);
  const other = gap && pieceAcross(model.placed, gap);
  return gap && widened(studioCtx, model, solids, gap, other, floorNeeded(piece, other).width)?.fix;
}

/** Every way between two runs under its figure, but not between the pairs `said` already (a front there cannot open). */
export function tightWays(studioCtx: StudioContext, model: BuildModel, solids: readonly Obstacle[], openings: ReadonlyMap<number, readonly Opening[]>, said: ReadonlySet<string>): EngineFinding[] {
  return narrowWays(model.placed, solids).filter(gap => !said.has(pairOf(gap))).map(gap => {
    const { piece, target, distance } = gap, other = pieceAcross(model.placed, gap), need = floorNeeded(piece, other);
    const move = widened(studioCtx, model, solids, gap, other, need.width), about = move?.piece ?? piece;
    const both = other ? [piece, other].sort((a, b) => a.id - b.id) : [piece];
    // The front that comes out furthest over the floor between them, what it leaves, and whether both sides' fronts meet.
    const [mine, theirs] = [piece, other].map(p => (p && openings.get(p.id) || []).reduce((far, o) => o.out > (far?.out ?? 0) ? o : far, null as Opening | null));
    const furthest = theirs && theirs.out > (mine?.out ?? 0) ? theirs : mine, left = furthest ? distance - mm(furthest.out) : 0;
    const meet = !!mine && !!theirs && mm(mine.out + theirs.out) > distance;
    const opened = !furthest ? '' : left > 0 ? ` With a ${furthest.what} open, ${whole(left)} cm is left` + (meet ? ', and opened together their fronts meet.' : '.')
      : ` With a ${furthest.what} open nobody passes.`;
    const sliding = furthest?.what === 'door' && both.some(p => takesSlidingDoors(p.design)) ? ' or sliding doors' : '';
    const help = move ? '' : isThing(target) ? ` Move the ${target.name} if there is room, or choose shallower furniture${sliding}.`
      : ` Shallower ${standsInRuns(piece.design) ? 'cabinets' : 'furniture'}${sliding} would leave more of it free.`;
    return {
      id: 'walking:' + pairOf(gap), pack: 'clearance' as const, severity: 'advice' as const,
      title: `${cm(distance)} cm between ${both[0]!.mark} and ${other ? both[1]!.mark : 'the ' + target.name}: `
        + `${whole(need.width)} cm lets a person ${workedBetween(piece, other) ? 'work there' : 'pass'}`,
      why: (need.two ? `Someone who works between two rows of kitchen cabinets needs about ${whole(need.width)} cm to bend and open them, two cooks about ${whole(need.two)} cm.`
        : `A person needs about ${whole(need.width)} cm of free floor to walk past.`) + opened + help,
      piece: about.id, mark: about.mark, measured: { value: distance, unit: 'mm' as const }, limit: { value: need.width, unit: 'mm' as const },
      fixes: [...(move ? [move.fix] : []), showPiece(about.id)],
    };
  });
}
