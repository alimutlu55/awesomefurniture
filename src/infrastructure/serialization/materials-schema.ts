import { z } from 'zod';
import { platformKnownItems, type KnownItems } from '../../domain/catalog/known-items';
import type { TargetZone } from '../../domain/materials/decor-types';
import type { AccessoryFinish, ConfiguredMaterialsState } from '../../domain/materials/configured-materials';
import { handleKind, type HandleDef, type HandleFinish, type HandleKind, type HandleSize } from '../../domain/wardrobe/handles';
import { collectionId } from './collection-id';

function handleFits(known: KnownItems, kind: HandleKind, size: HandleSize | undefined): boolean {
  const handle: HandleDef = known.get('handles', kind)?.item ?? handleKind(kind);
  const sizes = handle.sizes as readonly HandleSize[];
  return sizes.length === 0 ? size === undefined : size !== undefined && sizes.includes(size);
}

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
    backingDecorId: decorId('backing').optional(), drawerDecorId: decorId('drawers').optional(), backsplashDecorId: decorId('backsplash').optional(),
    frontProfile: z.enum(['slab', 'micro_shaker']).optional(), integratedLed: z.boolean().optional(),
    handleKind: collectionId<HandleKind>(known, 'handles').optional(),
    handleSize: z.union([z.number().int().positive(), z.literal('full')]).optional(),
  }).refine(m => !m.linkedDecors || m.carcassDecorId === m.frontDecorId, 'Linked board selections must match')
    .refine(m => m.handleKind === undefined ? m.handleSize === undefined : handleFits(known, m.handleKind, m.handleSize), 'The handle does not come in that size') as unknown as z.ZodType<ConfiguredMaterialsState>;
  cache.set(known, schema);
  return schema;
}

export const materialsSchema = materialsSchemaFor(platformKnownItems());
