import type { Group, Material } from 'three';
import type { CargoPullout } from '../../domain/kitchen/cargo-pullout';
import { cargoTravel } from '../../domain/make/front-motions';
import type { BoxBuilder } from './frame-geometry';
import { travelling } from './drawer-slide';

/** A box in the cargo geometry's frame (x across the cabinet group, y up, z from the back), drawn in centimetres. */
type Box3 = { readonly x0: number; readonly x1: number; readonly y0: number; readonly y1: number; readonly z0: number; readonly z1: number };

/** A runner member's thickness across its face: the profile screwed to the carcass and the one that rides in it. */
const MEMBER = .9;

/**
 * A pull-out frame on its runners (a cargo pull-out, a larder pull-out), as Make sets it out (make-hardware.ts): each runner
 * is a cabinet member screwed to the carcass, which stays, and a moving member under the frame, which travels with it, the
 * frame, its baskets and its front fixings. Narrow ones run on the side panel they are mounted to, at the lower and upper
 * slide; wider ones on the base, a tall one under the top as well. Returns the travelling group (DRAWER_SLIDE, travel
 * `cargoTravel`) that the front and its pull go on, so the editor opens it on its runners.
 *
 * `cx`, `sw`: the bay's centre and clear width; `inside`: its floor and ceiling; `back`: the face of the front's back.
 */
export function cargoPullout3d(parent: Group, box: BoxBuilder, geo: CargoPullout, at: {
  readonly cx: number; readonly sw: number; readonly d: number; readonly inside: { readonly bottom: number; readonly top: number }; readonly back: number;
}, materials: { readonly steel: Material; readonly solid: Material }): Group {
  const { cx, sw, d, inside, back } = at, { steel } = materials, slide = travelling(parent, cargoTravel(geo));
  const draw = (b: Box3, on: Group, material = steel) =>
    box(b.x1 - b.x0, b.y1 - b.y0, b.z1 - b.z0, (b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2, (b.z0 + b.z1) / 2 - d / 2, material, on);
  for (const u of geo.frame.uprights) draw(u, slide);
  for (const c of geo.frame.crossbars) draw(c, slide);

  // The runners: what stays screwed to the carcass, and what rides out with the frame.
  const levels = [geo.runners.bottom, ...(geo.runners.top ? [geo.runners.top] : [])];
  if (geo.mount !== 'bottom') {
    // On the side panel's inner face, at each slide.
    const s = geo.mount === 'right' ? -1 : 1, face = cx - s * sw / 2;
    for (const r of levels) {
      const lo = face + s * MEMBER, hi = lo + s * MEMBER, high = (r.y1 - r.y0) * .8, mid = (r.y0 + r.y1) / 2;
      draw({ x0: Math.min(face, lo), x1: Math.max(face, lo), y0: r.y0, y1: r.y1, z0: r.z0, z1: r.z1 }, parent);
      draw({ x0: Math.min(lo, hi), x1: Math.max(lo, hi), y0: mid - high / 2, y1: mid + high / 2, z0: r.z0, z1: r.z1 }, slide);
    }
  } else levels.forEach((r, k) => {
    // On the base, and a tall one's upper runner under the top; the moving member is the runner the frame stands in.
    draw(r, slide);
    const upper = k > 0;
    if (!upper) draw({ ...r, y0: Math.min(inside.bottom, r.y0 - MEMBER), y1: r.y0 }, parent);
    else if (geo.isTall) draw({ ...r, y0: r.y1, y1: Math.max(inside.top, r.y1 + MEMBER) }, parent);
  });

  for (const b of geo.baskets) {
    const bw = b.base.x1 - b.base.x0, bd = b.base.z1 - b.base.z0, bz = (b.base.z0 + b.base.z1) / 2 - d / 2;
    box(bw, b.base.y1 - b.base.y0, bd, (b.base.x0 + b.base.x1) / 2, (b.base.y0 + b.base.y1) / 2, bz, geo.basketStyle === 'solid' ? materials.solid : steel, slide);
    const rw = b.rail.x1 - b.rail.x0, rd = b.rail.z1 - b.rail.z0, ry = b.rail.y1;
    for (const [y, t] of [[ry, .3], [b.y + 1.8, .2]] as const) {
      box(rw, t, t, cx, y, bz + bd / 2, steel, slide);
      box(rw, t, t, cx, y, bz - bd / 2, steel, slide);
      box(t, t, rd, cx - rw / 2, y, bz, steel, slide);
      box(t, t, rd, cx + rw / 2, y, bz, steel, slide);
    }
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) box(.25, b.railHeight, .25, cx + sx * (rw / 2 - .15), b.y + b.railHeight / 2, bz + sz * (bd / 2 - .15), steel, slide);
    // Clip-on transverse wire separator.
    const sepZ = (b.separator.z0 + b.separator.z1) / 2 - d / 2;
    box(rw, .25, .25, cx, b.separator.y1 - .15, sepZ, steel, slide);
    box(rw - .6, .2, .2, cx, b.separator.y0 + .6, sepZ, steel, slide);
  }
  // The front fixing brackets that hold the front on the frame.
  for (const brk of geo.brackets) box(Math.min(brk.width, sw - 1), brk.height, 1.2, cx, brk.y, back - .6, steel, slide);
  return slide;
}
