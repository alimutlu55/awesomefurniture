import { z } from 'zod';
import type { StudioContext } from '../../../catalogue/domain/studio-context';
import type { TargetZone } from '../../../catalogue/domain/materials/decor-types';
import type { AccessoryFinish, ConfiguredMaterialsState } from '../../../catalogue/domain/materials/configured-materials';
import { sameBoardStock } from '../../../catalogue/domain/materials/material-stocks';
import { handleSizeFits, type HandleFinish } from '../../../catalogue/domain/wardrobe/handles';
import { createCollectionIds } from './collection-id';
import { FRONT_STYLES, type FrontStyleDef } from '../../../furniture/domain/wardrobe/front-styles';

const cache = new WeakMap<StudioContext, z.ZodType<ConfiguredMaterialsState>>();

/** The legacy `frontProfile` a design saved before front styles names: a platform style's `materialProfile` (read only by
 * resolveFronts and material-items.ts). */
const FRONT_PROFILES: ReadonlySet<string> = new Set((FRONT_STYLES as readonly FrontStyleDef[]).flatMap(s => s.materialProfile ? [s.materialProfile] : []));
const legacyFrontProfile = z.custom<NonNullable<ConfiguredMaterialsState['frontProfile']>>(
  value => typeof value === 'string' && FRONT_PROFILES.has(value), { message: `A front profile is one of ${[...FRONT_PROFILES].join(', ')}` });

/** Resolve manufacturer metadata server-side: clients send IDs, never arbitrary descriptors or texture URLs. */
export function createMaterialsSchema(studioCtx: StudioContext): z.ZodType<ConfiguredMaterialsState> {
  const { collectionId } = createCollectionIds({ studioCtx });
  const existing = cache.get(studioCtx);
  if (existing) return existing;
  const decorId = (zone: TargetZone) => collectionId('materials', { zone });
  const schema = z.strictObject({
    carcassDecorId: decorId('carcass'), frontDecorId: decorId('fronts'),
    handleFinish: collectionId<HandleFinish>('handle-finishes'),
    internalAccessoryFinish: collectionId<AccessoryFinish>('accessory-finishes'),
    worktopDecorId: decorId('worktop').optional(), linkedDecors: z.boolean().optional(),
    backingDecorId: decorId('backing').optional(), drawerDecorId: decorId('drawers').optional(),
    drawerBottomDecorId: decorId('backing').optional(),
    shelfDecorId: decorId('carcass').optional(), backsplashDecorId: decorId('backsplash').optional(),
    frontProfile: legacyFrontProfile.optional(), integratedLed: z.boolean().optional(),
    handleKind: collectionId('handles').optional(),
    handleSize: z.union([z.number().int().positive(), z.literal('full')]).optional(),
  }).refine(m => !m.linkedDecors || m.carcassDecorId === m.frontDecorId, 'Linked board selections must match')
    .refine(m => {
      if (!m.shelfDecorId) return true;
      const carcass = studioCtx.get('materials', m.carcassDecorId)?.item;
      const shelf = studioCtx.get('materials', m.shelfDecorId)?.item;
      return !!carcass && !!shelf && sameBoardStock(carcass, shelf);
    }, 'Shelf stock must belong to the carcass material family')
    .refine(m => {
      if (!m.drawerBottomDecorId) return true;
      const backing = m.backingDecorId ? studioCtx.get('materials', m.backingDecorId)?.item : undefined;
      const bottom = studioCtx.get('materials', m.drawerBottomDecorId)?.item;
      return !!backing && !!bottom && sameBoardStock(backing, bottom);
    }, 'Drawer bottom stock must belong to the backing material family')
    .refine(
      m => {
        if (m.handleKind === undefined) return m.handleSize === undefined;
        // A kind `known` does not know is refused by its own field (`collectionId`): no size to check here.
        const kind = studioCtx.get('handles', m.handleKind)?.item;
        return !kind || handleSizeFits(studioCtx, kind, m.handleSize);
      },
      'The handle does not come in that size',
    ) as unknown as z.ZodType<ConfiguredMaterialsState>;
  cache.set(studioCtx, schema);
  return schema;
}
