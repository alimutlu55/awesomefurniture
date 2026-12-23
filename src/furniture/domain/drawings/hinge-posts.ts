import { HINGE_ENTRY, PLATE_ENTRY } from '../../../catalogue/domain/hardware/hardware-registry';
import { frontHangsOn } from '../wardrobe/front-types';
import { hingeReaches } from '../wardrobe/hinges';
import type { Front } from './fronts';

/**
 * A door hangs from the upright beside its hinge edge (hinges.ts hingeReaches). Where a hinged front's hinge edge has no
 * upright within a hinge's reach (a blind corner's door hinged against its blind panel), a workshop sets a hinge post
 * there: a narrow upright screwed between the boards above and below it, as deep as the hinge plate reaches behind the
 * front edge, that the door's plates are screwed to (and the front beside it, half overlay, closes on). It is a carcass
 * board like any other, so Make joins it, drills it and lists it, and the 3D view draws it.
 *
 * Without it the door would have nothing to hang on, and a front with nothing to open on does not open
 * (make/front-mechanism.ts).
 */

/** The box of a board: the part of a cut board this rule reads. Centimetres, x from the piece's left face, z from its back. */
interface Box { readonly x0: number; readonly x1: number; readonly y0: number; readonly y1: number; readonly z0: number; readonly z1: number }
type Carcass = Box & { readonly stock: string; readonly note?: string | undefined };

const PLATE = PLATE_ENTRY.display.model3d.primitives[0]?.sizeMm ?? [42, 6, 42];
/** How deep a hinge post is: to the back of the hinge plate on its System 32 line. */
export const hingePostDepth = () => ((PLATE_ENTRY.rules.systemLineMm ?? 37) + PLATE[2]! / 2) / 10;

const thinX = (b: Box) => b.x1 - b.x0 < b.y1 - b.y0 && b.x1 - b.x0 < b.z1 - b.z0;
const thinY = (b: Box) => b.y1 - b.y0 < b.x1 - b.x0 && b.y1 - b.y0 < b.z1 - b.z0;
/** A board a hinge plate can be screwed to: an upright of the carcass, not part of a drawer's box. */
const upright = (b: Carcass) => b.stock === 'carcass' && b.note !== 'drawer box' && thinX(b);

/** Whether a hinge edge at `edgeX` on the `hinge` side of a front from `y0` to `y1` has an upright within reach. */
export function hasHingeUpright(boards: readonly Carcass[], edgeX: number, hinge: 'left' | 'right', y0: number, y1: number): boolean {
  return boards.some(b => upright(b) && b.y0 < y1 - 1 && b.y1 > y0 + 1
    && (hinge === 'left' ? b.x1 <= edgeX + 3 && hingeReaches(edgeX, b.x1, b.x1 - b.x0) : b.x0 >= edgeX - 3 && hingeReaches(edgeX, b.x0, b.x1 - b.x0)));
}

/**
 * The hinge posts a piece needs: one at the hinge edge of each front hung on cup hinges that has no upright within reach,
 * centred on that edge, `stock` thick, between the carcass boards above and below it at the front. `boards`: the piece's
 * carcass as cut so far; `d`: its depth (the carcass's front edge).
 */
export function hingePosts(fronts: readonly Front[], boards: readonly Carcass[], stock: number, d: number): Box[] {
  const out: Box[] = [];
  for (const f of fronts) {
    if (f.sliding || frontHangsOn(f.type, !!f.label) !== HINGE_ENTRY.key) continue;
    // A door that runs up to the top (y1 not finite) reaches as high as the carcass does.
    const hinge = f.hinge ?? 'left', edgeX = hinge === 'left' ? f.x0 : f.x1, y1 = Number.isFinite(f.y1) ? f.y1 : Math.max(f.y0 + 1, ...boards.map(b => b.y1));
    if (hasHingeUpright([...boards, ...out.map(b => ({ ...b, stock: 'carcass' }))], edgeX, hinge, f.y0, y1)) continue;
    const z0 = d - hingePostDepth(), mid = (f.y0 + y1) / 2;
    // Between the boards it is screwed to: the nearest across the front under the middle of the door and over it.
    const across = boards.filter(b => b.stock === 'carcass' && thinY(b) && b.x0 < edgeX && b.x1 > edgeX && b.z1 > z0 && b.z0 < d);
    const foot = Math.max(...across.filter(b => b.y1 <= mid).map(b => b.y1), f.y0);
    const top = Math.min(...across.filter(b => b.y0 >= mid).map(b => b.y0), y1);
    out.push({ x0: edgeX - stock / 2, x1: edgeX + stock / 2, y0: foot, y1: top, z0, z1: d });
  }
  return out;
}
