import type { FieldDescriptor, FieldProblem } from '../construction/field-descriptors';
import type { HardwareEntry, HardwareVariantSpec } from './hardware-types';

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
 * (both ends or neither, the lowest first), and the load it carries. An entry adds its own through `OwnProductExtra`.
 */
export const OWN_PRODUCT_RANGE_FIELDS: readonly FieldDescriptor[] = [
  { kind: 'number', key: 'boardMinMm', label: 'Thinnest board', unit: 'mm', min: 3, max: 60, step: 1, optional: true },
  { kind: 'number', key: 'boardMaxMm', label: 'Thickest board', unit: 'mm', min: 3, max: 60, step: 1, optional: true },
  { kind: 'number', key: 'loadKg', label: 'Load', unit: 'kg', min: 0.5, max: 200, step: 0.5, optional: true },
];

/** Fields one entry's own product adds after `OWN_PRODUCT_RANGE_FIELDS`, and how they are built into the variant and
 * checked (`rule`: the entry's rules, named in a message). */
export interface OwnProductExtra {
  readonly fields: readonly FieldDescriptor[];
  build(values: Readonly<Record<string, unknown>>): Partial<HardwareVariantSpec>;
  check(variant: HardwareVariantSpec, rule: string): readonly FieldProblem[];
}

type TwoEnded = { readonly min: number; readonly max: number };

/** A two-ended range from two optional fields: undefined when neither is given, a missing end as NaN (so `rangeProblems`
 * names it). */
function rangeFrom(values: Readonly<Record<string, unknown>>, minKey: string, maxKey: string): TwoEnded | undefined {
  const min = values[minKey] as number | undefined, max = values[maxKey] as number | undefined;
  return min !== undefined || max !== undefined ? { min: min ?? Number.NaN, max: max ?? Number.NaN } : undefined;
}

/** A range given half, or with its ends the wrong way round, refused at the field that is wrong. */
function rangeProblems(range: TwoEnded | undefined, minKey: string, maxKey: string, what: string, rule: string): FieldProblem[] {
  if (!range) return [];
  const message = `the ${what} range needs both ends, the lowest first (${rule})`;
  if (!Number.isFinite(range.min)) return [{ path: minKey, message }];
  if (!Number.isFinite(range.max) || range.min > range.max) return [{ path: maxKey, message }];
  return [];
}

/** B85: how far an own leg adjusts, floor to the underside of what it carries (both ends or neither, the lowest first),
 * as `heightMm`. Only the leg entry takes it. */
export const OWN_PRODUCT_HEIGHT_FIELDS: OwnProductExtra = {
  fields: [
    { kind: 'number', key: 'heightMinMm', label: 'Lowest height', unit: 'mm', min: 20, max: 400, step: 1, optional: true },
    { kind: 'number', key: 'heightMaxMm', label: 'Highest height', unit: 'mm', min: 20, max: 400, step: 1, optional: true },
  ],
  build(values) {
    const heightMm = rangeFrom(values, 'heightMinMm', 'heightMaxMm');
    return heightMm ? { heightMm } : {};
  },
  check: (variant, rule) => rangeProblems(variant.heightMm, 'heightMinMm', 'heightMaxMm', 'height', rule),
};

/** The hole an own cable grommet is pressed into (`boreMm`): what Make bores for it. */
export const OWN_PRODUCT_BORE_FIELDS: OwnProductExtra = {
  fields: [{ kind: 'number', key: 'boreMm', label: 'Hole', unit: 'mm', min: 25, max: 120, step: 1 }],
  build: values => ({ boreMm: values['boreMm'] as number }),
  check: () => [],
};

/**
 * The ownVariant of an alternatives entry with a generated collection (B48): an own product named by its name and code,
 * with an optional board range and load, and the `extra` fields of the entry when it has some (B85: the leg's height).
 * Its check refuses a range given half, or with its ends the wrong way round, naming the entry's rules.
 */
export function ownProductVariant(entry: Pick<HardwareEntry, 'name'>, extra?: OwnProductExtra): NonNullable<HardwareEntry['ownVariant']> {
  const rule = `${entry.name} rules`;
  return {
    fields: [...OWN_PRODUCT_RANGE_FIELDS, ...(extra?.fields ?? [])],
    build(values, id, { asset }) {
      const picture = values['picture'] as string | undefined;
      const loadKg = values['loadKg'] as number | undefined;
      const boardThicknessMm = rangeFrom(values, 'boardMinMm', 'boardMaxMm');
      return {
        key: id,
        name: values['name'] as string,
        sizeLabel: values['code'] as string,
        code: values['code'] as string,
        supplier: values['supplier'] as string,
        ...(picture ? { picture: asset(picture) } : {}),
        ...(loadKg !== undefined ? { loadKg } : {}),
        ...(boardThicknessMm ? { boardThicknessMm } : {}),
        ...extra?.build(values),
      };
    },
    check: variant => [
      ...rangeProblems(variant.boardThicknessMm, 'boardMinMm', 'boardMaxMm', 'board', rule),
      ...(extra?.check(variant, rule) ?? []),
    ],
  };
}

/** The entry with its own products (B48): `ownProductVariant` of itself, with the entry's `extra` fields if any. */
export function withOwnProducts(entry: HardwareEntry, extra?: OwnProductExtra): HardwareEntry {
  return { ...entry, ownVariant: ownProductVariant(entry, extra) };
}
