import type { ShapeCorners } from './piece-corners';

/** What a piece's own top brings to its shape. */
export interface ShapeTop {
  /** The top board's own thickness, cm (top-values.ts), set by `resolveShape`, never saved in the shape; absent: the
   * carcass's. Every reader of the ceiling follows it. */
  topStock?: number | undefined;
}

/** Built-in wardrobe skeletons share one model: an x-monotone outer top profile
 * over the full cabinet width. Every template, sloped or stepped, is data in this
 * model; geometry, validation and rendering never branch on the template name.
 * Centimetres; x is measured from the left outer face, y is outer height from the floor. */
/** 'room': fitted under a room's ceiling by the editor (studio-fit.ts), never chosen from the templates. */
export const SHAPE_TEMPLATE_IDS = ['regular', 'sloped', 'stepped', 'under-stairs', 'alcove', 'attic', 'window', 'custom', 'room'] as const;

export type ShapeTemplateId = typeof SHAPE_TEMPLATE_IDS[number];

export interface ShapePoint {
  x: number;
  y: number;
  /** A step pair (two points sharing x) can follow a section partition. */
  partition?: number | undefined;
}

export interface WardrobeShape extends ShapeTop {
  template: ShapeTemplateId;
  top: ShapePoint[];
  /** Rear heights at the same profile points; omitted when front and rear match. */
  back?: number[] | undefined;
  /** The corners the design rounds (piece-corners.ts), set by `resolveShape`, never saved in the shape; absent: square. */
  corners?: ShapeCorners | undefined;
}
