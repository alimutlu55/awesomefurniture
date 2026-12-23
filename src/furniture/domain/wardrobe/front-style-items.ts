/**
 * A business's own front style: a name and code, a geometry from FRONT_GEOMETRIES and that geometry's numbers within
 * their platform limits, the decors it is made in, and optionally the overlays it narrows to, the platform style it
 * falls back to and its infill. Checked like own hardware (D7) and fixed under its id (B71).
 */
import { FRONT_STYLES, type FrontStyleDef } from '../../../catalogue/domain/wardrobe/front-style-items';
import type { FieldDescriptor, FieldProblem, NumberFieldDescriptor, ChoiceFieldDescriptor } from '../../../catalogue/domain/construction/field-descriptors';
import { checkField } from '../../../catalogue/domain/construction/field-descriptors';
import type { OwnItemBuildContext } from '../../../catalogue/domain/collection-registry';
import { OWN_PRODUCT_FIELDS } from '../../../catalogue/domain/hardware/own-product-fields';
import { FRONT_GEOMETRIES, frontGeometry, styleFits, type FrontGeometryDef, type FrontNumberField } from './front-geometries';
import { styleOverlays } from './front-styles';

/** A leaf smaller than any front: a style that fits it fits every leaf. */
const ANY_LEAF = { width: .1, height: .1, rectangular: false };
/** The platform styles a style may fall back to on a leaf it does not fit: those whose geometry fits every leaf. */
export const fallbackStyles = (): FrontStyleDef[] => (FRONT_STYLES as readonly FrontStyleDef[]).filter(s => styleFits(s, ANY_LEAF));

const geometries = FRONT_GEOMETRIES as readonly FrontGeometryDef[];
const GEOMETRY = 'geometry';

/**
 * Every geometry's number fields, each shown and accepted only for its geometries (`when`). A field two geometries share
 * is one field for both, and must be the same field in each (front-geometries.test.ts).
 */
function geometryFields(): FieldDescriptor[] {
  const byKey = new Map<string, { field: FrontNumberField; values: string[] }>();
  for (const g of geometries) for (const field of g.numbers) {
    const shared = byKey.get(field.key);
    if (shared) shared.values.push(g.key); else byKey.set(field.key, { field, values: [g.key] });
  }
  return [...byKey.values()].map(({ field, values }) => ({ ...field, when: { key: GEOMETRY, values } }));
}

/** The fields an own front style is entered with (the admin draws its form from them). */
export function ownFrontStyleFields(): readonly FieldDescriptor[] {
  const geometry: ChoiceFieldDescriptor = { kind: 'choice', key: GEOMETRY, label: 'Geometry', help: 'How the front is shaped; its numbers follow.',
    from: { options: geometries.map(g => ({ value: g.key, label: g.name })) } };
  // Platform families or the business's own (B82): a material is made in the style when either its family or the platform
  // family it is made as is named (`madeIn`).
  const decors: ChoiceFieldDescriptor = { kind: 'choice', key: 'decors', label: 'Made in', multiple: true, help: 'The material families it is made in.',
    from: { collection: 'material-families' } };
  const overlays: ChoiceFieldDescriptor = { kind: 'choice', key: 'overlays', label: 'Hung', multiple: true, optional: true,
    help: 'Absent: every overlay its geometry hangs with.', from: { collection: 'front-overlays' } };
  const fallback: ChoiceFieldDescriptor = { kind: 'choice', key: 'fallback', label: 'On a leaf too small for it', optional: true,
    help: 'Absent: a plain slab.', from: { options: fallbackStyles().map(s => ({ value: s.key, label: s.name })) } };
  const infill: ChoiceFieldDescriptor = { kind: 'choice', key: 'infill', label: 'Infill', help: 'The glass, mirror or cane held in its frame.',
    from: { collection: 'materials', slot: 'fronts' }, when: { key: GEOMETRY, values: geometries.filter(g => g.infill).map(g => g.key) } };
  return [...OWN_PRODUCT_FIELDS, geometry, ...geometryFields(), decors, overlays, fallback, infill];
}

const optional = <K extends string>(key: K, value: unknown) => value === undefined ? {} : { [key]: value } as Record<K, never>;

/** The style an entry's values make. */
export function buildFrontStyle(values: Readonly<Record<string, unknown>>, id: string, context: OwnItemBuildContext): FrontStyleDef {
  const geometry = frontGeometry(values[GEOMETRY] as string);
  if (!geometry) throw new Error(`unknown geometry "${String(values[GEOMETRY])}"`);
  return {
    key: id, name: values['name'] as string, geometry: geometry.key,
    numbers: Object.fromEntries(geometry.numbers.map(f => [f.key, values[f.key] as number | string])),
    decors: [...(values['decors'] as readonly string[])],
    code: values['code'] as string, supplier: values['supplier'] as string,
    ...(values['picture'] === undefined ? {} : { picture: context.asset(values['picture'] as string) }),
    ...optional('overlays', values['overlays'] === undefined ? undefined : [...values['overlays'] as string[]]),
    ...optional('fallback', values['fallback']), ...optional('infill', values['infill']),
  };
}

/**
 * What is wrong with a style by the geometry's rules: its numbers are exactly its geometry's, each within its platform
 * limits (the problem names the field and the limit); it hangs with some overlay; it falls back to a style that fits every
 * leaf; it has an infill exactly when its geometry holds one.
 */
export function frontStyleProblems(style: FrontStyleDef): FieldProblem[] {
  const geometry = frontGeometry(style.geometry);
  if (!geometry) return [{ path: GEOMETRY, message: `must be one of: ${geometries.map(g => g.key).join(', ')}` }];
  const problems: FieldProblem[] = [], known = new Set(geometry.numbers.map(f => f.key));
  for (const key of Object.keys(style.numbers)) if (!known.has(key)) problems.push({ path: key, message: `is not a field of a ${geometry.key} geometry` });
  for (const field of geometry.numbers) problems.push(...checkField(field as NumberFieldDescriptor | ChoiceFieldDescriptor, style.numbers[field.key], () => false));
  if (!styleOverlays(style).length) problems.push({ path: 'overlays', message: `name an overlay a ${geometry.name.toLowerCase()} front hangs with` });
  if (style.fallback !== undefined && !fallbackStyles().some(s => s.key === style.fallback))
    problems.push({ path: 'fallback', message: `must be one of: ${fallbackStyles().map(s => s.key).join(', ')}` });
  if (geometry.infill !== (style.infill !== undefined)) problems.push({ path: 'infill', message: geometry.infill ? 'is required' : `is not a field of a ${geometry.key} geometry` });
  return problems;
}
