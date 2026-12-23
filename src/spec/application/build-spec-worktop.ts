import { unitAxes } from '../../basics/domain/geometry/turned';
import type { EditorCabinet } from '../../editing/application/projects/editor-scene';
import type { SpecPlace } from '../domain/design-spec';
import type { StudioContext } from '../../catalogue/domain/studio-context';
import { requireStudioCtx } from '../../catalogue/domain/studio-context';
import { type KitchenSpan, type Pose } from '../../furniture/domain/kitchen/kitchen-runs';
import { kitchenUnit } from '../../design/domain/kitchen/kitchen-units';
import { worktopSettled } from '../../layout/application/projects/worktop-settling';
import { nearestPlace, turnOn, worktopStand, worktopsOf } from '../../layout/domain/kitchen/on-worktop';
import { newPlaces, placedAt, placeFor, putAt, type SizedPose } from '../../layout/domain/kitchen/worktop-places';
import { flushAgainst } from '../../room/domain/studio/studio-placement';
import type { RoomBuild } from './build-spec-room';

/**
 * Where a spec puts a sink or hob, held to the rule of a worktop (layout/domain/kitchen/on-worktop.ts). One it gives no place is
 * put on a worktop as Add puts one (commands/worktop-commands.ts). One it gives a place stands at that place along the
 * worktop, in the middle of its depth; where it would not be on a worktop there, or the cabinet under it has no room for it,
 * it is refused with the nearest place that works. Asked once every cabinet of the kitchen stands, never while units are being added.
 */
export interface WorktopAsk {
  readonly wall?: { readonly id: string; readonly number: number; readonly from?: number | undefined; readonly side?: 'front' | 'back' | undefined };
  readonly place?: SpecPlace | undefined;
  /** A set's own layout: its pieces share out the wall's length, so it stands at the nearest place that holds it. */
  readonly set?: boolean;
  /** A new one the spec gives no width: it is as wide as the cabinet it goes over holds. */
  readonly anyWidth?: boolean;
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
  function standOnWorktop(build: RoomBuild, cabinet: EditorCabinet, { wall, place, set, anyWidth = false }: WorktopAsk): WorktopRefusal | null {
    const { scene, roomUnder } = build, others = scene.wardrobes.filter(one => one !== cabinet), noun = kitchenUnit(cabinet.state.unit).name.toLowerCase();
    const all = worktopsOf(studioCtx, others), tops = wall ? againstWall(build, all, wall) : all, room = roomUnder?.({ ...scene, wardrobes: others });
    const works = (at: SizedPose) => room?.(placedAt(cabinet, at)) ?? true;
    const stand = (at: SizedPose) => { putAt(cabinet, at); return null; };
    if (wall && wall.from === undefined) {
      const best = newPlaces(studioCtx, tops, cabinet, others, { anyWidth: anyWidth && !!room }).find(works);
      return best ? stand(best) : { field: 'against', message: `No worktop on wall ${wall.number} has room for the ${noun}: stand an empty base cabinet there first.` };
    }
    const { w, d } = cabinet.state, asked: Pose = wall ? flushAgainst(scene.studio!, wall.id, wall.from!, { w, d }, wall.side) as Pose
      : { x: place!.x, y: cabinet.y ?? 0, z: place!.z, angle: place!.turn ?? 0 };
    const aimed = { ...cabinet, ...asked }, exact = !!place && !set, facing = { turn: turnOn(tops, aimed), middle: !exact };
    const near = nearestPlace(tops, aimed, others, facing), there = near && (exact ? near.off : Math.abs(near.shift)) <= AS_ASKED ? { ...near, w } : null;
    if (there && works(there)) return stand(there);
    const best = placeFor(studioCtx, tops, aimed, others, facing, room);
    if (best && set) {
      stand(best);
      const said = worktopSettled({ piece: cabinet, how: 'carried', narrowed: best.w < w });
      if (said) build.notes.push({ piece: cabinet, said });
      return null;
    }
    // A design given before opens as it was given, and Design check names what is wrong with it.
    if (build.opening) { const { top } = worktopStand(tops, aimed); return stand({ ...aimed, w, y: top ? top.y + top.height : cabinet.y ?? 0 }); }
    const field = wall ? 'from' : 'place';
    if (!best) return { field, message: `There is no worktop${wall ? ` on wall ${wall.number}` : ''} with room for the ${noun}: stand an empty base cabinet under it first, or give it no place and one comes with it.` };
    const nearest = wall ? `the nearest "from" on wall ${wall.number} is ${r1(wall.from! + best.shift + (w - best.w) / 2)}` : `the nearest place is {"x": ${r1(best.x)}, "z": ${r1(best.z)}, "turn": ${r1(best.angle)}}`;
    return { field, message: `The ${noun} ${there ? 'has no room there in the cabinet under it' : 'would not be on a worktop there, with worktop all round it'}: ${nearest}${best.w < w ? `, ${best.w} cm wide` : ''}.` };
  }
  return { standOnWorktop };
}
