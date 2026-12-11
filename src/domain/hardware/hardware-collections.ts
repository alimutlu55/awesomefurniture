import type { OwnItemDefinition } from '../catalog/collection-registry';
import type { HardwareEntry, HardwareVariantSpec } from './hardware-types';
import { OWN_PRODUCT_FIELDS } from './own-product-fields';

/**
 * The ownItem of a hardware collection, from its entry's ownVariant: the shared identity fields, then the entry's;
 * built and checked through the collection's item mapper. One place for hinges, handles and every generated
 * collection. Undefined where the entry takes no own products.
 */
export function ownProductItem<T>(
  entry: HardwareEntry, toItem: (variant: HardwareVariantSpec) => T, toVariant: (item: T) => HardwareVariantSpec,
): OwnItemDefinition<T> | undefined {
  const own = entry.ownVariant;
  if (!own) return undefined;
  return {
    fields: [...OWN_PRODUCT_FIELDS, ...own.fields],
    build: (values, id, context) => toItem(own.build(values, id, context)),
    check: item => own.check(toVariant(item)),
  };
}
