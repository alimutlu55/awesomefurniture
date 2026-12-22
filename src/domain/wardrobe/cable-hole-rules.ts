import { cabinetBoards, type Board, type MountedBoard } from '../drawings/cabinet-boards';
import { fittingsShowFronts } from '../furniture/furniture';
import { CABLE_GROMMET_ENTRY } from '../hardware/cable-hardware';
import type { HardwareVariantSpec } from '../hardware/hardware-types';
import { pieceVariant } from '../hardware/piece-variants';
import { interiorOf, type InteriorBay } from '../interior/interior';
import { boreMaterial } from '../make/bore-material';
import type { Hole } from '../make/make-joints';
import { backFaceOf } from './back-values';
import type { CableHole } from './cable-hole';
import type { EditorDesign } from './editor-design';
import { fitting, hasTrait } from './fittings';
import { railDropOf, railRadius } from './interior-values';
import { FOOT_ROOM_CM, openFloorsOf } from './open-floor';
import { sectionOrigins } from './shape/wardrobe-shape';

import type { StudioContext } from '../catalog/studio-context';
/**
 * Where a section's cable hole stands (cable-hole.ts) and what is in its way, as a workshop would bore it. On the middle of
 * the section, with board left all round it (the grommet's `edgeInsetMm`):
 *   - in the top, as near its back edge as that board allows, so the cable goes down behind what stands on the piece;
 *   - in the back, over the section's floor board, or over whatever stands there first where that covers it.
 * Behind the hole a cable and its plug need as much room as the hole is wide.
 *
 * Two kinds of reason, as with a section open to the floor (open-floor-rules.ts): the board that would take it is not there
 * or not flat or not wide enough (`missing`: the choice is not offered), or something in the section stands behind the hole
 * (`blocked`: offered, and refused with the reason, so the person moves the thing first). A reason is a clause that follows a
 * colon. Whether its bore meets a joint's is asked of Make (make/cable-grommets.ts), which sets both out.
 */
export interface CablePlace {
  /** The board it is in, by its place in the piece's boards. */
  readonly board: number;
  /** Its mouth: on the top's upper face, or on the back's face inside the section. Centimetres. */
  readonly at: Hole['at'];
  readonly axis: Hole['axis'];
  /** The hole, across. Millimetres. */
  readonly d: number;
}
export type CableAnswer = { readonly place: CablePlace } | { readonly missing: string } | { readonly blocked: string };

/** What a section has that no cable passes: over the bay's inside, heights from the piece's bottom. Centimetres. */
interface InTheWay { readonly x0: number; readonly x1: number; readonly y0: number; readonly y1: number; readonly what: string }

/** The grommet the piece uses, and its hole. Millimetres. */
export const cableBore = (studioCtx: StudioContext, design: EditorDesign): number => pieceVariant(studioCtx, design, CABLE_GROMMET_ENTRY).boreMm ?? CABLE_GROMMET_ENTRY.sizesMm[0]!;
/** The grommets the business offers, each with its hole across. Millimetres. */
export const grommetSizes = (studioCtx: StudioContext): readonly { readonly id: string; readonly boreMm: number }[] =>
  studioCtx.offered(CABLE_GROMMET_ENTRY.collection!.key as 'cable-grommets').map(({ id, item }) => ({ id, boreMm: (item as HardwareVariantSpec).boreMm! }));
/** Whether the business offers a grommet at all: without one no hole is made. */
export const offersGrommets = (studioCtx: StudioContext): boolean => grommetSizes(studioCtx).length > 0;

/** The shelves, uprights, drawers and rails of a section. The board that closes a drawer or a pull-out is said as the
 * drawer. A rail is its bar alone: what hangs from it lets a cable by, and a bar from side to side is half the piece away
 * from the top's back edge and from the back. */
function inTheWay(design: EditorDesign, bay: InteriorBay): InTheWay[] {
  const items = design.secs[bay.index] ?? [], hangs = (item: number) => hasTrait(items[item]!.k, 'hanging'), name = (item: number) => fitting(items[item]!.k)!.name.toLowerCase();
  return [
    ...bay.boards.map(b => ({ ...b, what: 'item' in b.owner && !hangs(b.owner.item) && !hasTrait(items[b.owner.item]!.k, 'opening') ? name(b.owner.item) : 'shelf' })),
    ...bay.uprights.map(b => ({ ...b, what: 'divider' })),
    ...bay.products.flatMap(p => {
      if (!hangs(p.item)) return [{ ...p, what: name(p.item) }];
      const y = p.y1 - railDropOf(design), x = (p.x0 + p.x1) / 2, r = railRadius();
      return items[p.item]!.front ? [{ x0: x - r, x1: x + r, y0: y - r, y1: y + r, what: 'rail' }] : [];
    }),
  ];
}
const meet = (a: Omit<InTheWay, 'what'>, b: Omit<InTheWay, 'what'>) => a.x0 < b.x1 - .01 && b.x0 < a.x1 - .01 && a.y0 < b.y1 - .01 && b.y0 < a.y1 - .01;

/** Whether `hole`, with `clear` millimetres round it, lies in the board. */
const inBoard = (board: Board, { at, axis }: Pick<Hole, 'at' | 'axis'>, across: number) =>
  !boreMaterial(board, { board: 0, kind: 'cable', at, axis, sign: -1, d: across, depth: 0 }).length;

/** Where the hole stands in the piece as it is, or why it cannot. */
export function cablePlace(studioCtx: StudioContext, design: EditorDesign, hole: CableHole, boards: readonly MountedBoard[] = cabinetBoards(studioCtx, design)): CableAnswer {
  if (fittingsShowFronts(design)) return { missing: 'only wardrobes and storage pieces take one' };
  const bay = interiorOf(studioCtx, design)[hole.bay];
  if (!bay) return { missing: 'the section is no longer there' };
  const d = cableBore(studioCtx, design), round = CABLE_GROMMET_ENTRY.rules.edgeInsetMm!, across = d + 2 * round, half = across / 20;
  if (bay.width * 10 < across - 1e-6) return { missing: 'it is too narrow' };
  const left = sectionOrigins(studioCtx, design)[hole.bay]!, x = Math.round((left + bay.width / 2) * 10) / 10, things = inTheWay(design, bay);
  const band = { x0: x - left - half, x1: x - left + half }, over = (b: Board) => b.x0 <= x && b.x1 >= x;
  if (hole.in === 'top') {
    const board = boards.findIndex(b => b.role === 'top' && over(b)), top = boards[board];
    if (!top || top.outline || top.sideOutline || top.form) return { missing: top ? 'the top is not flat there' : 'there is no top there' };
    const z = top.z0 + Math.max(round / 10, backFaceOf(studioCtx, design)) + d / 20, at = [x, top.y1, z] as const;
    if (!inBoard(top, { at, axis: 1 }, across)) return { missing: 'there is too little board round it' };
    const under = { ...band, y0: top.y0 - d / 10, y1: top.y0 }, met = things.find(t => meet(t, under));
    return met ? { blocked: `its ${met.what} is right under it` } : { place: { board, at, axis: 1, d } };
  }
  const board = boards.findIndex(b => b.role === 'back' && over(b)), back = boards[board];
  if (!back) return { missing: 'there is no back there' };
  const floor = openFloorsOf(design).has(hole.bay) ? FOOT_ROOM_CM : Math.max(back.y0, ...boards.filter(b => b.role === 'base' && over(b)).map(b => b.y1));
  // From the floor board up, over each thing in the way in turn, to the first place with board all round it.
  const starts = [floor, ...things.map(t => t.y1).filter(y => y > floor)].sort((a, b) => a - b);
  const answer = (y0: number) => ({ at: [x, y0 + half, back.z1] as const, free: !things.some(t => meet(t, { ...band, y0, y1: y0 + 2 * half })) });
  const fits = starts.map(answer).filter(({ at }) => inBoard(back, { at, axis: 2 }, across));
  if (!fits.length) return { missing: 'the back is not high enough there' };
  const free = fits.find(f => f.free);
  if (free) return { place: { board, at: free.at, axis: 2, d } };
  const met = things.filter(t => meet(t, { ...band, y0: floor, y1: back.y1 })).sort((a, b) => a.y0 - b.y0);
  return { blocked: `its ${(met.find(t => t.what !== 'shelf') ?? met[0]!).what} is in front of it` };
}

/** Whether the choice of a hole there is offered: the business offers a grommet and the piece has the board for it. */
export const offersCableHole = (studioCtx: StudioContext, design: EditorDesign, hole: CableHole): boolean =>
  offersGrommets(studioCtx) && !('missing' in cablePlace(studioCtx, design, hole));
