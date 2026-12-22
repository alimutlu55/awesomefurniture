import { skirtingNotchOf, type SkirtingCutDesign } from '../wardrobe/skirting-cut';
import type { Board, MountedBoard } from './cabinet-boards';

/**
 * The uprights of a piece cut round the skirting board behind it (wardrobe/skirting-cut.ts): each side, and each partition
 * that runs down beside a bay open to the floor, has its bottom back corner cut out. It is a step in the board's side
 * profile (`sideOutline`), so the cutting list, the shop sheet, Make, the workshop's files and the 3D view all cut it.
 */

const FLOOR = .05, mm = (cm: number) => Math.round(cm * 100) / 10;

export function skirtingNotched(design: SkirtingCutDesign, boards: readonly MountedBoard[]): readonly MountedBoard[] {
  const notch = skirtingNotchOf(design);
  return notch ? boards.map(b => (b.role === 'side' || b.role === 'partition') && b.y0 < FLOOR && b.z0 < notch.depth ? notched(b, notch) : b) : boards;
}

function notched(b: MountedBoard, { height, depth }: { readonly height: number; readonly depth: number }): MountedBoard {
  const [, front, over, rear] = b.sideOutline ?? [{ x: b.z0, y: b.y0 }, { x: b.z1, y: b.y0 }, { x: b.z1, y: b.y1 }, { x: b.z0, y: b.y1 }];
  const cut = { height: height - b.y0, depth: depth - b.z0 }, note = `notched ${mm(cut.height)} × ${mm(cut.depth)} mm at the bottom back corner, round the skirting`;
  return { ...b, notch: cut, note: b.note ? `${b.note}; ${note}` : note,
    sideOutline: [{ x: depth, y: b.y0 }, front!, over!, rear!, { x: b.z0, y: height }, { x: depth, y: height }] };
}

/** Where the notch of a board is in the piece's frame: up to `y` from the floor, in to `z` from the back; none: nowhere. */
export const notchCorner = (b: Board): { readonly y: number; readonly z: number } | undefined => b.notch && { y: b.y0 + b.notch.height, z: b.z0 + b.notch.depth };
