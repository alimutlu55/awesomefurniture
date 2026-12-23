import type { StudioContext } from '../../../catalogue/domain/studio-context';
import type { PlacedPiece } from '../../../layout/domain/room-pieces';
import { type HoodUnit, hobsOf } from '../../../layout/domain/kitchen/hood-over-hob';
import type { KitchenSpan, UnitPose } from '../../../furniture/domain/kitchen/kitchen-runs';
import { unitAxes } from '../../../furniture/domain/kitchen/kitchen-runs';
import { KITCHEN_UNITS, type KitchenUnitDef } from '../../../design/domain/kitchen/kitchen-units';
import { worktopsOf } from '../../../layout/domain/kitchen/on-worktop';
import { freeWorktop, type HobSide, type HobSides, worktopBeside, worktopInReach } from '../../../layout/domain/kitchen/worktop-room';
import { gapsAround, type PlacedBox } from '../../../room/domain/scene-gaps';
import type { Studio } from '../../../design/domain/studio/studio';
import { fitting, type FittingDef } from '../../../design/domain/wardrobe/fittings';
import { r1 } from '../../../room/domain/wall-place';

/**
 * The room to work in round what a kitchen cooks and washes with: worktop beside each hob and near each appliance hot
 * things come out of (kitchen/worktop-room.ts), and the floor beside an open dishwasher. Pieces by their numbers, cm.
 */
export interface WorkRoom {
  /** `piece`: the hob, or the cabinet it is built into. */
  readonly hobs: readonly { readonly piece: number; readonly left: WorkSide; readonly right: WorkSide }[];
  /** The longest worktop within reach of a piece something hot comes out of. */
  readonly hot: readonly { readonly piece: number; readonly what: string; readonly worktop: number }[];
  /** The floor beside a dishwasher's open door, on the side of its nearest sink, up to what stands or is there. */
  readonly washing: readonly { readonly piece: number; readonly sink: number; readonly has: number; readonly by: 'wall' | number }[];
}
export interface WorkSide { readonly has: number; readonly by?: number; readonly tall?: true }
type Numbered = PlacedPiece & { readonly n: number };

/** Where someone stands before a row: from past its fronts and worktop, this deep, up to over the worktop. */
const FROM = 8, STANDS = 45, UP = 95;

const poseOf = ({ id, x, y, z, angle, design }: PlacedPiece): HoodUnit => ({ id, x, y, z, angle, state: design });

/** The hobs built into a cabinet, each as a hob on the worktop over it. */
function builtInHobs(studioCtx: StudioContext, units: readonly HoodUnit[], tops: readonly KitchenSpan[]): { readonly owner: UnitPose['id']; readonly hob: UnitPose }[] {
  const own = (KITCHEN_UNITS as readonly KitchenUnitDef[]).find(unit => unit.fixture === 'hob');
  return !own ? [] : hobsOf(studioCtx, units, tops).filter(hob => hob.key !== String(hob.unit)).map(({ unit: owner, key, at, out, width }) => {
    const { v } = unitAxes(at.angle);
    return { owner, hob: { id: key, x: at.x + v.x * out, y: at.y, z: at.z + v.z * out, angle: at.angle, state: { product: 'kitchen', unit: own.key as never, w: width, h: own.h, d: own.d } } };
  });
}

/** The floor left and right of a dishwasher's open door, for the sink nearest to it on that side; none where the sink is
 * straight across, or there is none. */
function besideDoor(p: Numbered, sinks: readonly Numbered[], boxes: readonly PlacedBox[], studio: Studio | undefined): WorkRoom['washing'] {
  const { u, v } = unitAxes(p.angle), along = (q: PlacedPiece) => (q.x - p.x) * u.x + (q.z - p.z) * u.z;
  const sink = [...sinks].sort((a, b) => Math.hypot(a.x - p.x, a.z - p.z) - Math.hypot(b.x - p.x, b.z - p.z))[0];
  if (!sink || Math.abs(along(sink)) < p.design.w / 2) return [];
  const out = p.design.d / 2 + FROM + STANDS / 2, side = along(sink) < 0 ? 'left' as const : 'right' as const;
  const gap = gapsAround({ id: p.id, x: p.x + v.x * out, y: 0, z: p.z + v.z * out, angle: p.angle, w: p.design.w, d: STANDS, h: UP }, boxes, studio, [side])[0];
  return gap ? [{ piece: p.n, sink: sink.n, has: gap.distance, by: gap.other ?? 'wall' }] : [];
}

export function readWorkRoom(studioCtx: StudioContext, placed: readonly Numbered[], studio: Studio | undefined): WorkRoom {
  const own = placed.filter(p => p.attachedTo === undefined), number = new Map(placed.map(p => [p.id as UnitPose['id'], p.n]));
  const working = (p: Numbered, work: FittingDef['works']) => p.fixture ? undefined : p.design.secs.slice(0, p.design.n).flat().map(q => fitting(q.k)).find(def => def?.works === work);
  const hot = own.flatMap(p => { const kind = working(p, 'hot'); return kind ? [{ p, what: kind.zone.label!.toLowerCase() }] : []; });
  const washers = own.filter(p => working(p, 'dishes')), hobs = own.filter(p => p.fixture === 'hob');
  const all = placed.map(poseOf), tops = worktopsOf(studioCtx, all, true), built = builtInHobs(studioCtx, all, tops), units: UnitPose[] = [...own.map(poseOf), ...built.map(one => one.hob)];
  const side = ({ has, by, tall }: HobSide): WorkSide => {
    const n = by === undefined ? undefined : number.get(by) ?? number.get(built.find(one => one.hob.id === by)?.owner ?? '');
    return { has: r1(has), ...(n === undefined ? {} : { by: n }), ...(tall ? { tall } : {}) };
  };
  const told = (piece: number, sides: HobSides | null) => sides ? [{ piece, left: side(sides.left), right: side(sides.right) }] : [];
  const free = hot.length ? freeWorktop(tops, units) : [], sinks = own.filter(p => p.fixture === 'sink');
  const boxes = !washers.length || !sinks.length ? [] : [...own.filter(p => !p.fixture).map(p => ({ id: p.id, x: p.x, y: p.y, z: p.z, angle: p.angle, w: p.design.w, d: p.design.d, h: p.design.h })),
    ...tops.map(top => ({ id: Number(top.units[0]), x: top.x, y: top.y, z: top.z, angle: top.angle, w: top.length, d: top.depth, h: top.height }))];
  return {
    hobs: [...hobs.flatMap(p => told(p.n, worktopBeside(tops, units, poseOf(p)))), ...built.flatMap(({ owner, hob }) => told(number.get(owner)!, worktopBeside(tops, units, hob)))],
    hot: hot.map(({ p, what }) => ({ piece: p.n, what, worktop: r1(worktopInReach(free, poseOf(p))) })),
    washing: washers.flatMap(p => besideDoor(p, sinks, boxes, studio)).map(q => ({ ...q, has: r1(q.has), by: q.by === 'wall' ? q.by : number.get(q.by) ?? q.by })),
  };
}
