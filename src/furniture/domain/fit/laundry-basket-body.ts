import { SET_SLIDES } from '../../../catalogue/domain/hardware/pullout-hardware';
import { drawerExtension, drawerTravel } from '../wardrobe/drawer-runners';
import { type BodySolids, type Solid, solidAt } from './solid';

/** It comes on slides of its own, whatever runners the piece's drawers have: each this wide. */
const SIDE = SET_SLIDES.sideMm / 10;

/**
 * A bought-in wire hamper in a kitchen unit, between the faces `x0`..`x1` its runners are screwed to and from `floor`,
 * `height` high: the cabinet profiles stay, while the cradle and the wire cage come out with the front by the distance
 * used in Make. The cage is the room its wires take; the 3D view draws them inside it (laundry-basket-3d.ts).
 * `depth` is the piece's, `rear` the face of its back.
 */
export function laundryBasketBody({ x0, x1, floor, height, depth, rear }: {
  readonly x0: number; readonly x1: number; readonly floor: number; readonly height: number; readonly depth: number; readonly rear: number;
}): BodySolids {
  const length = drawerExtension(SET_SLIDES, depth, rear), z = depth - length / 2, cx = (x0 + x1) / 2;
  const w = x1 - x0 - 2 * SIDE, bottom = floor + 3, top = floor + height - 2;
  const sides = (make: (sign: 1 | -1, edge: number) => Solid) => ([-1, 1] as const).map(sign => make(sign, cx + sign * w / 2));
  return {
    still: sides((sign, edge) => solidAt('Basket runner', SIDE, 2.6, length, edge + sign * SIDE / 2, floor + 1.6, z)),
    moving: [
      ...sides((sign, edge) => solidAt('Basket cradle', 1.6, 2.6, length, edge - sign * .8, floor + 1.7, z)),
      ...sides((sign, edge) => solidAt('Basket cradle', 2, top - bottom, .6, edge - sign, (top + bottom) / 2, depth - .3)),
      { name: 'Basket', x0: cx - w / 2, x1: cx + w / 2, y0: bottom - .33, y1: top + .33, z0: z - length / 2, z1: z + length / 2 },
    ],
    travel: drawerTravel(SET_SLIDES, length),
  };
}
