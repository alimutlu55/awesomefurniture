import type { FieldDescriptor } from '../construction/field-descriptors';

/**
 * Shared identity fields for a business's own hardware product (hinge, handle, and later runners and other types).
 * Prepended to each entry's `ownVariant.fields` when building its collection's `ownItem`.
 */
export const OWN_PRODUCT_FIELDS: readonly FieldDescriptor[] = [
  { kind: 'text', key: 'name', label: 'Name', maxLength: 60 },
  { kind: 'code', key: 'code', label: 'Code', maxLength: 40 },
  { kind: 'text', key: 'supplier', label: 'Supplier', maxLength: 60 },
  { kind: 'asset', key: 'picture', label: 'Picture', optional: true },
];
