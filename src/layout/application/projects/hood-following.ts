import { requireStudioCtx, type StudioContext } from '../../../catalogue/domain/studio-context';
import { holdsHood } from '../../../design/domain/kitchen/hob-kinds';
import { type Hob, goneAlong, hobUnder, hobsOf, standing } from '../../domain/kitchen/hood-over-hob';
import { hasRoomAt } from '../../domain/kitchen/hood-places';
import type { Pose, UnitPose } from '../../../furniture/domain/kitchen/kitchen-runs';
import { worktopsOf } from '../../domain/kitchen/on-worktop';
import { wallAgainst } from '../../../room/domain/scene-gaps';
import type { EditorCabinet, EditorScene } from '../../../editing/application/projects/editor-scene';

/**
 * A cooker hood goes along with the hob it hangs over, as part of what an edit does to a worktop (worktop-settling.ts):
 * where the hob goes, the way it goes and as much higher or lower as its worktop. One with something in its way there, or
 * that would leave the wall it hangs on, stays, and Design check names it. One the edit moved itself, or that hung over no
 * hob, is left alone.
 */
const SAME = .01;
const poseOf = ({ x, y, z, angle }: UnitPose): Pose => ({ x, y: y ?? 0, z, angle });
export const samePlace = (a: UnitPose | Pose, b: UnitPose | Pose) => (['x', 'z', 'angle'] as const).every(key => Math.abs(a[key] - b[key]) <= SAME) && Math.abs((a.y ?? 0) - (b.y ?? 0)) <= SAME;

export function createHoodFollowing({ studioCtx }: { readonly studioCtx: StudioContext }) {
  requireStudioCtx(studioCtx, 'createHoodFollowing');
  const hobsIn = (units: readonly EditorCabinet[]) => hobsOf(studioCtx, units, worktopsOf(studioCtx, units));

  /** Whether a hood has its place at `to`: room for it, and still on a wall where it hung on one. */
  function hangsAt({ wardrobes, studio }: Pick<EditorScene, 'wardrobes' | 'studio'>, hood: EditorCabinet, to: Pose): boolean {
    const onWall = (at: Pose) => !!wallAgainst({ ...at, d: hood.state.d }, studio);
    return (!onWall(poseOf(hood)) || onWall(to)) && hasRoomAt(studioCtx, { units: wardrobes, studio }, { ...hood, ...to });
  }

  /** The hoods of `after` whose hob an edit took elsewhere, gone along with it. */
  function followHobs(before: EditorScene, after: EditorScene, except: readonly EditorCabinet[]): EditorCabinet[] {
    const hoods = after.wardrobes.filter(piece => holdsHood(piece.state) && !except.includes(piece));
    if (!hoods.length) return [];
    const old = new Map(before.wardrobes.map(piece => [piece.id, piece])), were = hobsIn(before.wardrobes), are = hobsIn(after.wardrobes);
    const going = hoods.flatMap(hood => {
      const was = old.get(hood.id), over = was && samePlace(was, hood) ? hobUnder(were, was) : null, now = over && are.find(hob => hob.key === over.hob.key);
      return over && now && !samePlace(over.hob.at, now.at) ? [{ hood, from: poseOf(hood), to: goneAlong(poseOf(hood), over.hob.at, now.at) }] : [];
    });
    // All of them first, so two are not in each other's way.
    for (const { hood, to } of going) Object.assign(hood, to);
    return going.flatMap(({ hood, from, to }) => {
      if (hangsAt(after, { ...hood, ...from }, to)) return [hood];
      Object.assign(hood, from);
      return [];
    });
  }

  /** Where the hoods over the hobs of a piece (a hob, or a cabinet that carries `hobs` or has one built in) hang while it is
   * dragged: gone along with it, or where they were while something is in the way. `units`: the pieces that go with it. */
  function hoodsRiding(scene: EditorScene, cabinet: EditorCabinet, carries: readonly EditorCabinet[]): (to: UnitPose, units: readonly EditorCabinet[]) => { readonly id: number; readonly pose: Pose }[] {
    const mine = new Set([cabinet, ...carries].map(piece => piece.id)), tops = worktopsOf(studioCtx, scene.wardrobes), hobs = hobsOf(studioCtx, scene.wardrobes, tops);
    const from = { ...cabinet }, itself = hobs.some(hob => hob.key === String(cabinet.id));
    const riders = scene.wardrobes.filter(piece => holdsHood(piece.state) && piece.id !== cabinet.id).flatMap(hood => {
      const hob = hobUnder(hobs, hood)?.hob;
      return hob && mine.has(hob.unit as number) ? [{ hood, hob }] : [];
    });
    const at = (hob: Hob, to: UnitPose): Pose => itself ? standing(tops, { ...cabinet, ...poseOf(to) }).at : goneAlong(hob.at, poseOf(from), poseOf(to));
    return (to, units) => riders.map(({ hood, hob }) => {
      const pose = goneAlong(poseOf(hood), hob.at, at(hob, to));
      return { id: hood.id, pose: hangsAt({ wardrobes: [...units], studio: scene.studio }, hood, pose) ? pose : poseOf(hood) };
    });
  }
  return { followHobs, hoodsRiding };
}
