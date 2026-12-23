import { SET_SLIDES } from '../../../catalogue/domain/hardware/pullout-hardware';
import type { SetSizeGeometry } from '../../../catalogue/domain/hardware/hardware-types';
import { type BodySolids, type Solid, solidAt } from './solid';

/** Its runners are its own, whatever the piece's drawers run on: each this wide. */
const SIDE = SET_SLIDES.sideMm / 10;
/** How the 3D view and the fit proof draw a set whose maker gives only its outside, its depth and its litres: what keeps
 * its bins clear of the floor and of the lid over them, the lid's own depth, and the frame round them. Not a maker's sizes. */
const DRAWN = { floor: 2.6, lid: 1.2, under: 2, rail: 1.6, gap: .6 } as const;
/** A bin is drawn this much larger than its litres (its walls, its tapered sides) and up to this much higher than wide. */
const WALLS = 1.1, SLENDER = 1.3;

/** How far a set comes out, cm: its own depth, so what it carries stands clear of the cabinet. */
export const setTravel = (set: SetSizeGeometry): number => set.depthMm / 10;

/** One bin of `litres` standing up to `most` high: its height, and the floor it takes. */
function binSize(litres: number, most: number) {
  const high = Math.min(most, SLENDER * Math.cbrt(litres * 1000));
  return { high, area: litres * 1000 * WALLS / high };
}

/**
 * Waste bins on their pull-out frame, in an opening between the faces `x0`..`x1` its runners are screwed to and from
 * `floor`: the runners and the steel lid over the bins stay in the cabinet (the lid: to
 * confirm with a workshop, no maker's page says), the frame and the bins come out with the front.
 * It comes all the way out, by its own depth (soft-close runners with over-travel, as the makers sell it). `depth` is the
 * piece's front edge. The frame's fixings take up what its opening differs by
 * within the widths it is made for (`set.insideMm`), and no more: in any other its runners stand off the sides or in them.
 */
export function wasteBinsBody(set: SetSizeGeometry, { x0, x1, floor, depth }: {
  readonly x0: number; readonly x1: number; readonly floor: number; readonly depth: number;
}): BodySolids {
  const across = Math.max(set.insideMm.min / 10, Math.min(set.insideMm.max / 10, x1 - x0)), cx = (x0 + x1) / 2, deep = set.depthMm / 10, top = floor + set.heightMm / 10;
  const w = across - 2 * SIDE, back = depth - deep;
  const bottom = floor + DRAWN.floor, most = top - DRAWN.lid - DRAWN.under - bottom;
  const sides = (make: (sign: 1 | -1, edge: number) => Solid) => ([-1, 1] as const).map(sign => make(sign, cx + sign * w / 2));
  const bar = (y: number, z: number) => solidAt('Bin frame', w, .8, .8, cx, y, z);
  const rim = bottom + most * .72;
  return {
    still: [
      ...sides((sign, edge) => solidAt('Bin frame runner', SIDE, 2.6, deep, edge + sign * SIDE / 2, floor + 1.6, depth - deep / 2)),
      { name: 'Lid over the bins', x0: cx - across / 2, x1: cx + across / 2, y0: top - DRAWN.lid, y1: top, z0: back, z1: depth - 2 },
    ],
    moving: [
      ...sides((sign, edge) => solidAt('Bin frame', DRAWN.rail / 2, 2.6, deep, edge - sign * DRAWN.rail / 4, floor + 1.6, depth - deep / 2)),
      ...sides((sign, edge) => solidAt('Bin frame', DRAWN.rail, most * .72 + 1, .6, edge - sign * DRAWN.rail / 2, (bottom + rim - 1) / 2, depth - .3)),
      ...sides((sign, edge) => solidAt('Bin frame', DRAWN.rail / 2, 1.2, deep, edge - sign * DRAWN.rail / 4, rim, depth - deep / 2)),
      bar(floor + 1.2, depth - .5), bar(floor + 1.2, back + .5), bar(rim, back + .5),
      ...bins(set, { x0: cx - w / 2 + DRAWN.rail, x1: cx + w / 2 - DRAWN.rail, bottom, most, z0: back + 1.2, z1: depth - 1.2 }),
    ],
    travel: setTravel(set),
  };
}

/** The bins in the frame: columns across it as wide as what stands in them needs, each column's from its front. */
function bins(set: SetSizeGeometry, room: { readonly x0: number; readonly x1: number; readonly bottom: number; readonly most: number; readonly z0: number; readonly z1: number }): Solid[] {
  const columns = set.binsL.map(column => column.map(litres => ({ litres, ...binSize(litres, room.most) })));
  const floorOf = (column: typeof columns[number]) => column.reduce((sum, bin) => sum + bin.area, 0), all = columns.reduce((sum, c) => sum + floorOf(c), 0);
  const free = room.x1 - room.x0 - DRAWN.gap * (columns.length - 1), out: Solid[] = [];
  let x = room.x0;
  for (const column of columns) {
    const wide = free * floorOf(column) / all, need = floorOf(column) / wide, has = room.z1 - room.z0 - DRAWN.gap * (column.length - 1), share = Math.min(1, has / need);
    let z = room.z1;
    for (const bin of column) {
      const deep = bin.area / wide * share, lid = bin.litres === set.liddedL ? 1 : 0, at = { x0: x, x1: x + wide, z0: z - deep, z1: z };
      out.push({ name: 'Bin', ...at, y0: room.bottom, y1: room.bottom + bin.high - lid });
      if (lid) out.push({ name: 'Bin lid', ...at, y0: room.bottom + bin.high - lid, y1: room.bottom + bin.high });
      z -= deep + DRAWN.gap;
    }
    x += wide + DRAWN.gap;
  }
  return out;
}
