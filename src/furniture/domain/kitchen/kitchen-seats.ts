import { fitting, hasTrait } from '../../../design/domain/wardrobe/fittings';
import { interiorFloorOf, wardrobePanelThickness } from '../wardrobe/carcass';
import type { EditorDesign, EditorItem } from '../../../design/domain/wardrobe/editor-design';
import { cargoMount, isTallCargo } from './cargo-sizes';

import type { StudioContext } from '../../../catalogue/domain/studio-context';
/**
 * The board a kitchen fitting stands on. A cupboard, an open shelf, an oven, a microwave: what is kept in it, or the
 * appliance itself, stands on a board (the `seated` trait). At the bottom of a unit that board is the unit's base. Over
 * another fitting it is a fixed shelf of the fitting's own: the lowest board thickness of its space, between the sides
 * like the base, so the space left for the appliance or for what is kept starts on top of it. A drawer, a basket or a
 * pull-out frame runs on the sides and takes none.
 *
 * One rule for the drawings (cabinetBoards, so Make, the engine and the cutting list), the appliance allocations and
 * the 3D view. Centimetres from the floor.
 */

/** Whether a fitting of `kind` whose space starts at `y0` takes a fixed shelf of its own: it stands on a board and
 * `floor`, the top face of the unit's base, is not under it. */
// A use of an open room (folded clothes, boxes, shoes: the `opening` trait) put in a kitchen unit stands on a board too, as
// its own bottom board does in a wardrobe (D4).
export const takesSeat = (kind: string | undefined, y0: number, floor: number): boolean => (hasTrait(kind, 'seated') || hasTrait(kind, 'opening')) && y0 > floor + .01;

/** How much of a fitting's space its own fixed shelf takes: the board's thickness, or nothing. */
export const seatHeight = (kind: string | undefined, y0: number, floor: number, thickness: number): number => takesSeat(kind, y0, floor) ? thickness : 0;

/** Whether a fitting is a pull-out frame (a cargo or a pantry pull-out): its front and baskets ride on the cargo mechanism. */
export const onCargoFrame = (kind: string | undefined): boolean => !!fitting(kind)?.hardware?.includes('cargoMechanism');
/** A pull-out frame's room in its unit, and the fixed boards it brings for its runners. */
export interface PulloutRoom { readonly y0: number; readonly y1: number; readonly boards: readonly { readonly y0: number; readonly y1: number }[] }
/** The room of the pull-out `j` of a bay, from the bay's fittings as laid out (`lay`): what stands over it is read there. */
export function pulloutRoomIn(items: readonly Pick<EditorItem, 'k' | 'h' | 'cargoMount'>[], lay: readonly { readonly y0: number; readonly off: number; readonly w: number }[], j: number,
  faces: { readonly floor: number; readonly ceiling: number; readonly stock: number }): PulloutRoom {
  const it = items[j]!, at = lay[j]!, over = lay.findIndex((q, k) => k !== j && Math.abs(q.y0 - at.y0 - it.h) < .01 && q.off < at.off + at.w - .01 && q.off + q.w > at.off + .01);
  return pulloutRoom(it, at, over < 0 ? undefined : { k: items[over]!.k, y0: lay[over]!.y0 }, faces);
}
/** The same room in a design, from its bay `i` as laid out: what the frame is built to, and how many baskets it takes. */
export function pulloutRoomOf(studioCtx: StudioContext, design: EditorDesign, i: number, j: number, lay: Parameters<typeof pulloutRoomIn>[1]): PulloutRoom {
  const stock = wardrobePanelThickness(studioCtx, design);
  return pulloutRoomIn(design.secs[i]!, lay, j, { floor: interiorFloorOf(studioCtx, design), ceiling: design.h - stock, stock });
}
/**
 * The room a pull-out frame stands in. Its runners are screwed to a board: a wide frame's to the one under it, a tall
 * frame's guide to the one over it. Where the unit has none there (it stands over another fitting; nothing but open room
 * is over it) the frame brings a fixed board of its own, taken from its height. `at` is its space, `above` the fitting
 * over it; `floor` and `ceiling` are the faces of the unit's base and top.
 */
export function pulloutRoom(it: Pick<EditorItem, 'k' | 'h' | 'cargoMount'>, at: { readonly y0: number; readonly w: number }, above: { readonly k: string; readonly y0: number } | undefined,
  { floor, ceiling, stock }: { readonly floor: number; readonly ceiling: number; readonly stock: number }): PulloutRoom {
  const y0 = at.y0, y1 = y0 + it.h;
  if (!onCargoFrame(it.k)) return { y0, y1, boards: [] };
  const under = y0 > floor + .01 && cargoMount(at.w, it.cargoMount) === 'bottom' ? stock : 0;
  const held = y1 > ceiling - .01 || !!above && Math.abs(above.y0 - y1) < .01 && takesSeat(above.k, above.y0, floor);
  const over = isTallCargo(it.h) && !held ? stock : 0;
  return { y0: y0 + under, y1: y1 - over, boards: [...under ? [{ y0, y1: y0 + under }] : [], ...over ? [{ y0: y1 - over, y1 }] : []] };
}
