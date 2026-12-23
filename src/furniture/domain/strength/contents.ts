import type { Fitting } from '../boards/joinery';
import { FITTING_HARDWARE_KEYS } from '../../../catalogue/domain/hardware/fitting-hardware';
import type { Board } from '../boards/cabinet-boards';
import { createWardrobeGeometry } from '../geometry/wardrobe-geometry.js';
import type { DrawerBox } from '../boards/drawer-box';
import { seatHeight } from '../kitchen/kitchen-seats';
import { interiorFloorOf, wardrobePanelThickness } from '../wardrobe/carcass';
import { type FittingHardware, applianceKg, fitting, hasTrait } from '../../../design/domain/wardrobe/fittings';
import type { EditorDesign } from '../../../design/domain/wardrobe/editor-design';
import { setIn } from '../wardrobe/fitting-sets';
import { purposeDef } from '../../../design/domain/wardrobe/purposes';
import { type StorageLoad, lyingLoad, storedMass } from '../../../design/domain/wardrobe/storage-load';

import type { StudioContext } from '../../../catalogue/domain/studio-context';
/**
 * What is kept in a piece and what carries it: every fitting's contents (from its purpose's load in the registry), and
 * the boards, rail, pull-out or runners its weight rests on; and every appliance built into it, with its own weight
 * (fittings.ts `applianceKg`) on the board it stands on. Centimetres in the piece's frame (x from its left face,
 * y up from the floor, z from its back), kilograms. Pure: it reads the design, the board list and what Make built of
 * the piece (its drawer boxes, its pull-out frames), nothing else.
 *
 * How much is kept follows the room there is for it: a drawer holds what its box holds (its inside, as Make cuts it),
 * a shelf what stands between it and the board over it, a pull-out frame what its baskets hold (storage-load.ts), waste
 * bins their litres.
 */

/** A board's share of what stands on it. `fixed`: it is there for good (an appliance), not kept and taken out. */
export interface BoardShare { readonly board: number; readonly kg: number; readonly fixed?: boolean | undefined }

export type Carrier =
  /** Stands on boards: a shelf, the base, a cupboard's adjustable shelves. The shares are what each board carries; the
   * content's `kg` is more where part of it stands on no board of the list. */
  | { readonly kind: 'boards'; readonly shares: readonly BoardShare[] }
  /** Hangs from a rail fixed between two supports, `spanCm` between its ends. */
  | { readonly kind: 'rail'; readonly spanCm: number; readonly hardware: string | undefined }
  /** Hangs from a rail on a mechanism that brings it down (a pull-down rail), `spanCm` across. */
  | { readonly kind: 'lift'; readonly spanCm: number; readonly hardware: string | undefined }
  /** In a box on runners. `drawer` is its box in Make's `drawers`, where Make built one. */
  | { readonly kind: 'drawer'; readonly hardware: string | undefined; readonly drawer: number | undefined }
  /** On a frame or mechanism that pulls out on its own slides (a trouser rack, a basket, a cargo or corner pull-out).
   * `hardware` is the set that carries it; none where the registry has no set of that size (a larder-height frame). */
  | { readonly kind: 'pullout'; readonly hardware: string | undefined };

export interface Content {
  readonly bay: number;
  readonly item: number;
  readonly fitting: string;
  readonly purpose: string;
  readonly kg: number;
  /** An appliance: its own weight, there for good, not something kept in the piece. */
  readonly fixed?: boolean | undefined;
  readonly carried: Carrier;
  /** Where the fitting is, in the piece's frame. */
  readonly box: { readonly x0: number; readonly x1: number; readonly y0: number; readonly y1: number };
}

/** What Make built of the piece that says how much it holds: its drawer boxes and its fittings (a cargo frame's baskets). */
export interface Built {
  readonly drawers?: readonly DrawerBox[] | undefined;
  readonly fittings?: readonly Fitting[] | undefined;
}

/** A board lying across a space (shelf, base) rather than standing in it. */
export const lying = (b: Board) => !b.outline && b.y1 - b.y0 <= Math.min(b.x1 - b.x0, b.z1 - b.z0) + .01;
/** Boards that carry what stands on them. A top carries nothing kept inside; a drawer box carries its own contents. */
const carries = (b: Board) => (b.name === 'Shelf' || b.name === 'Base') && lying(b);

/** Within this of a fitting's bottom, a board's top face is what the fitting stands on. Centimetres. */
const SEAT = 2.5;
/** Where Make built no box (too tight a space), a drawer's inside is about this much narrower and shallower than its
 * opening (sides, back, front) and this much lower than its front. Centimetres. */
const DRAWER_INSET = { w: 5, d: 10, h: 7 } as const;
/** Baskets of a pull-out frame where Make set none out: two, as the frames sold for a base unit have. */
const FRAME_TIERS = 2;

type Box = Content['box'];
type CarrierKind = Carrier['kind'];

/** The hardware a fitting's contents rest on: the set named last (a cargo pull-out's frame, not the runners under it). */
function hardwareKeyOf(kind: string): string | undefined {
  const last = fitting(kind)?.hardware?.at(-1);
  return last ? FITTING_HARDWARE_KEYS[last] : undefined;
}

const RUNNERS: FittingHardware = 'runners';
/** What carries a fitting's contents, from what it is and what it is built with (fittings.ts). */
function carrierOf(kind: string): CarrierKind {
  if (hasTrait(kind, 'hanging')) return hasTrait(kind, 'fixedRail') ? 'rail' : 'lift';
  const built: readonly FittingHardware[] = fitting(kind)?.hardware ?? [];
  // A box on drawer runners and nothing else; a frame on runners of its own (a cargo pull-out) is a pull-out.
  if (built.length > 0 && built.every(h => h === RUNNERS)) return 'drawer';
  return hasTrait(kind, 'pullout') ? 'pullout' : 'boards';
}

const within = (box: Box, x: number, y: number) => x >= box.x0 - .5 && x <= box.x1 + .5 && y >= box.y0 - .5 && y <= box.y1 + .5;

/** The inside of a drawer box as Make cut it: between its sides, from its back to its front, over its bottom. */
function drawerInside(d: DrawerBox, boards: readonly Board[]): { areaM2: number; clearCm: number } | null {
  const [l, r] = [boards[d.sides[0]], boards[d.sides[1]]], back = boards[d.back], bottom = boards[d.bottom];
  if (!l || !r || !back || !bottom) return null;
  const across = Math.max(l.x0, r.x0) - Math.min(l.x1, r.x1), deep = Math.max(l.z1, r.z1) - back.z1;
  return { areaM2: Math.max(0, across) * Math.max(0, deep) / 1e4, clearCm: Math.max(0, l.y1 - bottom.y1) };
}

/** Where each bay starts, from the piece's left face, and how wide it is inside. Centimetres. */
export function bayExtents(studioCtx: StudioContext, design: EditorDesign): { x0: number; x1: number }[] {
  const editing = { ...design, sel: 0, item: -1, divider: -1, space: null }, widths: number[] = createWardrobeGeometry(studioCtx, () => editing).widths();
  const stock = wardrobePanelThickness(studioCtx, design);
  let x = stock;
  return widths.map(w => { const bay = { x0: x, x1: x + w }; x += w + stock; return bay; });
}

/** The bay a point `x` across the piece is in (from 0 on the left), or -1 when it is on no bay (a side, a partition). */
export const bayAt = (studioCtx: StudioContext, design: EditorDesign, x: number) => bayExtents(studioCtx, design).findIndex(b => x >= b.x0 - .01 && x <= b.x1 + .01);

/**
 * Everything kept in `design`, fitting by fitting, with what carries it. `boards` is the piece's board list; `built` is
 * what Make made of it (without it, drawers and pull-outs are sized from their openings).
 */
export function piecesContents(studioCtx: StudioContext, design: EditorDesign, boards: readonly Board[], built: Built = {}): Content[] {
  if (!design.secs?.length) return [];
  const editing = { ...design, sel: 0, item: -1, divider: -1, space: null }, geometry = createWardrobeGeometry(studioCtx, () => editing);
  const widths: number[] = geometry.widths(), out: Content[] = [], stock = wardrobePanelThickness(studioCtx, design), floor = interiorFloorOf(studioCtx, design);
  const drawers = built.drawers ?? [], frames = (built.fittings ?? []).flatMap(f => f.cargo && f.kind === 'support' ? [{ at: f.at, cargo: f.cargo }] : []);
  const mass = (load: StorageLoad, areaM2: number, metres: number, clearCm: number) => storedMass(load, areaM2, metres, clearCm);
  // Bays start after the left side and each partition, as cabinetBoards lays them.
  let bayL = stock;
  widths.forEach((sw, i) => {
    const items = design.secs[i] ?? [];
    geometry.computeLayout(i).forEach((pos: { y0: number; y1: number; off: number; w: number }, j: number) => {
      const it = items[j];
      if (!it) return;
      const purpose = it.purpose ?? fitting(it.k)?.purpose ?? 'free';
      const box: Box = { x0: bayL + pos.off, x1: bayL + pos.off + pos.w, y0: pos.y0, y1: pos.y1 }, base = { bay: i, item: j, fitting: it.k, purpose, box };
      if (hasTrait(it.k, 'appliance')) {
        // An appliance weighs what it weighs, whatever its space is for. One that stands in the unit rests on the board
        // under it (the base, or its own fixed shelf: kitchen-seats.ts); one in the worktop or hung in a wall unit is
        // carried by the piece as a whole.
        const kg = applianceKg(it.k, pos.y1 - pos.y0);
        if (kg <= 0) return;
        const stands = pos.y0 + seatHeight(it.k, pos.y0, floor, stock);
        const under = hasTrait(it.k, 'seated') ? boards.findIndex(b => carries(b) && Math.abs(b.y1 - stands) < .05 && Math.min(b.x1, box.x1) - Math.max(b.x0, box.x0) > 5) : -1;
        out.push({ ...base, kg, fixed: true, carried: { kind: 'boards', shares: under >= 0 ? [{ board: under, kg, fixed: true }] : [] } });
        return;
      }
      const said = purposeDef(purpose)?.load;
      if (!said) return;
      const carrier = carrierOf(it.k), hardware = hardwareKeyOf(it.k), high = pos.y1 - pos.y0;
      if (carrier === 'rail' || carrier === 'lift') {
        out.push({ ...base, kg: storedMass(said, pos.w * design.d / 1e4, pos.w / 100), carried: { kind: carrier, spanCm: pos.w, hardware } });
        return;
      }
      // Off a rail, what hangs by the metre lies folded (storage-load.ts lyingLoad): on a shelf, in a drawer, in a
      // basket. A rack things hang on (a trouser pull-out: a pull-out that is no box) keeps the figure by the metre.
      const load = carrier === 'pullout' && !hasTrait(it.k, 'drawerBox') ? said : lyingLoad(said);
      if (carrier === 'drawer') {
        const drawer = drawers.findIndex(d => { const f = boards[d.applied ?? d.front]; return !!f && within(box, (f.x0 + f.x1) / 2, (f.y0 + f.y1) / 2); });
        const inside = (drawer >= 0 ? drawerInside(drawers[drawer]!, boards) : null)
          ?? { areaM2: Math.max(0, pos.w - DRAWER_INSET.w) * Math.max(0, design.d - DRAWER_INSET.d) / 1e4, clearCm: Math.max(0, high - DRAWER_INSET.h) };
        out.push({ ...base, kg: mass(load, inside.areaM2, pos.w / 100, inside.clearCm), carried: { kind: 'drawer', hardware, drawer: drawer >= 0 ? drawer : undefined } });
        return;
      }
      if (carrier === 'pullout') {
        const set = setIn(studioCtx, design, it, pos.w, high);
        if (set) {
          // Bins full to their rims: their litres, as the load's own layer would hold them.
          const deep = 'kgPerM2' in load && load.stackCm ? load.stackCm : 100, m3 = set.set.binsL.flat().reduce((sum, l) => sum + l, 0) / 1000;
          out.push({ ...base, kg: storedMass(load, m3 / (deep / 100), 0, deep), carried: { kind: 'pullout', hardware } });
          return;
        }
        const frame = frames.find(f => within(box, f.at[0], f.at[1]))?.cargo;
        if (frame) {
          // What its baskets hold, one layer each (things stand in a basket, they are not stacked); a frame at larder
          // height is not the set the registry rates.
          const kg = frame.baskets.reduce((s, b) => s + storedMass(load, (b.base.x1 - b.base.x0) * (b.base.z1 - b.base.z0) / 1e4, (b.base.x1 - b.base.x0) / 100), 0);
          out.push({ ...base, kg, carried: { kind: 'pullout', hardware: frame.isTall ? undefined : hardware } });
          return;
        }
        // Another set: one level over its footprint, or a frame Make did not set out as the frames sold for a base unit.
        const framed = hardware === FITTING_HARDWARE_KEYS.cargoMechanism;
        const area = Math.max(0, pos.w - DRAWER_INSET.w) * Math.max(0, design.d - DRAWER_INSET.d) / 1e4;
        const kg = framed ? FRAME_TIERS * storedMass(load, area, pos.w / 100) : mass(load, area, pos.w / 100, high);
        out.push({ ...base, kg, carried: { kind: 'pullout', hardware } });
        return;
      }
      const shares: BoardShare[] = [];
      // The room over a level `y` between x0 and x1: up to the next board lying over it, or the top of the fitting's space.
      const roomOver = (y: number, x0: number, x1: number) =>
        boards.reduce((top, q) => lying(q) && q.y0 >= y - .01 && q.y0 < top && Math.min(q.x1, x1) - Math.max(q.x0, x0) > 5 ? q.y0 : top, pos.y1) - y;
      let seated = false, deep = 0;
      boards.forEach((b, k) => {
        if (!carries(b) || b.y1 < pos.y0 - SEAT || b.y1 > pos.y1 - SEAT) return;
        const x0 = Math.max(b.x0, box.x0), x1 = Math.min(b.x1, box.x1), across = x1 - x0;
        if (across < 5) return;
        seated ||= b.y1 <= pos.y0 + SEAT;
        deep = Math.max(deep, b.z1 - b.z0);
        shares.push({ board: k, kg: mass(load, across * (b.z1 - b.z0) / 1e4, across / 100, roomOver(b.y1, x0, x1)) });
      });
      // What stands on the floor of its space where no board of the list is under it (a kitchen fitting over the fitting
      // below): kept and weighed, with no board to check.
      const loose = seated ? 0 : mass(load, pos.w * (deep || design.d) / 1e4, pos.w / 100, roomOver(pos.y0, box.x0, box.x1));
      out.push({ ...base, kg: loose + shares.reduce((s, q) => s + q.kg, 0), carried: { kind: 'boards', shares } });
    });
    bayL += sw + stock;
  });
  return out;
}
