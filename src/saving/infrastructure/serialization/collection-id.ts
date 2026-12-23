import type { TargetZone } from '../../../design/domain/wardrobe/material-choices';
import type { CollectionKey } from '../../../catalogue/domain/collection-items';
import { z } from 'zod';
import type { StudioContext } from '../../../catalogue/domain/studio-context';
import { requireStudioCtx } from '../../../catalogue/domain/studio-context';

export interface CollectionIdOptions {
  readonly zone?: TargetZone;
  readonly message?: string | ((input: unknown) => string);
}

/** A saved collection id, checked against the studio's items. */
export function createCollectionIds({ studioCtx }: { readonly studioCtx: StudioContext }) {
  requireStudioCtx(studioCtx, 'createCollectionIds');

  /**
   * Validates a saved-design id against a resolved catalog's known items for one collection.
   * For `materials` with a `zone`, also checks that the known material allows that zone.
   */
  function collectionId<T extends string = string>(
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
  return { collectionId };
}
