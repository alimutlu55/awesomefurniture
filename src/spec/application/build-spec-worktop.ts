import { unitAxes } from '../../basics/domain/geometry/turned';
import type { EditorCabinet } from '../../editing/application/projects/editor-scene';
import type { SpecPlace } from '../domain/design-spec';
import type { StudioContext } from '../../catalogue/domain/studio-context';
import { requireStudioCtx } from '../../catalogue/domain/studio-context';
import { type KitchenSpan, type Pose } from '../../furniture/domain/kitchen/kitchen-runs';
import { kitchenUnit } from '../../design/domain/kitchen/kitchen-units';
import { nearestPlace, turnOn, worktopStand, worktopsOf } from '../../layout/domain/kitchen/on-worktop';
import { newPlaces } from '../../layout/domain/kitchen/worktop-places';
import { flushAgainst } from '../../room/domain/studio/studio-placement';
import type { RoomBuild } from './build-spec-room';

/**
 * Where a spec puts a sink or hob, held to the rule of a worktop (layout/domain/kitchen/on-worktop.ts). One it gives no place is
 * put on a worktop as Add puts one (commands/worktop-commands.ts). One it gives a place stands at that place along the
 * worktop, in the middle of its depth; where it would not be on a worktop there, it is refused with the nearest place that
 * works. Asked once every cabinet of the kitchen stands, never while units are being added.
 */
export interface WorktopAsk {
  readonly wall?: { readonly id: string; readonly number: number; readonly from?: number | undefined; readonly side?: 'front' | 'back' | undefined };
  readonly place?: SpecPlace | undefined;
  /** A set's own layout: its pieces share out the wall's length, so it stands at the nearest place that holds it. */
  readonly set?: boolean;
}
export interface WorktopRefusal { readonly field: 'against' | 'from' | 'place'; readonly message: string }

/** A place given to the nearest half centimetre is the place asked for. */
const AS_ASKED = .5;
const r1 = (n: number) => Math.round(n * 10) / 10;

export function createSpecWorktop({ studioCtx }: { readonly studioCtx: StudioContext }) {
  requireStudioCtx(studioCtx, 'createSpecWorktop');

  /** The worktops that stand against a wall's face: turned as it faces, their back on it. */
  function againstWall({ scene }: RoomBuild, tops: readonly KitchenSpan[], { id, side }: NonNullable<WorktopAsk['wall']>) {
    return tops.filter(top => {
      const flush = flushAgainst(scene.studio!, id, 0, { w: 1, d: top.depth }, side);
      if (!flush || Math.abs(((top.angle - flush.angle) % 360 + 540) % 360 - 180) > .5) return false;
      const { v } = unitAxes(flush.angle);
      return Math.abs((top.x - flush.x) * v.x + (top.z - flush.z) * v.z) < 2;
    });
  }

  /** Stands a sink or hob where it is asked to; null when it does, else why not. */
  function standOnWorktop(build: RoomBuild, cabinet: EditorCabinet, { wall, place, set }: WorktopAsk): WorktopRefusal | null {
    const { scene } = build, others = scene.wardrobes.filter(one => one !== cabinet), noun = kitchenUnit(cabinet.state.unit).name.toLowerCase();
    const all = worktopsOf(studioCtx, others), tops = wall ? againstWall(build, all, wall) : all;
    const at = ({ x, y, z, angle }: Pose) => { Object.assign(cabinet, { x, y, z, angle }); return null; };
    if (wall && wall.from === undefined) {
      const best = newPlaces(studioCtx, tops, cabinet, others)[0];
      return best ? at(best) : { field: 'against', message: `No worktop on wall ${wall.number} has room for the ${noun}: stand a base cabinet there first.` };
    }
    const asked: Pose | null = wall ? flushAgainst(scene.studio!, wall.id, wall.from!, { w: cabinet.state.w, d: cabinet.state.d }, wall.side) as Pose
      : { x: place!.x, y: cabinet.y ?? 0, z: place!.z, angle: place!.turn ?? 0 };
    const aimed = { ...cabinet, ...asked }, exact = !!place && !set;
    const best = nearestPlace(tops, aimed, others, { turn: turnOn(tops, aimed), middle: !exact });
    if (best && (set || (exact ? best.off : Math.abs(best.shift)) <= AS_ASKED)) return at(best);
    // A design given before opens as it was given, and Design check names what is wrong with it.
    if (build.opening) { const { top } = worktopStand(tops, aimed); return at({ ...aimed, y: top ? top.y + top.height : cabinet.y ?? 0 }); }
    const field = wall ? 'from' : 'place';
    if (!best) return { field, message: `There is no worktop${wall ? ` on wall ${wall.number}` : ''} with room for the ${noun}: stand a base cabinet under it first, or give it no place and one comes with it.` };
    const works = wall ? `the nearest "from" on wall ${wall.number} is ${r1(wall.from! + best.shift)}` : `the nearest place is {"x": ${r1(best.x)}, "z": ${r1(best.z)}, "turn": ${r1(best.angle)}}`;
    return { field, message: `The ${noun} would not be on a worktop there, with worktop all round it: ${works}.` };
  }
  return { standOnWorktop };
}
