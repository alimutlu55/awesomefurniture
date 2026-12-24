import type { ShapeTemplateId } from '../../design/domain/wardrobe/shape/outline';
import { requireStudioCtx, type StudioContext } from '../../catalogue/domain/studio-context';
import type { CatalogPiece } from '../domain/catalog-pieces';
import { hobKindOf } from '../../design/domain/kitchen/hob-kinds';
import { startingHobKind } from '../domain/kitchen/kitchen-collections';
import { emptyCarcass } from '../domain/piece-presets';
import { kitchenPresetArt } from './kitchen-art';
import { createPiecePresetArt } from './piece-preset-art';
import { createShapeArt } from './shape-art';

/** A photo of the catalogue, by its name. */
export const catalogPhoto = (name: string) => `<img alt="" draggable="false" loading="lazy" decoding="async" src="/assets/furniture/${name}.webp">`;

/** The picture of a piece of the catalogue: its photo, or, for a business's own, its front drawn at the size it starts at. */
export function createCatalogArt({ studioCtx }: { readonly studioCtx: StudioContext }) {
  requireStudioCtx(studioCtx, 'createCatalogArt');
  const { templateArt } = createShapeArt({ studioCtx }), { piecePresetArt } = createPiecePresetArt({ studioCtx });
  // A drawing is made from the piece as it is built, and the catalogue is drawn often.
  const drawn = new Map<string, string>();
  function draw({ start, size, empty }: CatalogPiece): string {
    if ('shape' in start) return templateArt(start.shape as ShapeTemplateId);
    if ('preset' in start) return piecePresetArt(empty ? emptyCarcass(start.preset) : start.preset, size);
    return kitchenPresetArt({ unit: start.unit.unit, parts: empty ? [] : start.unit.parts, ...(size ? { size } : {}) }, undefined, hobKindOf({ hobKind: startingHobKind(studioCtx) }).look);
  }
  return (piece: CatalogPiece): string => {
    if (piece.photo) return catalogPhoto(piece.photo);
    if (!drawn.has(piece.key)) drawn.set(piece.key, draw(piece));
    return drawn.get(piece.key)!;
  };
}
