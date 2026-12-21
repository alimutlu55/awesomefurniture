import { PLATFORM_STUDIO } from '../helpers/platform-catalog';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { defineCollection, type OwnItemExpansion } from '../../src/domain/catalog/collection-registry';
import { COLLECTIONS } from '../../src/domain/catalog/collections';
import { resolveCollection, type CollectionChoice } from '../../src/domain/catalog/resolve-collection';
import type { FieldDescriptor, NumberFieldDescriptor } from '../../src/domain/construction/field-descriptors';
import { completeCollection } from '../helpers/complete-profile';

// B84: one own entry may give several items (`ownItem.expand`). A test-only collection uses the step, so the registry's
// part is proven without materials; `resolve-collection.ts` names no collection.

interface Rod { readonly key: string; readonly name: string; readonly lengthCm: number; readonly finish: string }
const ROD: Rod = { key: 'steel-rod', name: 'Steel rod', lengthCm: 100, finish: 'steel' };
const LENGTH: NumberFieldDescriptor = { kind: 'number', key: 'lengthCm', label: 'Length', unit: 'cm', min: 30, max: 120, step: 1 };
const FIELDS: readonly FieldDescriptor[] = [
  { kind: 'text', key: 'name', label: 'Name', maxLength: 30 },
  { kind: 'choice', key: 'finish', label: 'Finish', from: { options: [{ value: 'steel', label: 'Steel' }, { value: 'brass', label: 'Brass' }] } },
  { ...LENGTH, optional: true },
  { kind: 'list', key: 'lengths', label: 'Lengths', optional: true, unique: 'lengthCm', fields: [
    { kind: 'code', key: 'id', label: 'Id', maxLength: 40, optional: true },
    LENGTH,
    { kind: 'text', key: 'name', label: 'Name', maxLength: 30, optional: true },
  ] },
];

/** One entry, one rod per length: `<id>-<length>` unless the row names its own id; a row may give its own name. */
function expandLengths(values: Readonly<Record<string, unknown>>): OwnItemExpansion {
  const { lengths, ...rest } = values;
  if (lengths === undefined) return { ok: true, parts: [{ id: values['id'], values }] };
  if (values['lengthCm'] !== undefined) return { ok: false, problems: [{ path: 'lengths', message: 'give lengthCm or lengths, not both' }] };
  return { ok: true, parts: (lengths as Readonly<Record<string, unknown>>[]).map(({ id, ...row }, index) => ({
    id: id ?? `${String(values['id'])}-${String(row['lengthCm'])}`, values: { ...rest, ...row }, path: `lengths[${index}]`,
  })) };
}

const RODS = defineCollection({
  key: 'rods', label: 'Rods', items: () => [ROD], idOf: rod => rod.key, labelOf: rod => rod.name,
  ownItem: {
    fields: FIELDS, expand: expandLengths,
    build: (values, id) => ({ key: id, name: values['name'] as string, lengthCm: values['lengthCm'] as number, finish: values['finish'] as string }),
    check: (_studioCtx, rod) => rod.finish === 'brass' && rod.lengthCm > 100 ? [{ path: 'lengthCm', message: 'a brass rod is at most 100 cm' }] : [],
  },
});
const resolve = (own: CollectionChoice['own']) => resolveCollection(RODS, completeCollection(RODS, { own }, { kinds: [] }), { business: 'acme', kinds: [] }, PLATFORM_STUDIO);
const ok = (own: CollectionChoice['own']) => {
  const result = resolve(own);
  if (!result.ok) assert.fail(JSON.stringify(result.problems));
  return result.collection;
};
const problems = (own: CollectionChoice['own']) => {
  const result = resolve(own);
  assert.equal(result.ok, false);
  return result.ok ? [] : result.problems;
};

test('an entry without the list is one item, as before', () => {
  const rods = ok([{ id: 'rail', name: 'Rail', finish: 'steel', lengthCm: 80 }]);
  assert.deepEqual(rods.offered.map(e => e.id), ['steel-rod', 'b:acme:rail']);
  assert.deepEqual(rods.get('b:acme:rail')?.values, { name: 'Rail', finish: 'steel', lengthCm: 80 });
});

test('one entry gives one item per row: derived and named ids, the row overriding the entry, offered in row order', () => {
  const rods = ok([{ id: 'rail', name: 'Rail', finish: 'steel', lengths: [{ lengthCm: 60 }, { id: 'long-rail', lengthCm: 100, name: 'Long rail' }] }]);
  assert.deepEqual(rods.offered.map(e => e.id), ['steel-rod', 'b:acme:rail-60', 'b:acme:long-rail']);
  assert.deepEqual(rods.get('b:acme:rail-60')?.item, { key: 'b:acme:rail-60', name: 'Rail', lengthCm: 60, finish: 'steel' });
  assert.deepEqual(rods.get('b:acme:long-rail')?.item, { key: 'b:acme:long-rail', name: 'Long rail', lengthCm: 100, finish: 'steel' });
  // What B71 compares: each item's own values, as if it had been entered alone.
  assert.deepEqual(rods.get('b:acme:long-rail')?.values, { name: 'Long rail', finish: 'steel', lengthCm: 100 });
  assert.equal(rods.isKnown('b:acme:rail'), false);
});

test('a row is checked by its fields and named by its path; a repeated value is refused', () => {
  assert.deepEqual(problems([{ id: 'rail', name: 'Rail', finish: 'steel', lengths: [{ lengthCm: 60 }, { lengthCm: 20 }, { lengthCm: 60 }] }]), [
    { path: 'own[0].lengths[1].lengthCm', message: 'must be between 30 and 120' },
    { path: 'own[0].lengths[2].lengthCm', message: 'repeats 60 from own[0].lengths[0]: each length appears once' },
  ]);
});

test('the expansion\'s own problems, a part\'s id and the item\'s check are named at the entry or the part', () => {
  assert.deepEqual(problems([{ id: 'rail', name: 'Rail', finish: 'steel', lengthCm: 80, lengths: [{ lengthCm: 60 }] }]),
    [{ path: 'own[0].lengths', message: 'give lengthCm or lengths, not both' }]);
  assert.deepEqual(problems([{ id: 'rail', name: 'Rail', finish: 'brass', lengths: [{ lengthCm: 60 }, { lengthCm: 110 }] }]),
    [{ path: 'own[0].lengths[1].lengthCm', message: 'a brass rod is at most 100 cm' }]);
  assert.deepEqual(problems([{ id: 'x'.repeat(38), name: 'Rail', finish: 'steel', lengths: [{ lengthCm: 60 }] }]),
    [{ path: 'own[0].lengths[0].id', message: 'must be at most 40 characters' }]);
});

test('a derived or named id that clashes is refused, within an entry and across entries', () => {
  assert.deepEqual(problems([{ id: 'rail', name: 'Rail', finish: 'steel', lengths: [{ lengthCm: 60 }, { id: 'rail-60', lengthCm: 70 }] }]),
    [{ path: 'own[0].lengths[1].id', message: 'is already used by own[0].lengths[0]' }]);
  assert.deepEqual(problems([
    { id: 'rail-60', name: 'Rail', finish: 'steel', lengthCm: 60 },
    { id: 'rail', name: 'Rail', finish: 'steel', lengths: [{ lengthCm: 60 }] },
  ]), [{ path: 'own[1].lengths[0].id', message: 'is already used by own[0]' }]);
});

test('resolve-collection.ts names no collection: the expansion is the collection\'s own', () => {
  const source = readFileSync(new URL('../../src/domain/catalog/resolve-collection.ts', import.meta.url), 'utf8');
  for (const { key } of COLLECTIONS) assert.doesNotMatch(source, new RegExp(`['"\`]${key}['"\`]`), key);
  assert.doesNotMatch(source, /thickness|material/i);
});

test('a list field without expand: the entry is one item, its list kept in its values', () => {
  const NOTES = defineCollection({
    key: 'noted-rods', label: 'Noted rods', items: () => [ROD], idOf: rod => rod.key, labelOf: rod => rod.name,
    ownItem: {
      fields: [{ kind: 'text', key: 'name', label: 'Name', maxLength: 30 }, LENGTH, { kind: 'list', key: 'notes', label: 'Notes', optional: true,
        fields: [{ kind: 'text', key: 'text', label: 'Text', maxLength: 30 }] }],
      build: (values, id) => ({ key: id, name: values['name'] as string, lengthCm: values['lengthCm'] as number, finish: 'steel' }),
    },
  });
  const result = resolveCollection(NOTES, completeCollection(NOTES, { own: [{ id: 'rail', name: 'Rail', lengthCm: 80, notes: [{ text: 'Cut on site' }] }] }, { kinds: [] }), { business: 'acme', kinds: [] }, PLATFORM_STUDIO);
  if (!result.ok) assert.fail(JSON.stringify(result.problems));
  assert.deepEqual(result.collection.offered.map(e => e.id), ['steel-rod', 'b:acme:rail']);
  assert.deepEqual(result.collection.get('b:acme:rail')?.values, { name: 'Rail', lengthCm: 80, notes: [{ text: 'Cut on site' }] });
});

test('a failing row that repeats an earlier entry\'s id gets both problems at the row', () => {
  assert.deepEqual(problems([
    { id: 'rail-60', name: 'Rail', finish: 'steel', lengthCm: 60 },
    { id: 'rail', name: 'Rail', finish: 'steel', lengths: [{ lengthCm: 70 }, { lengthCm: 60, name: '<b>' }] },
  ]), [
    { path: 'own[1].lengths[1].id', message: 'is already used by own[0]' },
    { path: 'own[1].lengths[1].name', message: 'must be plain text: no < or >' },
  ]);
  // A row's own id, named and repeated, the same.
  assert.deepEqual(problems([
    { id: 'long', name: 'Rail', finish: 'steel', lengthCm: 100 },
    { id: 'rail', name: 'Rail', finish: 'brass', lengths: [{ id: 'long', lengthCm: 110 }] },
  ]), [
    { path: 'own[1].lengths[0].id', message: 'is already used by own[0]' },
    { path: 'own[1].lengths[0].lengthCm', message: 'a brass rod is at most 100 cm' },
  ]);
});
