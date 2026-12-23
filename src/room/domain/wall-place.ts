import { type Studio, wallFace, wallLine } from '../../design/domain/studio/studio';

/** Where something stands on the floor plan: its middle, its turn (degrees), and its size across and deep. Centimetres. */
export interface Footing { readonly x: number; readonly z: number; readonly angle: number; readonly w: number; readonly d: number }

export const r1 = (v: number) => Math.round(v * 10) / 10;
/** A built part's edge: to a tenth of a millimetre, as it is cut. */
export const r2 = (v: number) => Math.round(v * 100) / 100;
/** An angle as a piece's turn is given: more than -180, up to 180. */
export const turned = (angle: number) => { const a = r1(((angle % 360) + 540) % 360 - 180); return a === -180 ? 180 : a; };
/** A wall by the number an action names it by: its id without the letter. */
export const wallNumber = (id: string): number | string => Number(id.replace(/^w/, '')) || id;

/** The wall a piece stands flush and square against, and where along it: on its front face, or on its back (`side`),
 * where `from` is measured from that face's left end as someone facing it sees it. `under`: the cabinet a sink or hob
 * stands on, whose wall is its wall: it stands in the middle of the worktop, not against the wall. */
export function placeOnWall(studio: Studio | undefined, c: Footing, under: Footing = c): { against: number | string | null; from: number | null; side?: 'back' } {
  for (const w of studio?.walls ?? []) {
    const line = wallLine(studio!, w);
    if (!line) continue;
    const turn = ((c.angle - line.angle) % 360 + 360) % 360, a = c.angle * Math.PI / 180;
    const bx = c.x - Math.sin(a) * c.d / 2 - line.a.x, bz = c.z - Math.cos(a) * c.d / 2 - line.a.z;
    const along = bx * line.ux + bz * line.uz;
    const across = (under.x - Math.sin(a) * under.d / 2 - line.a.x) * line.nx + (under.z - Math.cos(a) * under.d / 2 - line.a.z) * line.nz;
    for (const side of ['front', 'back'] as const) {
      const face = wallFace(studio!, w, side), back = side === 'back';
      const square = back ? Math.abs(turn - 180) < .5 : turn < .5 || turn > 359.5, flush = Math.abs(across - (back ? -1 : 1) * w.thickness / 2) < 2;
      if (!face || !square || !flush || along < face.start - 1 || along > face.end + 1) continue;
      return { against: wallNumber(w.id), from: r1(back ? face.end - along - c.w / 2 : along - c.w / 2 - face.start), ...(back ? { side } : {}) };
    }
  }
  return { against: null, from: null };
}
