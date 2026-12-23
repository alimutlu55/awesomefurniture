import { constructionOf } from './saved-construction';
import { type Construction } from '../../../design/domain/make/make-construction';

/**
 * The carcass methods' own values as the boards read them, kept apart from their parameter entries
 * (carcass-parameters.ts) so the board code loads before the parameter registry.
 */

/** A common kitchen carcass rail: 100 mm deep, front and rear. */
export const TOP_RAIL_DEPTH_MM = 100;

/** The piece's top rail depth, cm: its own, else the platform's. */
export const topRailDepthCm = (design: { construction?: Partial<Construction> | undefined }): number =>
  (constructionOf(design).topRailDepthMm ?? TOP_RAIL_DEPTH_MM) / 10;
