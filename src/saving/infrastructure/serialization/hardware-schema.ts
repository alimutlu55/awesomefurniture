import { z } from 'zod';
import type { StudioContext } from '../../../catalogue/domain/studio-context';
import { HARDWARE } from '../../../catalogue/domain/hardware/hardware-registry';
import { hardwareCollectionKey } from '../../../catalogue/domain/hardware/hardware-collections';
import { createCollectionIds } from './collection-id';

const cache = new WeakMap<StudioContext, z.ZodType<Readonly<Record<string, string>>>>();

/**
 * A piece's saved hardware choices (`construction.hardware`, B48): hardware entry key → item id of the entry's
 * collection, each checked against the catalog's known items. An unknown id lists what the catalog offers, as the hinge
 * ids do. Only entries with a collection take a choice; the entries and their collections are the registry's, never a
 * closed list here.
 */
export function createHardwareSchema(studioCtx: StudioContext): z.ZodType<Readonly<Record<string, string>>> {
  const { collectionId } = createCollectionIds({ studioCtx });
  const cached = cache.get(studioCtx);
  if (cached) return cached;
  const shape = Object.fromEntries(HARDWARE.flatMap(entry => {
    const key = hardwareCollectionKey(entry);
    if (!key) return [];
    const offered = studioCtx.offered(key).map(item => item.id);
    const message = (input: unknown) => `Unknown ${entry.name.toLowerCase()} ${JSON.stringify(input)}: use ${offered.join(', ')}.`;
    return [[entry.key, collectionId(key, { message }).optional()]];
  }));
  const schema = z.strictObject(shape).describe('The hardware product chosen for each entry, where it differs from the platform\'s') as unknown as z.ZodType<Readonly<Record<string, string>>>;
  cache.set(studioCtx, schema);
  return schema;
}
