import type { Board } from './cabinet-boards';
import type { Front } from '../drawings/fronts';
import { clampedFront, frontKg } from './front-weight';
import { thinAxis, tiltOf, uprightTopAt } from '../../../build/domain/make-measures';
import { hingeEdge } from '../wardrobe/door-leaf';
import type { EditorDesign } from '../../../design/domain/wardrobe/editor-design';
import { common, rectangle } from '../../../basics/domain/geometry/outline-overlap';
import { DEFAULT_HINGE_SPEC, hingeRise, isZeroProtrusionKind, plateSetback } from '../wardrobe/hinge-kinematics';
import { doorStandsIn, hingeReach } from '../wardrobe/hinge-room';
import { isShoeTray } from '../wardrobe/shoe-tray';
import { hingeReaches, resolveHinge, staggerHingeStations } from '../wardrobe/hinges';
import type { SideRoom, HingeDef } from '../wardrobe/hinge-rules';

import type { StudioContext } from '../../../catalogue/domain/studio-context';
import { hingesCarrying } from '../wardrobe/hinge-rules';
/**
 * Single authoritative domain hinge solver shared by Make (`make-hardware.ts`) and the 3D Editor Viewport
 * (`door-renderer.ts`).
 *
 * By deriving upright attachment, door weight, hinge model, count, pullout/shelf obstructions, and staggered
 * System-32 plate heights purely from the compiled `Board[]` list, the 3D viewport always renders the exact
 * hinges that Make drills, verifies, and places on the hardware list.
 */

/** How near an upright's face a pullout must come to slide past hinges mounted on it, cm; further where the hinges reach
 * further (an inset door's, `SolvedDoorHinges.past`). */
export const PAST_HINGES_CM = 2.5;

export interface UprightMatch {
  readonly b: Board;
  readonly i: number;
}

/** An upright of the carcass. A strip a drawer stands clear of hinges by is packing on one, however high (hinge-spacers.ts),
 * and the batten of a filler strip stands outside the piece (strip-boards.ts). */
const isUpright = (b: Board, h: number) =>
  b.stock === 'carcass' && !b.strip && b.name !== 'Hinge spacer' && thinAxis(b) === 'x' && b.note !== 'drawer box' && (b.y1 - b.y0 > h * .2 || b.name === 'Divider');

/** The uprights either side of a point `(x, y)` in piece coordinates, nearest first. */
export function uprightsAround(boards: readonly Board[], x: number, y: number, h: number): {
  readonly left: UprightMatch | undefined;
  readonly right: UprightMatch | undefined;
} {
  const ups = boards.map((b, i) => ({ b, i })).filter(({ b }) => isUpright(b, h) && b.y0 <= y && b.y1 >= y);
  const left = ups.filter(u => u.b.x1 <= x + .01).sort((p, q) => q.b.x1 - p.b.x1)[0];
  const right = ups.filter(u => u.b.x0 >= x - .01).sort((p, q) => p.b.x0 - q.b.x0)[0];
  return { left, right };
}

/** Two uprights are in line when their faces and front edges are, cm. */
const IN_LINE = .06;
/** The uprights in line with `post`, itself among them, from the floor up: a divider under a shelf and one over it, or two
 * standing one on the other. A door that covers them all hangs on them all. */
export function uprightLine(boards: readonly Board[], post: Board): UprightMatch[] {
  const near = (a: number, b: number) => Math.abs(a - b) < IN_LINE;
  return boards.map((b, i) => ({ b, i })).filter(({ b }) => b === post || b.stock === 'carcass' && b.name !== 'Hinge spacer' && thinAxis(b) === 'x' && b.note !== 'drawer box'
    && near(b.x0, post.x0) && near(b.x1, post.x1) && near(b.z1, post.z1)).sort((p, q) => p.b.y0 - q.b.y0);
}

/** Heights (cm above `door.y0`) of drawers and pullouts sliding within `past` of `post`'s face, so past hinges on it, behind `door`. */
export function pulloutSpans(boards: readonly Board[], post: Board, side: 'left' | 'right', door: Board, past = PAST_HINGES_CM): [number, number][] {
  const face = side === 'left' ? post.x1 : post.x0;
  return boards
    .filter(q =>
      (q.note === 'drawer box' || ((q.stock === 'front' || isShoeTray(q.kind)) && q.z1 <= door.z0 + .01))
      && (side === 'left' ? q.x0 >= face - .01 && q.x0 - face < past : q.x1 <= face + .01 && face - q.x1 < past)
      && q.y1 > door.y0 && q.y0 < door.y1)
    .map(q => [q.y0 - door.y0, q.y1 - door.y0]);
}

/** Heights (cm above `door.y0`) of fixed horizontal carcass shelves/decks reaching near the front edge of `post`. */
export function shelfObstructionSpans(boards: readonly Board[], post: Board, side: 'left' | 'right', door: Board): [number, number][] {
  const face = side === 'left' ? post.x1 : post.x0;
  return boards
    .filter(q =>
      thinAxis(q) === 'y' && q.stock === 'carcass' && q.z1 > door.z0 - 12
      && q.y0 > door.y0 + 2 && q.y1 < door.y1 - 2
      && (side === 'left' ? Math.abs(q.x0 - face) < 1 : Math.abs(q.x1 - face) < 1))
    .map(q => [q.y0 - door.y0, q.y1 - door.y0]);
}

/** The boards whose front edges a hinge's plate and arm could meet on the uprights in `line`: shelves, the base and the top
 * that end against their face or run past it, straight, sloped or cut to a shape. */
function besidePlate(boards: readonly Board[], line: readonly UprightMatch[], side: 'left' | 'right', plateZ: number, past: number): Board[] {
  const face = side === 'left' ? line[0]!.b.x1 : line[0]!.b.x0, reach = side === 'left' ? [face, face + past] : [face - past, face];
  return boards.filter((q, i) => !line.some(u => u.i === i) && (q.stock === 'carcass' || q.stock === 'shelf') && q.note !== 'drawer box' && !q.form && !q.sideOutline
    && (thinAxis(q) !== 'x' || !!tiltOf(q)) && q.x0 < reach[1]! - .01 && q.x1 > reach[0]! + .01 && q.z1 > plateZ - 1.2 && q.z0 < plateZ + 3.5);
}

export interface SolvedDoorHinges {
  readonly hinge: 'left' | 'right';
  readonly edgeX: number;
  readonly foot: number;
  readonly edgeTop: number;
  /** The upright its foot hangs on, and the one a hinge at a height is screwed to: another in line with it, over a shelf. */
  readonly post: UprightMatch | undefined;
  readonly postAt: (y: number) => UprightMatch | undefined;
  readonly faceX: number;
  readonly sign: 1 | -1;
  /** The depth its plates are screwed at, from the piece's back. */
  readonly plateZ: number;
  readonly kind: HingeDef;
  readonly count: number;
  readonly stations: readonly number[];
  readonly cranking: 'full-overlay' | 'half-overlay' | 'inset';
  readonly plateHeight: '0 mm' | '9 mm';
  /** How near the upright's face anything must come to meet its hinges, cm. */
  readonly past: number;
  /** How far the door stands into the bay when it is open square, cm: what pulls out behind it must clear it. */
  readonly standsIn: number;
  /** What slides or stands past its hinges, cm above the door's foot, and whether one can be hung at a height. */
  readonly spans: readonly (readonly [number, number])[];
  /** Of those, what pulls out past them. */
  readonly pullouts: readonly (readonly [number, number])[];
  readonly clear: (y: number) => boolean;
}

export interface SolveDoorHingesOptions {
  readonly sides?: SideRoom | undefined;
  /** Optional bore-collision or shared-partition predicate (used by Make to keep screws clear of connectors/opposite plates). */
  readonly isClear?: ((yCm: number, post: UprightMatch | undefined, pitchCm: number, kind: HingeDef, plateZ: number) => boolean) | undefined;
  /** Minimum margin from door ends (cm); Make uses 3 cm (with upright 2 cm check), 3D defaults to matching 3 cm. */
  readonly endMarginCm?: number | undefined;
  /** Override clamped glass flag when the caller holds a wardrobe leaf without a `Front` record. */
  readonly clamped?: boolean | undefined;
  /** What slides within `past` cm of the upright besides the piece's boards: heights, cm above `door.y0` (piece-hinges.ts). */
  readonly extraSpans?: ((past: number) => readonly [number, number][]) | undefined;
}

/** Solve exact hinge hardware, upright attachment, cranking, and vertical Y stations for one hinged door board. */
export function solveDoorHinges(
  studioCtx: StudioContext,
  design: EditorDesign,
  boards: readonly Board[],
  door: Board,
  front: Pick<Front, 'leaf' | 'hinge' | 'hingeKind' | 'corner' | 'glass'>, options: SolveDoorHingesOptions = {},
): SolvedDoorHinges {
  const hinge = front.hinge ?? 'left';
  const edge = hingeEdge(studioCtx, design, { x0: door.x0, x1: door.x1, y0: door.y0, y1: door.y1, hinge });
  const foot = Math.max(door.y0, edge.y0);
  const edgeX = hinge === 'left' ? door.x0 : door.x1;
  const { left, right } = uprightsAround(boards, hinge === 'left' ? edgeX + 3 : edgeX - 3, foot + 10, design.h);
  const near = hinge === 'left' ? left : right;
  const nearFace = near ? (hinge === 'left' ? near.b.x1 : near.b.x0) : 0;
  const post = near && hingeReaches(edgeX, nearFace, near.b.x1 - near.b.x0) ? near : undefined;
  const clamped = options.clamped ?? clampedFront(studioCtx, design, front as Front, door);
  const kind = resolveHinge(studioCtx, { x0: door.x0, x1: door.x1, ...front }, design, clamped, options.sides);
  const pitchCm = kind.plate.pitch / 10;
  // How high the upright stands on the plate's line: lower than its box under a roof sloping to the back or front.
  const plateZ = post ? post.b.z1 - plateSetback(kind.plate.line, (door.z0 - post.b.z1) * 10) / 10 : 0;
  const line = post ? uprightLine(boards, post.b).filter(u => u.b.y1 > foot).map(u => ({ ...u, top: uprightTopAt(u.b, plateZ) })) : [];
  const postAt = (y: number): UprightMatch | undefined => line.find(u => y >= u.b.y0 && y <= u.top) ?? post;
  const postTop = line.length ? Math.max(...line.map(u => u.top)) : door.y1;
  const edgeTop = Math.min(door.y1, postTop, edge.y1);
  const faceX = post ? (hinge === 'left' ? post.b.x1 : post.b.x0) : 0;
  const sign: 1 | -1 = hinge === 'left' ? -1 : 1;

  // Its arm is cranked for how the door covers the upright; a door inside the carcass has the furthest reaching one.
  const crank = post ? (hinge === 'left' ? post.b.x1 - edgeX : edgeX - post.b.x0) * 10 : 16;
  const cranking: SolvedDoorHinges['cranking'] = crank < -0.5 ? 'inset' : crank < 12 ? 'half-overlay' : 'full-overlay';
  const reach = hingeReach(cranking === 'inset' ? 'inset' : cranking === 'half-overlay' ? 'half' : 'full', cranking === 'inset' && isZeroProtrusionKind(kind.role) ? DEFAULT_HINGE_SPEC.insetPlateHeightMm : 0, DEFAULT_HINGE_SPEC);
  const past = Math.max(PAST_HINGES_CM, reach), standsIn = isZeroProtrusionKind(kind.role) ? 0 : doorStandsIn(crank, (door.z1 - door.z0) * 10, 0, DEFAULT_HINGE_SPEC) / 10;

  const pullouts = [...(post ? pulloutSpans(boards, post.b, hinge, door, past) : []), ...(options.extraSpans?.(past) ?? [])];
  const spans = [...pullouts, ...(post ? shelfObstructionSpans(boards, post.b, hinge, door) : [])];

  const count = hingesCarrying(Math.round((edgeTop - foot) * 10), frontKg(studioCtx, design, door), kind.loadKg);
  const margin = options.endMarginCm ?? 3;
  // Its plate and arm stand clear of the boards that end on the upright, as well as its screws of the upright's ends.
  const beside = line.length ? besidePlate(boards, line, hinge, plateZ, past) : [];
  const isBeside = (y: number) => {
    const rise = hingeRise(y), body = rectangle({ x0: sign < 0 ? faceX : faceX - past, x1: sign < 0 ? faceX + past : faceX, ...rise });
    return beside.some(q => rise.y0 < q.y1 - .01 && rise.y1 > q.y0 + .01 && common(q.outline ?? rectangle(q), body).length >= 3);
  };
  const defaultClear = (y: number) =>
    y >= door.y0 + margin && y <= edgeTop - margin && !isBeside(y)
    && (!post || line.some(u => y - pitchCm / 2 >= u.b.y0 + 2 && y + pitchCm / 2 <= u.top - 2));
  const clear = (y: number) =>
    defaultClear(y) && (options.isClear ? options.isClear(y, postAt(y), pitchCm, kind, plateZ) : true);

  const stations = staggerHingeStations(foot, edgeTop, spans.map(([a, b]): [number, number] => [a + door.y0 - foot, b + door.y0 - foot]), pitchCm, clear, count);
  const plateHeight: SolvedDoorHinges['plateHeight'] = crank < -0.5 && kind.key === 'zero' ? '9 mm' : '0 mm';

  return { hinge, edgeX, foot, edgeTop, post, postAt, faceX, sign, plateZ, kind, count, stations, cranking, plateHeight, past, standsIn, spans, pullouts, clear };
}
