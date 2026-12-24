import { suits, type FittingKind } from '../../design/domain/wardrobe/fittings';
import { pickerPreview } from '../../room/presentation/picker-preview';
import { kitchenFittingArt } from './kitchen-art';
import { productArt } from './product-art.js';

/** The picture of a fitting, or of what is added like one (a divider, a thing kept on a shelf): its photo, else its
 * drawing; one only for kitchen units as its front. */
export const fittingPicture = (key: string): string => pickerPreview(key, () => suits(key as FittingKind, 'wardrobe') ? productArt(key) : kitchenFittingArt(key as FittingKind));
