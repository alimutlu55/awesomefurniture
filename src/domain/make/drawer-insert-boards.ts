import type { StudioContext } from '../catalog/studio-context';
import type { Board, MountedBoard } from '../drawings/cabinet-boards';
import { bandingFromCode } from '../factory/part-edges';
import { runnerGeometry, runnerProduct } from '../hardware/piece-runner';
import { INSERT_BOARD } from '../materials/decor-library';
import { INSERT_FIT, drawerInsert, insertDividers, insertGrid, type DrawerInsertDef, type DrawerInside } from '../wardrobe/drawer-inserts';
import type { EditorDesign } from '../wardrobe/editor-design';
import { drawerGroups, type DrawerBox } from './drawer-box';

/**
 * A drawer's insert as boards (wardrobe/drawer-inserts.ts says what it is and how it is set out): loose dividers standing on
 * the bottom of the drawer's own box, slotted where they cross. Centimetres in the piece's frame.
 */

/** The room inside a drawer's box, as it is cut: between its sides, from its back to its front, and from its bottom to the
 * top of its sides. */
export interface BoxInside { readonly x0: number; readonly x1: number; readonly y0: number; readonly y1: number; readonly z0: number; readonly z1: number }
export function boxInside(boards: readonly Board[], { sides, back, bottom }: Pick<DrawerBox, 'sides' | 'back' | 'bottom'>): BoxInside {
  const [l, r] = sides.map(i => boards[i]!) as [Board, Board];
  return { x0: Math.min(l.x1, r.x1), x1: Math.max(l.x0, r.x0), y0: boards[bottom]!.y1, y1: l.y1, z0: boards[back]!.z1, z1: Math.max(l.z1, r.z1) };
}
export const insideMm = ({ x0, x1, y0, y1, z0, z1 }: BoxInside): DrawerInside => ({ wide: (x1 - x0) * 10, deep: (z1 - z0) * 10, high: (y1 - y0) * 10 });

/** What an insert's dividers are called in the parts, by the way they run: short, so that the parts list shows how many. */
const NAMES = { across: 'Insert, across', deep: 'Insert, in depth' } as const;

/** An insert's dividers standing in a drawer's box, in the frame the box is given in: what Make cuts and the editor draws.
 * None where the box is too small for it. */
export function gridBoards(def: DrawerInsertDef, inside: BoxInside): MountedBoard[] {
  const fit = insertGrid(def, insideMm(inside));
  if (!fit.ok) return [];
  const { grid } = fit, x = inside.x0 + INSERT_FIT.sideMm / 10, y = inside.y0, z = inside.z0 + INSERT_FIT.backMm / 10, thick = INSERT_BOARD.thicknessMm, high = grid.high / 10;
  return insertDividers(grid).map(({ runs, at, length, slots }): MountedBoard => {
    const across = runs === 'across', [x0, x1, z0, z1] = (across ? [0, length, at, at + thick] : [at, at + thick, 0, length]).map((mm, i) => mm / 10 + (i < 2 ? x : z)) as [number, number, number, number];
    return {
      name: NAMES[runs], role: 'drawer-insert', stock: 'insert', decorId: INSERT_BOARD.id, x0, x1, y0: y, y1: y + high, z0, z1,
      cut: { length: length / 10, width: high, thickness: thick / 10 }, edges: '—', banding: bandingFromCode('—', 0, INSERT_BOARD.id),
      note: 'loose in the drawer, slots square', clipped: 'drawer-inserts',
      machining: slots.map(({ from, to, bottom, top }) => {
        const run = [from / 10, to / 10] as const, [a0, a1] = across ? run.map(v => v + x) as [number, number] : [x0, x1], low = y + bottom / 10, up = y + top / 10;
        return { kind: 'slot' as const, outline: [{ x: a0, y: low }, { x: a1, y: low }, { x: a1, y: up }, { x: a0, y: up }], z0: across ? z0 : z + run[0], z1: across ? z1 : z + run[1] };
      }),
    };
  });
}

/** The dividers of every insert in the piece's drawers, for `boards`, its boards with its drawer boxes. None where a drawer has
 * no box or is too small for its insert: an edit takes that one out and says so (projects/insert-settling.ts). */
export function insertBoards(studioCtx: StudioContext, design: EditorDesign, boards: readonly Board[]): MountedBoard[] {
  if (!boards.some(b => b.insert)) return [];
  return drawerGroups(runnerGeometry(runnerProduct(studioCtx, design)), boards).flatMap(d => {
    const def = drawerInsert(boards[d.applied ?? d.front]!.insert);
    return def ? gridBoards(def, boxInside(boards, d)) : [];
  });
}
