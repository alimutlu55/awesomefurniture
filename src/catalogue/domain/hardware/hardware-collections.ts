import { defineCollection, everyKind, type Collection, type OwnItemDefinition } from '../collection-registry';
import { HARDWARE } from './hardware-registry';
import type { HardwareEntry, HardwareVariantSpec } from './hardware-types';
import { OWN_PRODUCT_FIELDS, ownPriceField } from './own-product-fields';
import { pieceVariant, withHardwareVariant } from './piece-variants';

import type { StudioContext } from '../studio-context';
/**
 * The ownItem of a hardware collection, from its entry's ownVariant: the shared identity fields, the price, then the entry's;
 * built and checked through the collection's item mapper. One place for hinges, handles and every generated
 * collection. Undefined where the entry takes no own products.
 */
export function ownProductItem<T>(
  entry: HardwareEntry, toItem: (variant: HardwareVariantSpec) => T, toVariant: (item: T) => HardwareVariantSpec,
): OwnItemDefinition<T> | undefined {
  const own = entry.ownVariant;
  if (!own) return undefined;
  return {
    fields: [...OWN_PRODUCT_FIELDS, ownPriceField(entry), ...own.fields],
    build: (values, id, context) => {
      const priceEur = values['priceEur'] as number | undefined;
      return toItem({ ...own.build(values, id, context), ...(priceEur !== undefined ? { priceEur } : {}) });
    },
    check: (item) => own.check(toVariant(item)),
  };
}

/**
 * A generated collection's key. The keys come from the entries (`collection.key`), so they are branded: `COLLECTIONS`
 * keeps its literal keys and a misspelt platform key still fails to type-check. Ask `hardwareCollectionKey`.
 */
export type HardwareCollectionKey = string & { readonly hardwareCollection: true };
type CollectedEntry = HardwareEntry & { readonly collection: { readonly key: string; readonly label: string } };

/** The key of the collection a business narrows the entry through; undefined where it has none. */
export function hardwareCollectionKey(entry: HardwareEntry): HardwareCollectionKey | undefined {
  return entry.collection?.key as HardwareCollectionKey | undefined;
}

const sameVariant = (variant: HardwareVariantSpec) => variant;

/** The key of a generated collection's one slot: the piece's choice (`construction.hardware`). */
export const HARDWARE_PIECES_SLOT = 'pieces';

/** The collection of an entry that declares `collection`: its variants themselves, and its own products. */
function hardwareCollection(entry: CollectedEntry): Collection<HardwareVariantSpec, HardwareCollectionKey> {
  return defineCollection<HardwareVariantSpec, HardwareCollectionKey>({
    key: entry.collection.key as HardwareCollectionKey, label: entry.collection.label,
    items: () => entry.variants ?? [],
    idOf: variant => variant.key, labelOf: variant => variant.name,
    pictureOf: variant => variant.picture ? { image: variant.picture } : undefined,
    // One optional slot: the piece's choice (`construction.hardware`); a business may offer none, and then the fittings
    // built with the entry are not offered (`fittingHardwareOffered`).
    slots: [{
      key: HARDWARE_PIECES_SLOT, label: entry.collection.label, kinds: everyKind, optional: true,
      platformDefault: (design, studioCtx: StudioContext) => pieceVariant(studioCtx, design, entry).key,
      assign: (design, id, studioCtx: StudioContext) => withHardwareVariant(studioCtx, design, entry.key, id),
    }],
    ownItem: ownProductItem(entry, sameVariant, sameVariant),
  });
}

/** One collection per entry that declares `collection`, in registry order: items its variants, id the variant key,
 *  label its name, picture its picture, own items from `ownProductItem`, and one optional slot, the piece's choice. */
export const HARDWARE_COLLECTIONS: readonly Collection<HardwareVariantSpec, HardwareCollectionKey>[] = HARDWARE
  .filter((entry): entry is CollectedEntry => entry.collection !== undefined)
  .map(hardwareCollection);

declare module '../collection-items' {
  interface CollectionItems extends Record<HardwareCollectionKey, HardwareVariantSpec> {}
}
