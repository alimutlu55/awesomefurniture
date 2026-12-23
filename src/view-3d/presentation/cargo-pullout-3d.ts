import type { Group, Material } from 'three';
import { cargoBody } from '../../furniture/domain/fit/cargo-body';
import type { Box } from '../../furniture/domain/fit/solid';
import type { CargoPullout } from '../../furniture/domain/kitchen/cargo-pullout';
import type { BoxBuilder } from './frame-geometry';
import { travelling } from './drawer-slide';

/**
 * A pull-out frame on its runners (a cargo pull-out, a larder pull-out), drawn from the body the fit proof checks
 * (furniture/domain/fit/cargo-body.ts): what stays on the carcass, and what travels with the front; its baskets as the wires they
 * are bent from, inside the room the body gives each. Returns the travelling group (DRAWER_SLIDE) that the front and its
 * pull go on, so the editor opens it on its runners.
 *
 * `cx`, `sw`: the bay's centre and clear width; `back`: the face of the front's back.
 */
export function cargoPullout3d(parent: Group, box: BoxBuilder, geo: CargoPullout, at: {
  readonly cx: number; readonly sw: number; readonly d: number; readonly back: number;
}, materials: { readonly steel: Material; readonly solid: Material }): Group {
  const { cx, sw, d, back } = at, { steel } = materials;
  const body = cargoBody(geo, { x0: cx - sw / 2, x1: cx + sw / 2, back: back + d / 2 }), slide = travelling(parent, body.travel);
  const draw = (b: Box, on: Group) =>
    box(b.x1 - b.x0, b.y1 - b.y0, b.z1 - b.z0, (b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2, (b.z0 + b.z1) / 2 - d / 2, steel, on);
  for (const s of body.still) draw(s, parent);
  for (const s of body.moving) if (s.name !== 'Basket') draw(s, slide);

  for (const b of geo.baskets) {
    const bw = b.base.x1 - b.base.x0, bd = b.base.z1 - b.base.z0, bx = (b.base.x0 + b.base.x1) / 2, bz = (b.base.z0 + b.base.z1) / 2 - d / 2;
    box(bw, b.base.y1 - b.base.y0, bd, bx, (b.base.y0 + b.base.y1) / 2, bz, geo.basketStyle === 'solid' ? materials.solid : steel, slide);
    const rw = b.rail.x1 - b.rail.x0, rd = b.base.z1 - b.base.z0, ry = b.rail.y1;
    for (const [y, t] of [[ry, .3], [b.y + 1.8, .2]] as const) {
      box(rw, t, t, bx, y, bz + bd / 2, steel, slide);
      box(rw, t, t, bx, y, bz - bd / 2, steel, slide);
      box(t, t, rd, bx - rw / 2, y, bz, steel, slide);
      box(t, t, rd, bx + rw / 2, y, bz, steel, slide);
    }
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) box(.25, b.railHeight, .25, bx + sx * (rw / 2 - .15), b.y + b.railHeight / 2, bz + sz * (bd / 2 - .15), steel, slide);
    // Clip-on transverse wire separator.
    const sepZ = (b.separator.z0 + b.separator.z1) / 2 - d / 2;
    box(rw, .25, .25, bx, b.separator.y1 - .15, sepZ, steel, slide);
    box(rw - .6, .2, .2, bx, b.separator.y0 + .6, sepZ, steel, slide);
  }
  return slide;
}
