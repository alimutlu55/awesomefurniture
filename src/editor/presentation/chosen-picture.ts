import { requireStudioCtx, type StudioContext } from '../../catalogue/domain/studio-context';
import type { EditorModel } from '../../editing/application/projects/editor-model';
import type { Selection } from '../../editing/application/selection';
import { catalogPieceLike, furnitureCatalog, type FurnitureCatalog } from '../../furniture/domain/catalog-pieces';
import type { FurnitureOffer } from '../../furniture/domain/furniture-offer';
import { createCatalogArt } from '../../furniture/presentation/catalog-art';
import { fittingPicture } from '../../furniture/presentation/fitting-picture';
import { panelPhoto } from '../../furniture/presentation/front-style-cards';
import { createShapeArt } from '../../furniture/presentation/shape-art';
import { builtInKind } from '../../room/domain/room-part-tools';
import { pickerPreview } from '../../room/presentation/picker-preview';

/** The picture of what is chosen: a part of the room, a front, a fitting or a board, else the piece, or always the `whole` piece. Markup. */
export function createChosenPicture({ studioCtx, offer, model, selectionState }: {
  readonly studioCtx: StudioContext; readonly offer: FurnitureOffer; readonly model: Pick<EditorModel, 'scene' | 'activeCabinet'>; readonly selectionState: Pick<Selection, 'room' | 'leaf' | 'board' | 'viewMode'>;
}) {
  requireStudioCtx(studioCtx, 'createChosenPicture');
  const pictureOf = createCatalogArt({ studioCtx }), { templateArt } = createShapeArt({ studioCtx });
  let catalog: FurnitureCatalog | undefined;
  /** The room's own part by the kind that its card in Room has. */
  function roomPart({ kind, id }: { readonly kind: string; readonly id: string }): string {
    const { studio } = model.scene, ceiling = studio?.ceilings?.find(one => one.id === id);
    const key = kind === 'wall' ? 'wall' : ceiling ? builtInKind(studio!, ceiling) : [...studio?.openings ?? [], ...studio?.fixtures ?? [], ...studio?.furnishings ?? []].find(one => one.id === id)?.kind;
    return key ? pickerPreview(key, () => '') : '';
  }
  return function chosenPicture(whole = false): string {
    const { room, leaf, board, viewMode } = selectionState;
    if (viewMode === 'studio') return room ? roomPart(room) : '';
    if (!model.scene.wardrobes.length) return '';
    const { state, chosen } = model.activeCabinet();
    const item = state.secs[chosen.bay]?.[chosen.item];
    if (!whole) {
      if (leaf) return panelPhoto(state.doors === 'glass' ? 'glass' : 'hinged');
      if (board) return fittingPicture('shelf');
      if (chosen.divider >= 0) return fittingPicture('divider');
      if (item) return fittingPicture(item.k);
    }
    const like = catalogPieceLike(catalog ??= furnitureCatalog(studioCtx, offer), state);
    return like ? pictureOf(like) : templateArt(state.shape?.template ?? 'regular');
  };
}
