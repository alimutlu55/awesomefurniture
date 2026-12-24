/** How far the pointer carries a whole piece (cabinet-drag.js): along its wall, across the floor, up the face of what stops it
 * there or by one axis, read from what a centimetre of each shows on the screen; the lines it catches on the way, and the
 * gaps shown beside it. */
import type { GapSide } from '../../room/domain/scene-gaps';
import { pieceAxes } from '../../kit/domain/pieces/piece-motion';
import { snapArmed, snapToleranceCm } from '../../basics/domain/geometry/alignment';
import { autoGuideTranslation, type SmartGuide } from '../../kit/presentation/smart-guides';

type Axis = 'x' | 'y' | 'z';
/** A distance on the screen, in pixels. */
interface OnScreen { readonly x: number; readonly y: number }
interface Place { readonly x: number; readonly y: number; readonly z: number }
/** Centimetres in the room; an axis not named is not moved along. */
type Travel = Partial<Record<Axis, number>>;
/** What a drag of a whole piece keeps from its start, as far as its travel is read from it. */
interface PieceDrag {
  /** The handle it is moved by: one axis, or the piece itself across the floor (`onWall`: in the plane of its wall). */
  readonly axis: 'floor' | Axis;
  readonly onWall: boolean;
  readonly origin: Place;
  /** What a centimetre shows on the screen, along each axis of the room and along the piece's own width. */
  readonly projected: Readonly<Record<Axis | 'along', OnScreen>>;
  /** The point of the floor under the pointer as it took hold; null where there was none. */
  readonly ground: { readonly x: number; readonly z: number } | null;
  /** How high above the floor it is held. */
  readonly planeHeight: number;
  /** Where it stands under its place on the face it goes up (`crossFloor`): at the height it was taken at. Null: it is on no face. */
  foot: Place | null;
  /** It stays under the pointer on the floor, so the view may move on under it. */
  follows: boolean;
  /** The lines caught on the last move, kept here from one to the next. */
  readonly held: Set<string>;
  left?: boolean;
}

/** What a move of the pointer sees: the point of the floor under it, how far the view looks down (`tilt`) and the way the
 * piece faces (`angle`). */
interface MoveView { ground(): { readonly x: number; readonly z: number } | null; readonly tilt: number; readonly angle: number }

/** How far the pointer, `by` pixels from where it took hold, carries the piece. */
export function pieceTravel(g: PieceDrag, by: OnScreen, view: MoveView): Travel {
  if (g.axis !== 'floor') return travelByAxis(g.axis, g.projected[g.axis], by);
  if (g.onWall) return travelOnWall(g.projected, by, view.angle);
  const p = view.ground();
  // Seen from above, the piece stays under the pointer on the floor, so the view can move on under it.
  g.follows = view.tilt > .15 && !!p && !!g.ground;
  return g.follows ? { x: p!.x - g.ground!.x, z: p!.z - g.ground!.z } : travelByScreen(g.projected, by);
}

/** Wall units: the pointer moves them in the plane of their wall: along it and up or down. `angle`: the way it faces. */
function travelOnWall({ along: u, y: v }: PieceDrag['projected'], { x: dx, y: dy }: OnScreen, angle: number): Travel {
  const det = u.x * v.y - u.y * v.x, turn = angle * Math.PI / 180;
  const upright = v.x * v.x + v.y * v.y;
  // A wall seen nearly edge on shows no travel along it: there the pointer only raises and lowers.
  if (Math.abs(det) < .15 * upright) return { y: (dx * v.x + dy * v.y) / upright };
  if (Math.abs(det) > .01) {
    const along = (dx * v.y - dy * v.x) / det, up = (u.x * dy - u.y * dx) / det;
    return { x: along * Math.cos(turn), y: up, z: -along * Math.sin(turn) };
  }
  return {};
}

/** Whether the floor at its height shows a way into the room. Seen nearly edge on, a pixel is metres of it; seen from below,
 * up on the screen is towards the person. */
export function floorShows({ x, y, z }: PieceDrag['projected']): boolean {
  return x.x * z.y - x.y * z.x >= .15 * (y.x * y.x + y.y * y.y);
}

/** What a move across the floor asks as it goes: `reach` takes the piece as far towards a place as the room lets it and says
 * where it stands then, `backed` whether something solid is right behind it there, `under` the point under the pointer on
 * the upright plane through one. `round`: how exactly it goes. `catches`: how much higher (cm) the pointer must be before the
 * piece leaves the height it has, so a drag that goes a little too far does not raise it. */
interface FloorView {
  readonly angle: number;
  readonly catches: number;
  round(cm: number): number;
  reach(to: Place): Place;
  backed(): boolean;
  under(through: Place): Place | null;
}

/** Carries the piece across the floor to `goal`. Where something solid behind a hung piece stops it, it stays under the
 * pointer by going up that thing's face, and comes down and forward again the same way. */
export function crossFloor(g: PieceDrag, goal: Place, view: FloorView): void {
  const { u, f } = pieceAxes(view.angle), grip = g.ground && { ...g.ground, y: g.planeHeight };
  const way = (from: Place, to: Place, axis: typeof u) => (to.x - from.x) * axis.x + (to.z - from.z) * axis.z;
  const shifted = (p: Place, s: number, t: number): Place => ({ x: p.x + u.x * s + f.x * t, y: p.y, z: p.z + u.z * s + f.z * t });
  /** Where the pointer is on the face behind it at `at`: how far above its hold, and the goal no farther along than it is there. */
  const onFace = (at: Place) => {
    const p = grip && view.under(shifted(grip, 0, way(g.origin, at, f)));
    return p && { up: view.round(p.y - grip.y), goal: shifted(goal, view.round(way(grip, p, u)) - way(g.origin, goal, u), 0) };
  };
  let to = (g.foot && onFace(g.foot)?.goal) ?? goal, at = view.reach(to), face: ReturnType<typeof onFace> = null;
  // The pointer is less far along on a face than on the floor beyond it: what stops the piece there is asked for again.
  for (let pass = 0; pass < 3; pass++) {
    face = way(at, to, f) < -.1 && view.backed() ? onFace(at) : null;
    const next = face?.goal ?? goal;
    if (Math.hypot(next.x - to.x, next.z - to.z) < .05) break;
    at = view.reach(to = next);
  }
  g.foot = face && face.up > view.catches ? at : null;
  if (g.foot) view.reach({ ...at, y: at.y + face!.up });
}

/** Across the floor by what the screen shows, where no floor is under the pointer or it is seen from its own level. */
function travelByScreen({ x: u, z: v }: PieceDrag['projected'], { x: dx, y: dy }: OnScreen): Travel {
  const det = u.x * v.y - u.y * v.x;
  if (Math.abs(det) > .01) return { x: (dx * v.y - dy * v.x) / det, z: (u.x * dy - u.y * dx) / det };
  return { x: dx / Math.max(.15, Math.abs(u.x)), z: -dy / Math.max(.15, Math.abs(v.y)) };
}

/** Along one axis, by its handle: as far as the pointer goes the way the axis shows; one seen end on goes by the way across. */
function travelByAxis(axis: Axis, v: OnScreen, { x: dx, y: dy }: OnScreen): Travel {
  const length = v.x * v.x + v.y * v.y;
  return { [axis]: length > .005 ? (dx * v.x + dy * v.y) / length : dx * 1.5 };
}

/** Where a piece that is now at `at` stands once it is on the lines it has caught; null: it has caught none, or is on them.
 * Caught within a few screen pixels, as the guides show it; the caught line holds while the pointer settles. The `guides` are
 * asked for only once the drag may catch. */
export function caughtPlace(g: PieceDrag, at: Place, touch: boolean, guides: () => readonly SmartGuide[]): Place | null {
  const axes: readonly Axis[] = g.axis !== 'floor' ? [g.axis] : g.onWall || g.foot ? ['x', 'y', 'z'] : ['x', 'z'];
  const tolerance = snapToleranceCm(Math.max(...axes.map(k => Math.hypot(g.projected[k].x, g.projected[k].y))), touch);
  if (!snapArmed(g, Math.hypot(at.x - g.origin.x, at.y - g.origin.y, at.z - g.origin.z), tolerance)) return null;
  const correction = autoGuideTranslation(guides(), axes, tolerance, g.held);
  return Math.hypot(correction.x, correction.y, correction.z) > 1e-6 ? { x: at.x + correction.x, y: at.y + correction.y, z: at.z + correction.z } : null;
}

const GAPS: Record<Axis, readonly GapSide[]> = { x: ['left', 'right'], z: ['back', 'front'], y: ['top', 'bottom'] };
/** The gaps it is moved along: to the walls and wardrobes beside it, behind and in front, or the ceiling and units above and
 * below. `raised`: it hangs on its wall or stands off the floor. */
export function gapSides(axis: PieceDrag['axis'], raised: boolean): GapSide[] {
  if (axis !== 'floor') return [...GAPS[axis]];
  return raised ? ['left', 'right', 'top', 'bottom', 'back', 'front'] : ['left', 'right', 'back', 'front'];
}
