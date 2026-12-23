import type { ShapeTemplateId, WardrobeShape } from '../../design/domain/wardrobe/shape/outline';


/** A piece's width and place while its outline is dragged from an end (centimetres). */
export interface ShapeFrame { w: number; x: number; z: number }

/** The edits of a piece's outline that its panel and its handles ask for. What stands around the piece is known to the one who carries them out. */
export interface ShapeEdits {
    /** Replaces the outline with a template's. False when it cannot be done. */
    applyShapeTemplate(template: ShapeTemplateId): boolean;
    /** Puts an edited outline on. `refit` false is a live preview, which leaves the inside alone. */
    setShape(shape: WardrobeShape, recordHistory?: boolean, refit?: boolean, frame?: ShapeFrame): boolean;
    /** Why this outline cannot be, or null. */
    shapeEditProblem(shape: WardrobeShape, frame?: ShapeFrame): string | null;
    /** A front handle can use its clearance while the rear stays at its previous height. */
    frontShape(shape: WardrobeShape, original?: WardrobeShape): WardrobeShape;
    /** The rear raised with the front as far as the ceiling lets it. */
    growFrontShape(shape: WardrobeShape, original?: WardrobeShape, frame?: ShapeFrame): WardrobeShape;
}
