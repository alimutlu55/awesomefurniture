import type { WardrobeShape } from '../../../../design/domain/wardrobe/shape/outline';
import { savedTop, type TopDesign } from '../top-values';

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
