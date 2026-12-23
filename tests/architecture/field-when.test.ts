import { PLATFORM_STUDIO } from '../helpers/platform-catalog';
import test from 'node:test';
import assert from 'node:assert/strict';
import { defineCollection } from '../../src/catalogue/domain/collection-registry';
import { checkOwnItem } from '../../src/setup/domain/resolve-collection';
import { checkField, checkFieldValues, type FieldDescriptor, type RowFieldDescriptor } from '../../src/catalogue/domain/construction/field-descriptors';

// B20: a field may belong only to some values of another field (`when`): a geometry's numbers, only for that geometry.
// A test-only collection: nothing in the registry names front styles.

const FIELDS: readonly RowFieldDescriptor[] = [
  { kind: 'text', key: 'name', label: 'Name', maxLength: 30 },
  { kind: 'choice', key: 'shape', label: 'Shape', from: { options: [{ value: 'round', label: 'Round' }, { value: 'square', label: 'Square' }] } },
  { kind: 'number', key: 'diameterMm', label: 'Diameter', unit: 'mm', min: 10, max: 50, step: 1, when: { key: 'shape', values: ['round'] } },
  { kind: 'number', key: 'sideMm', label: 'Side', unit: 'mm', min: 10, max: 50, step: 1, when: { key: 'shape', values: ['square'] } },
  { kind: 'text', key: 'note', label: 'Note', maxLength: 30, optional: true, when: { key: 'shape', values: ['square'] } },
];
const KNOBS = defineCollection({
  key: 'knobs', label: 'Knobs', items: () => [{ key: 'plain', name: 'Plain' }], idOf: k => k.key, labelOf: k => k.name,
  ownItem: { fields: FIELDS, build: (values, id) => ({ key: id, name: values['name'] as string }) },
});
const check = (values: Record<string, unknown>) => checkOwnItem(KNOBS, { id: 'k', name: 'K', ...values }, { business: 'acme', lookup: () => false, path: 'own[0]' }, PLATFORM_STUDIO);
const problems = (values: Record<string, unknown>) => { const r = check(values); return r.ok ? [] : r.problems.map(p => `${p.path}: ${p.message}`); };

test('when · a field of the other choice is refused, naming it', () => {
  assert.ok(check({ shape: 'round', diameterMm: 30 }).ok);
  assert.ok(check({ shape: 'square', sideMm: 30, note: 'x' }).ok);
  assert.deepEqual(problems({ shape: 'round', diameterMm: 30, sideMm: 20 }), ['own[0].sideMm: is not a field of a round shape']);
  assert.deepEqual(problems({ shape: 'round', diameterMm: 30, note: 'x' }), ['own[0].note: is not a field of a round shape']);
});

test('when · a required field is required only where it holds, and checked there as any field', () => {
  assert.deepEqual(problems({ shape: 'round' }), ['own[0].diameterMm: is required']);
  assert.deepEqual(problems({ shape: 'square', sideMm: 60 }), ['own[0].sideMm: must be between 10 and 50']);
  assert.ok(check({ shape: 'square', sideMm: 12 }).ok, 'an optional field may be left out');
});

test('when · checkField alone still checks the value; checkFieldValues applies the condition, in a list\'s rows too', () => {
  assert.deepEqual(checkField(FIELDS[2]!, 30, () => false), []);
  assert.deepEqual(checkFieldValues(FIELDS, { name: 'K', shape: 'square', sideMm: 20, diameterMm: 20 }, () => false, 'x').map(p => p.path), ['x.diameterMm']);
  const list: FieldDescriptor = { kind: 'list', key: 'rows', label: 'Rows', fields: FIELDS.slice(1) };
  assert.deepEqual(checkField(list, [{ shape: 'round', diameterMm: 20 }, { shape: 'round', sideMm: 20 }], () => false).map(p => `${p.path}: ${p.message}`),
    ['rows[1].diameterMm: is required', 'rows[1].sideMm: is not a field of a round shape']);
});

test('when · on a multiple choice it holds when any chosen value is listed', () => {
  const fields: readonly RowFieldDescriptor[] = [
    { kind: 'choice', key: 'finishes', label: 'Finishes', multiple: true, from: { options: [{ value: 'oil', label: 'Oil' }, { value: 'wax', label: 'Wax' }, { value: 'lacquer', label: 'Lacquer' }] } },
    { kind: 'number', key: 'coats', label: 'Coats', unit: 'mm', min: 1, max: 5, step: 1, when: { key: 'finishes', values: ['lacquer'] } },
  ];
  const at = (record: Record<string, unknown>) => checkFieldValues(fields, record, () => false, 'x').map(p => `${p.path}: ${p.message}`);
  assert.deepEqual(at({ finishes: ['oil', 'lacquer'], coats: 2 }), []);
  assert.deepEqual(at({ finishes: ['oil', 'lacquer'] }), ['x.coats: is required']);
  assert.deepEqual(at({ finishes: ['oil', 'wax'], coats: 2 }), ['x.coats: is not a field of an oil or wax finishes']);
  assert.deepEqual(at({ finishes: ['oil'] }), []);
});
