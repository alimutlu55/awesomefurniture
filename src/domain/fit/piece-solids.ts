import type { Board } from '../drawings/cabinet-boards';
import type { Motion } from '../make/front-motions';
import type { MakePiece } from '../make/make-parts';
import { pieceRunner } from '../hardware/piece-runner';
import { runnerSideGap } from '../wardrobe/drawer-runners';
import { hingeFixedBox } from '../wardrobe/hinge-kinematics';
import { EDGE_LIP_CM, handleExtent, handleOfFitting, handleOnEdge } from '../wardrobe/handles';
import { isTrayFront } from '../wardrobe/shoe-tray';
import { fittingSolids } from './fitting-solids';
import type { Solid } from './solid';

import type { StudioContext } from '../catalog/studio-context';
/**
 * Everything solid in a piece, from one place: the boards Make cuts, the hinges and runners it hangs them on, and the body
 * of every fitting (fitting-bodies.ts). Each solid says what it travels with (`motion`, null when it stays).
 */
export interface PieceSolid extends Solid {
  /** What it moves with when the piece is opened; solids with the same motion are one thing, built as one. */
  readonly motion: Motion | null;
  /** The board it is, by its place in the piece's board list. */
  readonly board?: number;
  readonly cut?: Board;
  /** A hinge's plate and arm, with the door it carries. */
  readonly hinges?: number;
  /** A runner member screwed to the carcass: it needs a board against it. */
  readonly fixed?: true;
  /** The fitting it belongs to: its bay and place in it. */
  readonly item?: string;
  /** A handle's: the front it is fitted to, by its place in the piece's board list. */
  readonly on?: number;
}

/** The runner members of every drawer box: one screwed to the upright, in the gap beside the box. */
function runners(studioCtx: StudioContext, mp: MakePiece): PieceSolid[] {
  const runner = pieceRunner(studioCtx, mp.piece.design), under = runner.underMm / 10, up = (runner.railMm + 2 - runner.underMm) / 10;
  return mp.drawers.flatMap(d => d.sides.map((s, n) => {
    const side = mp.boards[s]!, room = runnerSideGap(runner, side.x1 - side.x0), gap = room * .2, x0 = n === 0 ? side.x0 - room : side.x1 + gap;
    return { name: 'Drawer runner', motion: null, x0, x1: x0 + room - gap, y0: side.y0 - under, y1: side.y0 + up, z0: mp.boards[d.back]!.z0, z1: side.z1 - .3 };
  }));
}

/** Every handle, on the front it is fitted to: upright on a door, level on a drawer or along a flap's edge. */
function handles(studioCtx: StudioContext, mp: MakePiece): PieceSolid[] {
  return mp.fittings.flatMap((f, n): PieceSolid[] => {
    const host = f.kind === 'handle' ? f.boards[0] : undefined, b = host === undefined ? undefined : mp.boards[host];
    if (host === undefined || !b) return [];
    const screws = mp.holes.filter(h => h.of === n).map(h => h.at[1]), motion = mp.opens[host] ?? null;
    const upright = screws.length > 1 ? Math.max(...screws) - Math.min(...screws) > 1 : motion?.kind === 'swing' || b.stock === 'door' && motion?.kind !== 'tilt';
    const handle = handleOfFitting(studioCtx, f), { along, across, proud } = handleExtent(handle, upright ? b.y1 - b.y0 : b.x1 - b.x0);
    // Edge pulls mount by their lip. The grip extends inward over the board, away from the adjacent front.
    const inset = handleOnEdge(handle.kind) ? (across - EDGE_LIP_CM) / 2 : 0;
    const x = f.at[0] + (upright ? Math.sign(b.x0 + b.x1 - 2 * f.at[0]) * inset : 0);
    const y = f.at[1] + (upright ? 0 : Math.sign(b.y0 + b.y1 - 2 * f.at[1]) * inset), z = f.at[2];
    const w = (upright ? across : along) / 2, h = (upright ? along : across) / 2;
    return [{ name: 'Handle', motion, item: 'handle of ' + host, on: host, x0: x - w, x1: x + w, y0: y - h, y1: y + h, z0: z, z1: z + proud }];
  });
}

/** Every fitting's own parts, each with the front that carries it. */
function bodies(studioCtx: StudioContext, mp: MakePiece): PieceSolid[] {
  return (mp.piece.fixture ? [] : fittingSolids(studioCtx, mp.piece.design, mp.boards)).flatMap(({ item, opening: o, body }): PieceSolid[] => {
    const x = (o.x0 + o.x1) / 2, y = (o.y0 + o.y1) / 2, low = o.y0 + 2;
    // The front cut for it carries it; without one (a basket behind a wardrobe's doors) it comes out on its own runners.
    const carries = mp.boards.findIndex((b, k) => (b.stock === 'front' || isTrayFront(b)) && mp.opens[k]?.kind === 'slide' && b.x0 < x && b.x1 > x && (b.y0 < y && b.y1 > y || b.y0 < low && b.y1 > low));
    const motion: Motion | null = mp.opens[carries] ?? (body.travel > 0 ? { kind: 'slide', by: body.travel } : null);
    return [...body.still.map(s => ({ ...s, motion: null, item, ...(body.moving.length ? { fixed: true as const } : {}) })), ...body.moving.map(s => ({ ...s, motion, item }))];
  });
}

/** The piece's solids: its boards, its hinges, its runners and its fittings' bodies. */
export function pieceSolids(studioCtx: StudioContext, mp: MakePiece): PieceSolid[] {
  return [
    ...mp.boards.map((b, i): PieceSolid => ({ name: b.name, x0: b.x0, x1: b.x1, y0: b.y0, y1: b.y1, z0: b.z0, z1: b.z1, motion: mp.opens[i] ?? null, board: i, cut: b })),
    ...mp.fittings.flatMap((f): PieceSolid[] => {
      const door = f.boards[0], m = f.kind === 'hinge' && door !== undefined ? mp.opens[door] : null;
      return m?.kind === 'swing' && m.hinge ? [{ name: 'Hinge', motion: null, hinges: door!, ...hingeFixedBox(m.hinge, m.dir, f.at[1]) }] : [];
    }),
    ...handles(studioCtx, mp), ...runners(studioCtx, mp), ...bodies(studioCtx, mp),
  ];
}
