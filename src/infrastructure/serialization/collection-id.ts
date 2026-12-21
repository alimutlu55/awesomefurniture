import { z } from 'zod';
import type { CollectionKey } from '../../domain/catalog/collections-section';
import type { TargetZone } from '../../domain/materials/decor-types';
import type { StudioContext } from '../../domain/catalog/studio-context';

export interface CollectionIdOptions {
  readonly zone?: TargetZone;
  readonly message?: string | ((input: unknown) => string);
}

/**
 * Validates a saved-design id against a resolved catalog's known items for one collection.
 * For `materials` with a `zone`, also checks that the known material allows that zone.
 */
export function collectionId<T extends string = string>(
  studioCtx: StudioContext,
  collection: CollectionKey,
  options: CollectionIdOptions = {},
): z.ZodType<T> {
  const { zone, message } = options;
  const check = (id: string): boolean => {
    if (!studioCtx.has(collection, id)) return false;
    if (collection === 'materials' && zone !== undefined) {
      return studioCtx.get('materials', id)?.item.allowedZones.includes(zone) ?? false;
    }
    return true;
  };
  const fallback = collection === 'materials' && zone !== undefined
    ? `Unknown or incompatible ${zone} board SKU`
    : `Unknown ${collection} id`;
  const error = typeof message === 'function'
    ? (issue: { input?: unknown }) => message(issue.input)
    : () => message ?? fallback;
  return z.string().refine(check, { error }) as unknown as z.ZodType<T>;
}
