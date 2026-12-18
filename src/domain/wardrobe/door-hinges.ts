import type { Board } from '../drawings/cabinet-boards';
import type { Front } from '../drawings/fronts';
import { clampedFront, frontKg } from '../make/front-weight';
import { thinAxis, uprightTopAt } from '../make/make-measures';
import { hingeEdge } from './door-layout';
import type { EditorDesign } from './editor-design';
import { hingeReaches, hingesCarrying, resolveHinge, staggerHingeStations, type HingeDef, type SideRoom } from './hinges';

/**
 * Single authoritative domain hinge solver shared by Make (`make-hardware.ts`) and the 3D Editor Viewport
 * (`door-renderer.ts`).
 *
 * By deriving upright attachment, door weight, hinge model, count, pullout/shelf obstructions, and staggered
 * System-32 plate heights purely from the compiled `Board[]` list, the 3D viewport always renders the exact
 * hinges that Make drills, verifies, and places on the hardware list.
 */

/** How near an upright's face a pullout must come to slide past hinges mounted on it, cm. */
const PAST_HINGES_CM = 2.5;

export interface UprightMatch {
  readonly b: Board;
  readonly i: number;
}

const isUpright = (b: Board, h: number) =>
  b.stock === 'carcass' && thinAxis(b) === 'x' && b.note !== 'drawer box' && (b.y1 - b.y0 > h * .2 || b.name === 'Divider');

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

/** Heights (cm above `door.y0`) of drawers and pullouts sliding past hinges on `post` behind `door`. */
export function pulloutSpans(boards: readonly Board[], post: Board, side: 'left' | 'right', door: Board): [number, number][] {
  const face = side === 'left' ? post.x1 : post.x0;
  return boards
    .filter(q =>
      (q.note === 'drawer box' || (q.stock === 'front' && q.z1 <= door.z0 + .01))
      && (side === 'left' ? q.x0 >= face - .01 && q.x0 - face < PAST_HINGES_CM : q.x1 <= face + .01 && face - q.x1 < PAST_HINGES_CM)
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

export interface SolvedDoorHinges {
  readonly hinge: 'left' | 'right';
  readonly edgeX: number;
  readonly foot: number;
  readonly edgeTop: number;
  readonly post: UprightMatch | undefined;
  readonly faceX: number;
  readonly sign: 1 | -1;
  readonly kind: HingeDef;
  readonly count: number;
  readonly stations: readonly number[];
  readonly cranking: 'full-overlay' | 'half-overlay' | 'inset';
  readonly plateHeight: '0 mm' | '9 mm';
}

export interface SolveDoorHingesOptions {
  readonly sides?: SideRoom | undefined;
  /** Optional bore-collision or shared-partition predicate (used by Make to keep screws clear of connectors/opposite plates). */
  readonly isClear?: ((yCm: number, post: UprightMatch | undefined, pitchCm: number, kind: HingeDef) => boolean) | undefined;
  /** Minimum margin from door ends (cm); Make uses 3 cm (with upright 2 cm check), 3D defaults to matching 3 cm. */
  readonly endMarginCm?: number | undefined;
  /** Override clamped glass flag when the caller holds a wardrobe leaf without a `Front` record. */
  readonly clamped?: boolean | undefined;
  /** Additional obstruction Y-spans (cm above `door.y0`) from viewport-only test props. */
  readonly extraSpans?: readonly [number, number][] | undefined;
}

/** Solve exact hinge hardware, upright attachment, cranking, and vertical Y stations for one hinged door board. */
export function solveDoorHinges(
  design: EditorDesign,
  boards: readonly Board[],
  door: Board,
  front: Pick<Front, 'leaf' | 'hinge' | 'hingeKind' | 'corner' | 'glass'>,
  options: SolveDoorHingesOptions = {},
): SolvedDoorHinges {
  const hinge = front.hinge ?? 'left';
  const edge = hingeEdge(design, { x0: door.x0, x1: door.x1, y0: door.y0, y1: door.y1, hinge });
  const foot = Math.max(door.y0, edge.y0);
  const edgeX = hinge === 'left' ? door.x0 : door.x1;
  const { left, right } = uprightsAround(boards, hinge === 'left' ? edgeX + 3 : edgeX - 3, foot + 10, design.h);
  const near = hinge === 'left' ? left : right;
  const nearFace = near ? (hinge === 'left' ? near.b.x1 : near.b.x0) : 0;
  const post = near && hingeReaches(edgeX, nearFace, near.b.x1 - near.b.x0) ? near : undefined;
  const clamped = options.clamped ?? clampedFront(design, front as Front, door);
  const kind = resolveHinge({ ...front, x0: door.x0, x1: door.x1 }, design, clamped, options.sides);
  const pitchCm = kind.plate.pitch / 10;
  // How high the upright stands on the plate's line: lower than its box under a roof sloping to the back or front.
  const postTop = post ? uprightTopAt(post.b, post.b.z1 - kind.plate.line / 10) : door.y1;
  const edgeTop = Math.min(door.y1, postTop, edge.y1);
  const faceX = post ? (hinge === 'left' ? post.b.x1 : post.b.x0) : 0;
  const sign: 1 | -1 = hinge === 'left' ? -1 : 1;

  const spans: [number, number][] = [
    ...(post ? [...pulloutSpans(boards, post.b, hinge, door), ...shelfObstructionSpans(boards, post.b, hinge, door)] : []),
    ...(options.extraSpans ?? []),
  ];

  const count = hingesCarrying(Math.round((edgeTop - foot) * 10), frontKg(design, door), kind.loadKg);
  const margin = options.endMarginCm ?? 3;
  const defaultClear = (y: number) =>
    y >= door.y0 + margin && y <= edgeTop - margin
    && (!post || (y - pitchCm / 2 >= post.b.y0 + 2 && y + pitchCm / 2 <= postTop - 2));
  const clear = (y: number) =>
    defaultClear(y) && (options.isClear ? options.isClear(y, post, pitchCm, kind) : true);

  const stations = staggerHingeStations(foot, edgeTop, spans, pitchCm, clear, count);
  const crank = post ? (hinge === 'left' ? post.b.x1 - edgeX : edgeX - post.b.x0) * 10 : 16;
  const cranking: SolvedDoorHinges['cranking'] = crank < -0.5 ? 'inset' : crank < 12 ? 'half-overlay' : 'full-overlay';
  const plateHeight: SolvedDoorHinges['plateHeight'] = crank < -0.5 && kind.key === 'zero' ? '9 mm' : '0 mm';

  return { hinge, edgeX, foot, edgeTop, post, faceX, sign, kind, count, stations, cranking, plateHeight };
}
