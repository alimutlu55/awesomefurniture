import { savedTop, type TopDesign } from '../top-values';
import type { WardrobeShape } from './wardrobe-shape';

/** What a piece's own top brings to its shape. */
export interface ShapeTop {
  /** The top board's own thickness, cm (top-values.ts), set by `resolveShape`, never saved in the shape; absent: the
   * carcass's. Every reader of the ceiling follows it. */
  topStock?: number | undefined;
}

/** A shape as its piece's top board makes it: with the board's own thickness, where the piece has one. */
export function toppedShape(design: TopDesign, shape: WardrobeShape): WardrobeShape {
  const mm = savedTop(design, 'topThicknessMm');
  if (mm !== undefined) return { ...shape, topStock: mm / 10 };
  if (shape.topStock === undefined) return shape;
  const { topStock: _stock, ...own } = shape;
  return own;
}
/** A shape as a design saves it: without what its piece brings to it (`resolveShape`). */
export function savedShape(shape: WardrobeShape): WardrobeShape {
  const { corners: _corners, topStock: _stock, ...own } = shape;
  return structuredClone(own);
}
