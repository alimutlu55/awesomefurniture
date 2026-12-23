import type { Box3D, CargoPullout } from '../kitchen/cargo-pullout';
import { cargoTravel } from '../../../catalogue/domain/make/cargo-travel';
import type { BodySolids, Solid } from './solid';

const named = (name: string) => (b: Box3D): Solid => ({ name, x0: b.x0, x1: b.x1, y0: b.y0, y1: b.y1, z0: b.z0, z1: b.z1 });

/** The wires a basket is bent from, cm: its rails stand on their own line, half a wire either side. */
const WIRE = .3;

/**
 * A pull-out frame on its runners as solids: the runner members screwed to the carcass stay; the members that ride in
 * them, the frame, its baskets and its front fixings come out with the front. `x0`..`x1` is the clear opening, `back` the
 * face of the front's back.
 */
export function cargoBody(geo: CargoPullout, { x0, x1, back }: { readonly x0: number; readonly x1: number; readonly back: number }): BodySolids {
  const cx = (x0 + x1) / 2;
  return {
    still: geo.runners.still.map(named('Pull-out runner')),
    moving: [
      ...geo.runners.moving.map(named('Pull-out runner')),
      ...[...geo.frame.uprights, ...geo.frame.crossbars].map(named('Pull-out frame')),
      // Each basket as the room its floor and its wires take.
      ...geo.baskets.map(b => named('Basket')({ x0: Math.min(b.base.x0, b.rail.x0 - WIRE / 2), x1: Math.max(b.base.x1, b.rail.x1 + WIRE / 2),
        y0: b.base.y0, y1: b.rail.y1 + WIRE / 2, z0: b.base.z0 - WIRE / 2, z1: b.base.z1 + WIRE / 2 })),
      ...geo.brackets.map(b => {
        const w = Math.min(b.width, x1 - x0 - 1);
        return named('Front bracket')({ x0: cx - w / 2, x1: cx + w / 2, y0: b.y - b.height / 2, y1: b.y + b.height / 2, z0: back - 1.2, z1: back });
      }),
    ],
    travel: cargoTravel(geo),
  };
}
