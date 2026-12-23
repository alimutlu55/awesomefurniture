/**
 * A solid: a part of a piece as the space it takes up, in the piece's own frame (x from its left face, y up from the
 * floor, z from its back). Centimetres. What the fit proof (fit-proof.ts) checks and what the 3D view draws are the same
 * solids, so nothing can be drawn that was not checked.
 */
export interface Box {
  readonly x0: number; readonly x1: number;
  readonly y0: number; readonly y1: number;
  readonly z0: number; readonly z1: number;
}
export interface Solid extends Box { readonly name: string }

/** What a fitting is made of besides the boards Make cuts for it: what stays on the carcass, and what comes out. */
export interface BodySolids {
  readonly still: readonly Solid[];
  readonly moving: readonly Solid[];
  /** How far what moves comes out. Cm; 0 for a body that stays. */
  readonly travel: number;
}

/** A box by its middle and size. */
export const solidAt = (name: string, w: number, h: number, d: number, x: number, y: number, z: number): Solid =>
  ({ name, x0: x - w / 2, x1: x + w / 2, y0: y - h / 2, y1: y + h / 2, z0: z - d / 2, z1: z + d / 2 });

/** How far two boxes stand in each other: the least of their overlaps along the three axes; 0 or less when they are clear. */
export const boxDepth = (a: Box, b: Box) => Math.min(
  Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0),
  Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0),
  Math.min(a.z1, b.z1) - Math.max(a.z0, b.z0),
);
