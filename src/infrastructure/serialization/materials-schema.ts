import { z } from 'zod';
import { platformKnownItems, type KnownItems } from '../../domain/catalog/known-items';
import type { TargetZone } from '../../domain/materials/decor-types';
import type { AccessoryFinish, ConfiguredMaterialsState } from '../../domain/materials/configured-materials';
import { sameBoardStock } from '../../domain/materials/material-stocks';
import { handleSizeFits, type HandleFinish } from '../../domain/wardrobe/handles';
import { collectionId } from './collection-id';

const cache = new WeakMap<KnownItems, z.ZodType<ConfiguredMaterialsState>>();

/** Resolve manufacturer metadata server-side: clients send IDs, never arbitrary descriptors or texture URLs. */
export function materialsSchemaFor(known: KnownItems): z.ZodType<ConfiguredMaterialsState> {
  const existing = cache.get(known);
  if (existing) return existing;
  const decorId = (zone: TargetZone) => collectionId(known, 'materials', { zone });
  const schema = z.strictObject({
    carcassDecorId: decorId('carcass'), frontDecorId: decorId('fronts'),
    handleFinish: collectionId<HandleFinish>(known, 'handle-finishes'),
    internalAccessoryFinish: collectionId<AccessoryFinish>(known, 'accessory-finishes'),
    worktopDecorId: decorId('worktop').optional(), linkedDecors: z.boolean().optional(),
    backingDecorId: decorId('backing').optional(), drawerDecorId: decorId('drawers').optional(),
    drawerBottomDecorId: decorId('backing').optional(),
    shelfDecorId: decorId('carcass').optional(), backsplashDecorId: decorId('backsplash').optional(),
    frontProfile: z.enum(['slab', 'micro_shaker']).optional(), integratedLed: z.boolean().optional(),
    handleKind: collectionId(known, 'handles').optional(),
    handleSize: z.union([z.number().int().positive(), z.literal('full')]).optional(),
  }).refine(m => !m.linkedDecors || m.carcassDecorId === m.frontDecorId, 'Linked board selections must match')
    .refine(m => {
      if (!m.shelfDecorId) return true;
      const carcass = known.get('materials', m.carcassDecorId)?.item;
      const shelf = known.get('materials', m.shelfDecorId)?.item;
      return !!carcass && !!shelf && sameBoardStock(carcass, shelf);
    }, 'Shelf stock must belong to the carcass material family')
    .refine(m => {
      if (!m.drawerBottomDecorId) return true;
      const backing = m.backingDecorId ? known.get('materials', m.backingDecorId)?.item : undefined;
      const bottom = known.get('materials', m.drawerBottomDecorId)?.item;
      return !!backing && !!bottom && sameBoardStock(backing, bottom);
    }, 'Drawer bottom stock must belong to the backing material family')
    .refine(
      m => m.handleKind === undefined
        ? m.handleSize === undefined
        : handleSizeFits(known.get('handles', m.handleKind)?.item ?? m.handleKind, m.handleSize),
      'The handle does not come in that size',
    ) as unknown as z.ZodType<ConfiguredMaterialsState>;
  cache.set(known, schema);
  return schema;
}

export const materialsSchema = materialsSchemaFor(platformKnownItems());
