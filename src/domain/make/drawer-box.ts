import type { Board, MountedBoard } from '../drawings/cabinet-boards';
import type { PlacedPiece } from '../drawings/room-pieces';
import { MIN_BEHIND } from './bore-clearance';
import { piecefronts } from '../drawings/fronts';
import { pieceRunner } from '../hardware/piece-runner';
import { mountingOf, type RunnerGeometry } from '../hardware/runner-geometry';
import { resolveMaterials } from '../materials/configured-materials';
import { findDecor } from '../materials/decor-catalog';
import { stockAt } from '../materials/material-stocks';
import { backFaceOf } from '../wardrobe/carcass';
import { drawerBoxWallStock } from './board-values';
import { BOTTOM_SEATS, BOTTOM_THICKNESS, GROOVE, grooveDepth, reachInto, type BottomSeat } from './drawer-bottom';
import { BOX_CORNERS } from './drawer-box-corners';
import { BOX_HEIGHT, runnerForSpace, runnerSideGap } from '../wardrobe/drawer-runners';
import { centre, frontOf, uprightsAround } from './make-hardware';
import type { Fitting, Groove, Hole } from './make-joints';
import { heightsAt, thinAxis, type Vec3 } from './make-measures';
import { isTrayFront } from '../wardrobe/shoe-tray';
import { bandingFromCode } from '../factory/part-edges';

import type { StudioContext } from '../catalog/studio-context';
/**
 * Drawer boxes on their runners, to the numbers of the runner the piece's drawers run on (piece-runner.ts):
 *
 * 1. The front lies face down and the bottom slides into its groove.
 * 2. The sides go on, the bottom in their grooves.
 * 3. The back goes on, as wide as the box, over the bottom's rear edge.
 * How each corner is joined is the piece's drawer-box method's (drawer-box-corners.ts).
 * 4. On the cabinet: each runner is screwed to the side (two screws at the front, a peg at the rear); the drawer is
 *    lowered on, its back onto the runners' rear hooks and its bottom over their front pins, through a locking plate;
 *    a lever screwed onto each pin locks it.
 *
 * A wardrobe drawer's own front (its inner front) is the box front. A drawer whose front is applied over the carcass (a
 * kitchen drawer's, a chest's) has a box front of its own behind it, and the applied front is screwed on from inside the box.
 * Centimetres in the piece's frame: x from its left face, y up from the floor, z from its back.
 */

/** One drawer: its boards by their place in the piece's board list. `applied` is its front over the carcass, if it has one. */
export interface DrawerBox {
  readonly front: number;
  readonly applied: number | null;
  readonly sides: readonly [number, number];
  readonly back: number;
  readonly bottom: number;
  /** The dividers of the insert standing in it (drawer-insert-boards.ts); absent: it holds none. */
  readonly insert?: readonly number[] | undefined;
}

/** A box board, cut with its length along `grain` (0 across, 1 up, 2 front to back). */
function part(name: string, role: 'drawer-box' | 'drawer-bottom', x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, grain: 0 | 1 | 2, edges: string, decorId: string): MountedBoard {
  const e = [x1 - x0, y1 - y0, z1 - z0], order = [0, 1, 2].sort((a, b) => e[a]! - e[b]!), t = order[0]!;
  const along = grain === t ? order[2]! : grain, across = [0, 1, 2].find(a => a !== along && a !== t)!;
  return {
    name, role, stock: role === 'drawer-bottom' ? 'back' : 'carcass', decorId, x0, x1, y0, y1, z0, z1,
    cut: { length: e[along]!, width: e[across]!, thickness: e[t]! },
    edges, banding: bandingFromCode(edges, 0, decorId), note: 'drawer box',
  };
}

/** Whether `f` is a front a drawer box is built behind: a wardrobe drawer's inner front, or a pull-out front that runs on
 * drawer runners (not a cargo, pantry or basket, which pull out on their own hardware). */
function drawerFront(studioCtx: StudioContext, f: Board, piece: PlacedPiece): boolean {
  const front = frontOf(piecefronts(studioCtx, piece.design).fronts, f), opening = front?.opens;
  return f.name === 'Drawer front' || isTrayFront(f) || (f.stock === 'front' && opening === 'pull' && front?.drawerBox !== false && !f.name.startsWith('Cargo') && !f.name.startsWith('Pantry'));
}

/** Why a front has no box behind it: the piece is not deep enough for the runner's shortest length, or the opening leaves none
 * as wide or as high as one can be made. */
export type NoBox = 'shallow' | 'narrow' | 'low';

/**
 * The boards of every drawer box: two sides, a back as wide as the box, a bottom in their grooves and, for an applied
 * front, a box front. Clear of each upright and of the board under it by the room its runner needs, and as long as the
 * runner takes. A front the runner leaves no room for a box behind has none, and `without` is told why.
 */
export function drawerBoxes(studioCtx: StudioContext, piece: PlacedPiece, boards: readonly Board[], without?: (front: Board, why: NoBox) => void): MountedBoard[] {
  const { design } = piece, out: MountedBoard[] = [], h = design.h;
  const m = resolveMaterials(design);
  const runner = pieceRunner(studioCtx, design), mounting = mountingOf(runner), seat = BOTTOM_SEATS[mounting.bottomSeat], standoff = runner.setbackMm / 10, under = runner.underMm / 10, over = runner.overMm / 10;
  const drawers: { f: Board; x0: number; x1: number; applied: boolean; face: number; zb: number; sideFront: number; lift: number; room: number; key: string; stock: number; decor: string }[] = [];
  for (const f of boards) {
    if (!drawerFront(studioCtx, f, piece)) continue;
    const wall = drawerBoxWallStock(studioCtx, design, f.cut.thickness);
    if (!wall) continue;
    const stock = wall.thicknessCm;
    const [cx, cy] = centre(f), { left, right } = uprightsAround(boards, cx, cy, h);
    if (!left || !right) continue;
    const clear = runnerSideGap(runner, stock), x0 = Math.max(left.b.x1, f.x0 - .2) + clear, x1 = Math.min(right.b.x0, f.x1 + .2) - clear;
    // A front at or proud of the carcass's front edge is applied; one inside it is the box's own front. The carcass edge is
    // the deeper upright's: a drawer stack's own side stops behind the fronts, as the boards between drawers do.
    const applied = f.z0 >= Math.max(left.b.z1, right.b.z1) - .01;
    // A front lying on the carcass edge has its box the runner's standoff behind that edge. One standing off it on bumpers,
    // as a door does (wardrobe/drawer-fronts.ts), has its box come out through the opening to meet it: the screws from
    // inside the box pull it onto the box, never across a gap.
    const edge = Math.min(left.b.z1, right.b.z1), face = applied && f.z0 < design.d + .01 ? Math.min(f.z0, edge) - standoff : f.z0;
    const fits = runnerForSpace(runner, mounting.startsAt({ edge, front: face }) - backFaceOf(studioCtx, design) - runner.depthBeyondMm / 10);
    if (!fits) { without?.(f, 'shallow'); continue; }
    const length = fits.boxMm / 10;
    const across = boards.filter(b => b.stock === 'carcass' && thinAxis(b) === 'y' && b.x0 < x1 && b.x1 > x0);
    const floor = Math.max(f.y0, left.b.y0, ...across.filter(b => b.y1 <= cy).map(b => b.y1));
    // A sloping top's low end may be several bays away. Use the lowest
    // underside over the actual box, including bends within its width.
    const undersides = across.map(b => {
      if (!b.outline) return b.y0;
      const lo = Math.max(x0, b.x0), hi = Math.min(x1, b.x1);
      return Math.min(heightsAt(b, lo)[0], heightsAt(b, hi)[0], ...b.outline.filter(p => p.x > lo && p.x < hi).map(p => p.y));
    });
    const ceiling = Math.min(f.y1, left.b.y1, ...undersides.filter(y => y >= cy));
    // Measured from the front: how far up it the box stands, on its runners clear of any board under it, and the room
    // over that up to the board over it.
    const lift = floor - f.y0 + under, room = ceiling - f.y0;
    const key = [x0, x1, f.y1 - f.y0, length, applied, stock].map(v => typeof v === 'number' ? Math.round(v * 10) : v).join();
    drawers.push({ f, x0, x1, applied, face, zb: face - length, sideFront: applied ? face - stock : face, lift, room, key, stock, decor: wall.decorId });
  }
  // Drawers alike (the same width, front and runner) get the same box at the same place behind their fronts, as a maker
  // cuts them: the highest any stands, the lowest any is. In a stack the lowest drawer stands clear of the board under
  // the stack, so every box of the stack stands as high; its fronts are then drilled alike.
  for (const d of drawers) {
    const alike = drawers.filter(o => o.key === d.key), lift = Math.max(...alike.map(o => o.lift));
    // A shoe tray's box is as low as its front, the upstand over its bottom (shoe-tray.ts).
    const tall = isTrayFront(d.f) ? d.f.y1 - d.f.y0 - lift : Math.min(BOX_HEIGHT.most, d.f.y1 - d.f.y0 - BOX_HEIGHT.underFront, ...alike.map(o => o.room - lift - over));
    const { f, x0, x1, applied, face, zb, sideFront, stock: T, decor } = d, ys = f.y0 + lift;
    // A plywood wall shows its layers: no tape on its top edge.
    const raw = !!findDecor(studioCtx, decor)?.plies, top = raw ? '—' : 'L1';
    // The bottom stays 6 mm (B30): cut from the backing board's own 6 mm stock where it is made in one, saved with the
    // backing (`withBacking`, B72); a design saved before has it picked as it is read. Under plywood walls, which are not
    // sold that thin for a groove, it is the inside's board.
    const bottomDecor = m.drawerBottomDecorId ?? (m.backingDecorId ? legacyDrawerBottomStock(studioCtx, m.backingDecorId) : raw ? m.carcassDecorId : decor);
    // The groove for the bottom must be in the front: an inner front reaching too little below it gets a box front.
    const none: NoBox | undefined = x1 - x0 < 4 * T ? 'narrow' : sideFront - zb < 10 ? 'shallow' : tall < BOX_HEIGHT.least ? 'low' : undefined;
    if (none) { without?.(f, none); continue; }
    const up = runner.bottomUpMm / 10, yb = ys + up, into = grooveDepth(T) - GROOVE.play;
    if (applied) out.push(part('Box front', 'drawer-box', x0, x1, ys, ys + tall, face - T, face, 0, top, decor));
    out.push(part('Box side', 'drawer-box', x0, x0 + T, ys, ys + tall, zb + T, sideFront, 2, top, decor),
      part('Box side', 'drawer-box', x1 - T, x1, ys, ys + tall, zb + T, sideFront, 2, top, decor),
      part('Box back', 'drawer-box', x0, x1, ys + seat.lowerEdge(up), ys + tall, zb, zb + T, 0, top, decor),
      part('Box bottom', 'drawer-bottom', x0 + T - into, x1 - T + into, yb, yb + BOTTOM_THICKNESS, zb + T - reachInto(seat, T), sideFront + into, 0, '—', bottomDecor));
  }
  return out;
}

/** Designs saved before B72: their drawer bottom's stock is not saved, so it is picked as the design is read, the backing
 * family's first 6 mm stock among every known item (retired ones included, in catalog order), else the backing itself.
 * A stock a business adds or retires can move it; a design saved since keeps `drawerBottomDecorId`. */
export function legacyDrawerBottomStock(studioCtx: StudioContext, backing: string): string {
  return stockAt(studioCtx, backing, Math.round(BOTTOM_THICKNESS * 10), 'backing')?.id ?? backing;
}

const overlaps = (a: Board, b: Board, axes: readonly (0 | 1 | 2)[]) => axes.every(k => {
  const lo = [a.x0, a.y0, a.z0][k]!, hi = [a.x1, a.y1, a.z1][k]!, lo2 = [b.x0, b.y0, b.z0][k]!, hi2 = [b.x1, b.y1, b.z1][k]!;
  return Math.min(hi, hi2) - Math.max(lo, lo2) > .05;
});

/** Every drawer in a board list: each bottom, with the sides, back and front around it. */
export function drawerGroups(runner: RunnerGeometry, boards: readonly Board[]): DrawerBox[] {
  const out: DrawerBox[] = [], up = runner.bottomUpMm / 10;
  boards.forEach((bottom, i) => {
    if (bottom.name !== 'Box bottom') return;
    const find = (test: (b: Board) => boolean) => boards.findIndex(test);
    const sides = boards.map((b, k) => ({ b, k })).filter(({ b }) => b.name === 'Box side' && Math.abs(b.y0 + up - bottom.y0) < .01
      && b.z0 < bottom.z1 && b.z1 > bottom.z0 && b.x1 > bottom.x0 - 2 && b.x0 < bottom.x1 + 2).sort((p, q) => p.b.x0 - q.b.x0);
    // The back and a box front are as wide as the box: around the bottom, not in the next bay at the same height.
    const across = (b: Board) => b.x0 <= bottom.x0 + .01 && b.x1 >= bottom.x1 - .01 && b.x0 >= bottom.x0 - 5 && b.x1 <= bottom.x1 + 5;
    const back = find(b => b.name === 'Box back' && across(b) && Math.abs(b.y1 - sides[0]?.b.y1!) < .01 && b.z0 < bottom.z0 && b.z1 > bottom.z0);
    if (sides.length !== 2 || back < 0) return;
    const [l, r] = [sides[0]!, sides[1]!], z = l.b.z1;
    const box = find(b => b.name === 'Box front' && across(b) && Math.abs(b.z0 - z) < .01 && Math.abs(b.y0 - l.b.y0) < .01);
    const inner = find(b => (b.stock === 'front' || isTrayFront(b)) && Math.abs(b.z0 - z) < .01 && b.x0 <= l.b.x0 + .01 && b.x1 >= r.b.x1 - .01 && overlaps(b, l.b, [1]));
    const front = box >= 0 ? box : inner;
    if (front < 0) return;
    const applied = box >= 0 ? find(b => b.stock === 'front' && b.z0 >= boards[box]!.z1 - .01 && b.z0 <= boards[box]!.z1 + 1 && overlaps(b, l.b, [1])
      && b.x0 <= l.b.x0 + .01 && b.x1 >= r.b.x1 - .01) : -1;
    // An insert's dividers stand on the bottom, between the sides.
    const insert = boards.flatMap((b, k) => b.stock === 'insert' && b.x0 > l.b.x0 && b.x1 < r.b.x1 && b.y0 > l.b.y0 && b.y1 < l.b.y1 ? [k] : []);
    out.push({ front, applied: applied >= 0 ? applied : null, sides: [l.k, r.k], back, bottom: i, ...(insert.length ? { insert } : {}) });
  });
  return out;
}

/** Where the bottom runs into `board`: the overlap of the two, as the groove cut in `board`, as deep as grooveDepth (the
 * bottom stops the cut's play short of its floor), up from its lower side, where the bottom rests. */
function groove(boards: readonly Board[], board: number, bottom: Board, { kind, play, height }: BottomSeat['cut'] = GROOVE): Groove | null {
  const p = GROOVE.play, b = boards[board]!, room = { x0: bottom.x0 - p, x1: bottom.x1 + p, y0: bottom.y0, y1: bottom.y0 + height, z0: bottom.z0 - play, z1: bottom.z1 + p };
  const lo: Vec3 = [Math.max(b.x0, room.x0), Math.max(b.y0, room.y0), Math.max(b.z0, room.z0)];
  const hi: Vec3 = [Math.min(b.x1, room.x1), Math.min(b.y1, room.y1), Math.min(b.z1, room.z1)];
  return hi.every((v, k) => v - lo[k]! > 1e-6) ? { board, lo, hi, kind } : null;
}

/** How much board a hole along `axis` has to go through, centimetres. */
const through = (b: Board, axis: Hole['axis']): number => [b.x1 - b.x0, b.y1 - b.y0, b.z1 - b.z0][axis]!;

/**
 * The joints of every drawer box built by `method` (drawer-box-methods.ts), the grooves its bottom slides into, and what
 * holds it to its runners (the holes in it and its locks, as the runner's mounting has them: runner-geometry.ts). Fittings
 * say which step of building the drawer they belong to (`purpose`).
 */
export function drawerBoxJoints(runner: RunnerGeometry, boards: readonly Board[], method: string) {
  const holes: Hole[] = [], fittings: Fitting[] = [], grooves: Groove[] = [], drawers = drawerGroups(runner, boards), mounting = mountingOf(runner), join = BOX_CORNERS[method]!, seat = BOTTOM_SEATS[mounting.bottomSeat];
  for (const d of drawers) {
    const bottom = boards[d.bottom]!, back = boards[d.back]!, front = boards[d.front]!, [left, right] = d.sides.map(i => boards[i]!) as [Board, Board];
    for (const k of [d.front, ...d.sides, d.back]) { const g = groove(boards, k, bottom, k === d.back ? seat.cut : GROOVE); if (g) grooves.push(g); }
    // Where the back holds the bottom by screws: up through it, in the middle of the edge that reaches into the back.
    if (seat.screws) for (const x of seat.screws.places(left.x1, right.x0)) {
      const at: Vec3 = [x, bottom.y0, (bottom.z0 + back.z1) / 2], of = fittings.length, { size, throughMm, pilot } = seat.screws;
      fittings.push({ kind: 'screw', at, axis: 1, boards: [d.bottom, d.back], size, purpose: 'box-bottom' });
      holes.push({ board: d.bottom, kind: 'screw', at, axis: 1, sign: 1, d: throughMm, depth: 0, of },
        { board: d.back, kind: 'pilot', at: [x, bottom.y1, at[2]], axis: 1, sign: 1, d: pilot.dMm, depth: pilot.depthMm, of });
    }
    d.sides.forEach((s, n) => {
      const side = boards[s]!, corners = join({ side, back, left: n === 0, at: { side: s, front: d.front, back: d.back }, first: fittings.length });
      holes.push(...corners.holes);
      fittings.push(...corners.fittings);
      const hold = mounting.holds(runner, { side, back, bottom, front, left: n === 0 });
      // A board too thin to be bored so deep and keep enough behind it is drilled right through: what goes in goes as deep.
      for (const { on, ...hole } of hold.holes) holes.push({ board: d[on], ...hole, depth: hole.depth > through(boards[d[on]]!, hole.axis) * 10 - MIN_BEHIND ? 0 : hole.depth });
      for (const { on, kind, at, axis, ...rest } of hold.fittings) fittings.push({ kind, at, axis, boards: [d[on]], ...rest });
    });
  }
  return { holes, fittings, grooves, drawers };
}
