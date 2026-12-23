import { decorOf } from '../../../furniture/domain/boards/board-decor';
import type { PlacedPiece } from '../../../furniture/domain/placed-piece';
import type { StudioContext } from '../../../catalogue/domain/studio-context';
import type { MountedBoard } from '../../../furniture/domain/boards/cabinet-boards';
import { uncoveredHeights } from '../../../layout/domain/kitchen/end-panels';
import { gapsAround } from '../../../room/domain/scene-gaps';
import type { Studio } from '../../../design/domain/studio/studio';
import { wallStripsOf } from '../../../furniture/domain/wardrobe/wall-strips';
import { r1 } from '../../../room/domain/wall-place';

/**
 * The sides of a piece that are seen: nothing stands against them, from which height to which, and the finish they show.
 * A panel on the piece's own side is part of that side: it is seen, and shows its own finish.
 */
export type EndSide = 'left' | 'right';
export interface OpenEnd { /** Off the room's floor, cm. */ readonly up: readonly (readonly [number, number])[]; readonly finish: string }
export type OpenEnds = Readonly<Partial<Record<EndSide, OpenEnd>>>;
const SIDES = [['left', -1], ['right', 1]] as const;
/** A wall this near a side covers it, cm. */
const AGAINST = 1;

/** The heights of each side that nothing covers, off the floor. */
export function openHeights(studioCtx: StudioContext, piece: PlacedPiece, all: readonly PlacedPiece[], studio?: Studio): Readonly<Partial<Record<EndSide, OpenEnd['up']>>> {
  if (piece.fixture) return {};
  const pose = (p: PlacedPiece) => ({ id: p.id, x: p.x, y: p.y, z: p.z, angle: p.angle, state: p.design });
  const box = pose(piece), others = all.filter(p => p.id !== piece.id && !p.fixture && p.attachedTo !== piece.id).map(pose);
  const body = { id: piece.id, x: piece.x, y: piece.y, z: piece.z, angle: piece.angle, w: piece.design.w, d: piece.design.d, h: piece.design.h };
  const pane = (side: EndSide) => all.filter(p => p.attachedTo === piece.id && p.mark.endsWith(side === 'left' ? 'L' : 'R')).reduce((w, p) => w + p.design.w, 0);
  const strips = wallStripsOf(piece.design);
  return Object.fromEntries(SIDES.flatMap(([side, sign]) => {
    // A filler strip closes the gap to the wall: the side behind it is not seen.
    if (strips[side] !== undefined) return [];
    const wall = gapsAround(body, [], studio, [side])[0];
    if (wall?.target === 'wall' && wall.distance - pane(side) <= AGAINST) return [];
    // What stands against the panel on this side stands against the side.
    const up = uncoveredHeights(studioCtx, box, others, sign, pane(side) + .05).map(([from, to]) => [r1(from), r1(to)] as const);
    return up.length ? [[side, up]] : [];
  }));
}

/** The same with the finish each shows: its side's board, or the panel on it. */
export function openEnds(studioCtx: StudioContext, piece: PlacedPiece, all: readonly PlacedPiece[], boards: readonly MountedBoard[], studio?: Studio): OpenEnds {
  const heights = openHeights(studioCtx, piece, all, studio), sides = boards.filter(b => b.role === 'side'), from = sides.length ? sides : boards;
  const board = (side: EndSide) => from.reduce<MountedBoard | undefined>((best, b) => !best || (side === 'left' ? b.x0 < best.x0 : b.x1 > best.x1) ? b : best, undefined);
  return Object.fromEntries(SIDES.flatMap(([side]) => { const up = heights[side], shown = board(side); return up && shown ? [[side, { up, finish: decorOf(studioCtx, shown, piece.design) }]] : []; }));
}
