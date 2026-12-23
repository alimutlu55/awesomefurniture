import { unitAxes } from '../../../basics/domain/geometry/turned';
import type { StudioContext } from '../../../catalogue/domain/studio-context';
import { requireStudioCtx } from '../../../catalogue/domain/studio-context';
import { type Pose, type UnitPose } from '../../../furniture/domain/kitchen/kitchen-runs';
import { isWorktopFixture, kitchenUnit } from '../../../design/domain/kitchen/kitchen-units';
import { hasBoardRound, onWorktop, turnOn, unitUnder, type WorktopStand, worktopStand, worktopsOf } from '../../domain/kitchen/on-worktop';
import { overItsCabinet, placeFor, placedAt, putAt } from '../../domain/kitchen/worktop-places';
import type { EditorCabinet, EditorScene } from '../../../editing/application/projects/editor-scene';
import { createHoodFollowing, samePlace } from './hood-following';
import type { RoomUnder } from './room-under';

/** What an edit did to a sink or hob it left without its worktop: went along with the cabinet under it, was put at the
 * nearest place that holds it (over another cabinet), or was taken out with the worktop; to a hood: went along with its hob.
 * `narrowed`: it is less wide than it was, as the cabinet under it asks. */
export interface SettledOnWorktop { readonly piece: EditorCabinet; readonly how: 'carried' | 'moved' | 'removed'; readonly narrowed?: boolean }

/** What is said of it; one that went along with its cabinet needs no word. */
export const worktopSettled = ({ piece, how, narrowed = false }: SettledOnWorktop): string | null => {
  const noun = kitchenUnit(piece.state.unit).name.toLowerCase(), now = `now ${piece.state.w} cm wide, to fit the cabinet under it.`;
  return how === 'removed' ? `The ${noun} is taken out: no worktop has room for it any more.`
    : how === 'moved' ? `The ${noun} moved to the nearest place on a worktop${narrowed ? `, and is ${now}` : '.'}` : narrowed ? `The ${noun} is ${now}` : null;
};

const SAME = .01;
const moved = (a: UnitPose, b: UnitPose) => !samePlace(a, b);
/** How high the worktop is that a sink or hob stands on. */
const surfaceOf = ({ top }: WorktopStand): number | null => top && top.y + top.height;

/** Where a piece on a cabinet goes when the cabinet is moved, turned or made deeper: the same way along it from its
 * middle, the same way out from its back. */
function carried(piece: Pose, from: UnitPose, to: UnitPose): Pose {
  const was = unitAxes(from.angle), is = unitAxes(to.angle), dx = piece.x - from.x, dz = piece.z - from.z;
  const s = dx * was.u.x + dz * was.u.z, t = dx * was.v.x + dz * was.v.z + (from.state.d - to.state.d) / 2;
  return { x: to.x + is.u.x * s + is.v.x * t, y: piece.y, z: to.z + is.u.z * s + is.v.z * t, angle: (((piece.angle + to.angle - from.angle) % 360) + 360) % 360 };
}

/**
 * Every edit passes here (build/application/projects/after-edit.ts, spec/application/build-from-spec.ts): a
 * sink or hob stays with its worktop, whatever was done to the kitchen. It goes along with the cabinet under its middle;
 * where the worktop no longer holds it, it goes to the nearest place that does and has room under it (`roomUnder`), a sink
 * made narrower where that needs it; where none does, it stays over its own cabinet for the editor to refuse the edit, and is
 * taken out where that one is deleted or carries it no longer. One the edit itself puts where the cabinet has no room for it
 * goes over the middle of that cabinet; where that is no better, it stays, for the editor to refuse.
 * One that stood off a worktop before the edit is left alone: an old project opens and is changed as it was, and Design
 * check names it (engine/rules/on-worktop.ts). A hood then goes along with its hob (hood-following.ts).
 */
export function createWorktopSettling({ studioCtx, roomUnder }: { readonly studioCtx: StudioContext; readonly roomUnder?: RoomUnder | undefined }) {
  requireStudioCtx(studioCtx, 'createWorktopSettling');
  const { followHobs, hoodsRiding } = createHoodFollowing({ studioCtx });

  /** `except`: those whose own place is still to be set (an edit of a design spec). */
  function settleOnWorktops(before: EditorScene | null, after: EditorScene, except: readonly EditorCabinet[] = []): SettledOnWorktop[] {
    const fixtures = after.wardrobes.filter(piece => isWorktopFixture(piece.state) && !except.includes(piece)), done: SettledOnWorktop[] = [];
    if (!before) return done;
    if (fixtures.length) settleFixtures(before, after, fixtures, done);
    return [...done, ...followHobs(before, after, except).map(piece => ({ piece, how: 'carried' as const }))];
  }
  function settleFixtures(before: EditorScene, after: EditorScene, fixtures: readonly EditorCabinet[], done: SettledOnWorktop[]): void {
    const old = new Map(before.wardrobes.map(piece => [piece.id, piece])), oldTops = worktopsOf(studioCtx, before.wardrobes);
    const tops = worktopsOf(studioCtx, after.wardrobes), room = roomUnder?.(after);
    /** Where one goes whose worktop no longer holds it. With room nowhere, it stays over the cabinet it stood on (`own`), if
     * that one can carry it still: the edit is then refused for what the cabinet lost, not made at the cost of the sink. */
    const placeOf = (piece: EditorCabinet, own: EditorCabinet['id'] | undefined) => {
      const facing = { turn: turnOn(tops, piece) }, place = placeFor(studioCtx, tops, piece, after.wardrobes, facing, room);
      if (place || own === undefined) return place;
      const nearest = placeFor(studioCtx, tops, piece, after.wardrobes, facing);
      return nearest && unitUnder(tops, after.wardrobes, placedAt(piece, nearest))?.id === own ? nearest : null;
    };
    /** One put by hand where the cabinet has no room for it: over the middle of that cabinet, unless it stood there already. */
    const straighten = (piece: EditorCabinet, was: EditorCabinet) => {
      const place = overItsCabinet(tops, piece, after.wardrobes);
      if (place && room?.(placedAt(piece, place)) && !samePlace(was, place)) putAt(piece, place);
    };
    const looked = fixtures.flatMap(piece => {
      const was = old.get(piece.id), stood = was && worktopStand(oldTops, was);
      if (!was || !stood || !onWorktop(stood)) return [];
      const under = unitUnder(oldTops, before.wardrobes, was), now = under && after.wardrobes.find(unit => unit.id === under.id);
      const goes = under && now && !moved(was, piece) && (moved(under, now) || under.state.d !== now.state.d);
      // To delete a cabinet of its worktop is no edit to refuse: what that leaves no room for goes with it.
      const whole = before.wardrobes.every(unit => !stood.top!.units.includes(unit.id) || after.wardrobes.some(({ id }) => id === unit.id));
      return [{ piece, old: was, under, own: whole ? now?.id : undefined, from: { x: piece.x, y: piece.y, z: piece.z, angle: piece.angle }, was: surfaceOf(stood)!, fine: hasBoardRound(stood), byHand: moved(was, piece), aim: goes ? carried(piece, under, now) : null }];
    });
    /** How one ended up that did not stay as the edit left it. */
    const how = (piece: EditorCabinet, under: UnitPose | undefined) => unitUnder(tops, after.wardrobes, piece)?.id === under?.id ? 'carried' as const : 'moved' as const;
    // All of them go along first, so two on one cabinet are not in each other's way.
    for (const { piece, aim } of looked) if (aim) Object.assign(piece, aim);
    for (const { piece, old: stood, under, own, from, was, fine, byHand } of looked) {
      const { w } = piece.state;
      // A worktop no higher and no lower than before leaves it as it was saved, a hair off the top or not.
      const now = surfaceOf(worktopStand(tops, piece)), level = now === null || Math.abs(now - was) < SAME ? piece : { ...piece, y: now }, stands = worktopStand(tops, level);
      // As well as it stood: with board all round, or on the worktop where it had less.
      if (fine ? hasBoardRound(stands) : onWorktop(stands)) {
        Object.assign(piece, { y: level.y });
        if (byHand && room && !room(piece)) straighten(piece, stood);
        if (moved({ ...piece, ...from }, piece)) done.push({ piece, how: byHand ? 'carried' : how(piece, under) });
        continue;
      }
      const place = placeOf(piece, own);
      if (!place) {
        const at = after.wardrobes.indexOf(piece);
        after.wardrobes.splice(at, 1);
        if (after.activeWardrobe === piece.id) after.activeWardrobe = after.wardrobes[Math.min(at, after.wardrobes.length - 1)]?.id ?? 0;
        done.push({ piece, how: 'removed' });
        continue;
      }
      putAt(piece, place);
      const narrowed = place.w < w;
      if (narrowed || moved({ ...piece, ...from }, piece)) done.push({ piece, how: how(piece, under), narrowed });
    }
  }

  /** What goes along with a cabinet while it is dragged or turned: where each sink and hob on it stands with the cabinet at
   * `to`, and the hood over a hob of it, the same places they are settled in when the cabinet is let go. */
  function riding(scene: EditorScene, id: number): (to: UnitPose) => { readonly id: number; readonly pose: Pose }[] {
    const tops = worktopsOf(studioCtx, scene.wardrobes), cabinet = scene.wardrobes.find(unit => unit.id === id);
    const riders = !cabinet ? [] : scene.wardrobes.filter(piece => isWorktopFixture(piece.state) && onWorktop(worktopStand(tops, piece)) && unitUnder(tops, scene.wardrobes, piece)?.id === id);
    const from = cabinet && { ...cabinet };
    if (!cabinet || !from) return () => [];
    const hoods = hoodsRiding(scene, cabinet, riders);
    return to => {
      const along = riders.map(piece => ({ id: piece.id, pose: carried(piece, from, to) })), { x, y, z, angle } = to;
      const at = new Map<number, object>([[id, { x, y, z, angle }], ...along.map(one => [one.id, one.pose] as const)]);
      return [...along, ...hoods(to, scene.wardrobes.map(piece => ({ ...piece, ...at.get(piece.id) })))];
    };
  }
  return { settleOnWorktops, riding };
}
