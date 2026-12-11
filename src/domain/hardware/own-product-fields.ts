import type { FieldDescriptor } from '../construction/field-descriptors';
import type { HardwareEntry } from './hardware-types';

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

/**
 * The fields every generated hardware collection's own product adds to `OWN_PRODUCT_FIELDS` (B48): the boards it fits
 * (both ends or neither, the lowest first), and the load it carries. No entry-specific fields yet.
 */
export const OWN_PRODUCT_RANGE_FIELDS: readonly FieldDescriptor[] = [
  { kind: 'number', key: 'boardMinMm', label: 'Thinnest board', unit: 'mm', min: 3, max: 60, step: 1, optional: true },
  { kind: 'number', key: 'boardMaxMm', label: 'Thickest board', unit: 'mm', min: 3, max: 60, step: 1, optional: true },
  { kind: 'number', key: 'loadKg', label: 'Load', unit: 'kg', min: 0.5, max: 200, step: 0.5, optional: true },
];

/**
 * The ownVariant of an alternatives entry with a generated collection (B48): an own product named by its name and code,
 * with an optional board range and load. Its check refuses a range given half, or with its ends the wrong way round,
 * naming the entry's rules.
 */
export function ownProductVariant(entry: Pick<HardwareEntry, 'name'>): NonNullable<HardwareEntry['ownVariant']> {
  const rule = `${entry.name} rules`;
  return {
    fields: OWN_PRODUCT_RANGE_FIELDS,
    build(values, id, { asset }) {
      const picture = values['picture'] as string | undefined;
      const min = values['boardMinMm'] as number | undefined, max = values['boardMaxMm'] as number | undefined;
      const loadKg = values['loadKg'] as number | undefined;
      return {
        key: id,
        name: values['name'] as string,
        sizeLabel: values['code'] as string,
        code: values['code'] as string,
        supplier: values['supplier'] as string,
        ...(picture ? { picture: asset(picture) } : {}),
        ...(loadKg !== undefined ? { loadKg } : {}),
        ...(min !== undefined || max !== undefined ? { boardThicknessMm: { min: min ?? Number.NaN, max: max ?? Number.NaN } } : {}),
      };
    },
    check(variant) {
      const range = variant.boardThicknessMm;
      if (!range) return [];
      const message = `the board range needs both ends, the lowest first (${rule})`;
      if (!Number.isFinite(range.min)) return [{ path: 'boardMinMm', message }];
      if (!Number.isFinite(range.max) || range.min > range.max) return [{ path: 'boardMaxMm', message }];
      return [];
    },
  };
}

/** The entry with its own products (B48): `ownProductVariant` of itself. */
export function withOwnProducts(entry: HardwareEntry): HardwareEntry {
  return { ...entry, ownVariant: ownProductVariant(entry) };
}
