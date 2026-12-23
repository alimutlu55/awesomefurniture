import type { ConfiguredMaterialsState } from './materials/configured-materials';
import type { DesignerPalette } from './materials/designer-palettes';
import { FRONT_STYLES, type DesignFronts, type FrontStyleDef } from '../../furniture/domain/wardrobe/front-styles';
import type { CollectionKey } from '../../setup/domain/collections-section';

/** One item id a choice would write, and the collection it belongs to. */
export type ItemId = readonly [collection: CollectionKey, id: string];

const DECOR_FIELDS = ['carcassDecorId', 'frontDecorId', 'worktopDecorId', 'backingDecorId', 'drawerDecorId', 'shelfDecorId', 'backsplashDecorId'] as const;

/**
 * Every item id a materials state sets on `design` (B68): its decors, its handle (kind when given, finish), its
 * accessory finish, and the front style its `frontProfile` means where the design has no front style of its own. The
 * commands that write a whole materials state (a palette, a legacy finish) check each with `offeredItem`.
 */
export function materialItemIds(materials: Partial<ConfiguredMaterialsState>, design: { readonly fronts?: DesignFronts | undefined }): readonly ItemId[] {
  const ids: ItemId[] = [];
  for (const field of DECOR_FIELDS) { const id = materials[field]; if (id) ids.push(['materials', id]); }
  if (materials.handleKind) ids.push(['handles', materials.handleKind]);
  if (materials.handleFinish) ids.push(['handle-finishes', materials.handleFinish]);
  if (materials.internalAccessoryFinish) ids.push(['accessory-finishes', materials.internalAccessoryFinish]);
  const profile = materials.frontProfile, style = profile && !design.fronts?.style ? (FRONT_STYLES as readonly FrontStyleDef[]).find(s => s.materialProfile === profile) : undefined;
  if (style) ids.push(['front-styles', style.key]);
  return ids;
}

/** The materials a designer palette writes on `design`: its own, and a kitchen's worktop and backsplash on a kitchen. */
export function paletteMaterials(palette: DesignerPalette, design: { readonly product?: string | undefined }): ConfiguredMaterialsState {
  return { ...palette.materials, ...(design.product === 'kitchen' ? palette.kitchen : {}) };
}
