import { isRegularShape, minimumShapeHeight, type ShapedDesign } from './shape/wardrobe-shape';

/** The lowest a fitted or already short wardrobe can be resized to, in centimetres. */
export const MIN_FITTED_HEIGHT = 60;

/** A fitted or already short wardrobe can be adjusted below the normal freestanding minimum. */
export function resizeHeightMinimum(design: ShapedDesign): number {
    const shape = design.shape;
    if (shape && (!isRegularShape(shape) || shape.template === 'room' || design.h < 180)) {
        return Math.max(MIN_FITTED_HEIGHT, Math.ceil(minimumShapeHeight(shape)));
    }
    return design.h < 180 ? MIN_FITTED_HEIGHT : 180;
}
