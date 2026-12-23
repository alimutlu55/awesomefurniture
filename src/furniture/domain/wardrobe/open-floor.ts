import { fitting, hasTrait } from '../../../design/domain/wardrobe/fittings';

/**
 * A bay open to the floor: a knee space (kneehole) between two pedestals, a cloakroom bay for boots. It has no floor
 * board: the base stops at the uprights either side of it, those uprights run down as the piece's sides do, and a plinth
 * stops there too. The top and the back run on over it: the back is what keeps the piece square (a desk's modesty panel).
 *
 * The design says which bays are open (`openFloors`); absent: every bay has its floor board, as in every design saved
 * before. Whether one can be is open-floor-rules.ts. This reads no geometry, so the boards (cabinet-boards.ts), the
 * methods' parts (method-parts.ts) and Sketch all read it.
 */

export interface OpenFloorDesign { readonly n: number; readonly openFloors?: readonly number[] | undefined }

/** How far over the room's floor the back of an open bay starts, centimetres: feet go under it, and a skirting board
 * passes. EN 527-1 (work tables and desks) asks 120 mm clear for the feet 60 to 80 cm in from the front edge, which is
 * where a 60 cm deep desk has its back. */
export const FOOT_ROOM_CM = 12;

/** The bays open to the floor, by their place from the left. */
export const openFloorsOf = (design: OpenFloorDesign): ReadonlySet<number> => new Set((design.openFloors ?? []).filter(i => i >= 0 && i < design.n));

/** Whether a fitting at the foot of a bay needs the floor board: it stands on it, or what it holds does. Free space needs
 * nothing, and a rail hangs from the uprights. */
export const needsFloorBoard = (kind: string): boolean => fitting(kind)?.nature !== 'space' && !hasTrait(kind, 'hanging');

/** Neighbouring bays alike in having a floor board, left to right: first and last bay of each. */
export interface BayGroup { readonly from: number; readonly to: number; readonly open: boolean }
export function bayGroups(design: OpenFloorDesign): BayGroup[] {
  const open = openFloorsOf(design), out: BayGroup[] = [];
  for (let i = 0; i < design.n; i++) {
    const last = out.at(-1);
    if (last && last.open === open.has(i)) out[out.length - 1] = { ...last, to: i };
    else out.push({ from: i, to: i, open: open.has(i) });
  }
  return out;
}

/** Where a piece has a floor board, between the uprights that end each stretch: its whole inside, or either side of a bay
 * open to the floor. `lines` are its partitions' centre lines (split-boards.ts), `stock` its boards' thickness. */
export function floorRuns(design: OpenFloorDesign & { readonly w: number }, lines: readonly number[], stock: number): { readonly x0: number; readonly x1: number }[] {
  return bayGroups(design).filter(g => !g.open).map(g => ({ x0: g.from ? lines[g.from - 1]! + stock / 2 : stock, x1: g.to < design.n - 1 ? lines[g.to]! - stock / 2 : design.w - stock }));
}

/** The saved setting for these bays of `n`: in order, once each; nothing when none is open, as an old design has it. */
const settingOf = (n: number, bays: Iterable<number>): number[] | undefined => {
  const open = [...new Set(bays)].filter(i => i >= 0 && i < n).sort((a, b) => a - b);
  return open.length ? open : undefined;
};
/** `design` with these bays open to the floor, and only these. */
export function withOpenFloors<D extends OpenFloorDesign>(design: D, bays: Iterable<number>): D {
  const { openFloors: _was, ...rest } = design, openFloors = settingOf(design.n, bays);
  return (openFloors ? { ...rest, openFloors } : rest) as D;
}

/** Sets it on a live design: one with no bay open keeps no setting, as an old design has it. */
export function setOpenFloors(design: { openFloors?: number[] | undefined }, bays: number[] | undefined): void {
  if (bays?.length) design.openFloors = bays; else delete design.openFloors;
}

/** The setting once bay `bay` is split by a partition: both halves are as it was. */
export const openFloorsSplit = (design: OpenFloorDesign, bay: number): number[] | undefined =>
  settingOf(design.n + 1, [...openFloorsOf(design)].flatMap(i => i < bay ? [i] : i > bay ? [i + 1] : [i, i + 1]));
/** The setting once bay `bay` and the next are one: open where both were; with a floor board where one of them had it, for
 * what stands on it. */
export function openFloorsJoined(design: OpenFloorDesign, bay: number): number[] | undefined {
  const open = openFloorsOf(design);
  return settingOf(design.n - 1, [...open].flatMap(i => i < bay ? [i] : i > bay + 1 ? [i - 1] : open.has(bay) && open.has(bay + 1) ? [bay] : []));
}
