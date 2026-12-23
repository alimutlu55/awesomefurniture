import test from 'node:test';
import assert from 'node:assert/strict';
import { checkField, type ListFieldDescriptor } from '../../src/catalogue/domain/construction/field-descriptors';

// The list field (B84): rows of their own fields, checked by checkField, the only place its rules live.

const lookup = () => false;
const STOCKS: ListFieldDescriptor = {
  kind: 'list', key: 'thicknesses', label: 'Thicknesses', help: 'One row per stock thickness.', unique: 'thicknessMm',
  fields: [
    { kind: 'code', key: 'id', label: 'Id', maxLength: 40, optional: true },
    { kind: 'number', key: 'thicknessMm', label: 'Thickness', unit: 'mm', min: 3, max: 60, step: 1 },
    { kind: 'choice', key: 'zones', label: 'Zones', multiple: true, optional: true, from: { options: [
      { value: 'carcass', label: 'Carcass' }, { value: 'fronts', label: 'Fronts' },
    ] } },
  ],
};
const field = (value: unknown, descriptor: ListFieldDescriptor = STOCKS) => checkField(descriptor, value, lookup, 'own[0].thicknesses');

test('list field: good rows pass, each row checked by its own fields', () => {
  assert.deepEqual(field([{ thicknessMm: 18 }, { id: 'oak-22', thicknessMm: 22, zones: ['fronts'] }]), []);
});

test('list field: a row field out of its range is named by its row and field, with the limit', () => {
  assert.deepEqual(field([{ thicknessMm: 18 }, { thicknessMm: 2 }, { thicknessMm: 61 }]), [
    { path: 'own[0].thicknesses[1].thicknessMm', message: 'must be between 3 and 60' },
    { path: 'own[0].thicknesses[2].thicknessMm', message: 'must be between 3 and 60' },
  ]);
  assert.deepEqual(field([{ thicknessMm: 18, zones: ['worktop'] }]), [
    { path: 'own[0].thicknesses[0].zones[0]', message: 'must be one of: carcass, fronts' },
  ]);
  assert.deepEqual(field([{}]), [{ path: 'own[0].thicknesses[0].thicknessMm', message: 'is required' }]);
});

test('list field: a repeated unique value is refused at the later row', () => {
  assert.deepEqual(field([{ thicknessMm: 18 }, { thicknessMm: 19 }, { thicknessMm: 18 }]), [
    { path: 'own[0].thicknesses[2].thicknessMm', message: 'repeats 18 from own[0].thicknesses[0]: each thickness appears once' },
  ]);
  assert.deepEqual(field([{ thicknessMm: 18 }, { thicknessMm: 18 }], { ...STOCKS, unique: undefined }), []);
});

test('list field: not a list, too few rows, a row that is not an object, a key that is not a field', () => {
  assert.deepEqual(field('18'), [{ path: 'own[0].thicknesses', message: 'must be a list of rows' }]);
  assert.deepEqual(field([]), [{ path: 'own[0].thicknesses', message: 'needs at least 1 row' }]);
  assert.deepEqual(field([{ thicknessMm: 18 }], { ...STOCKS, minRows: 2 }), [{ path: 'own[0].thicknesses', message: 'needs at least 2 rows' }]);
  assert.deepEqual(field([18]), [{ path: 'own[0].thicknesses[0]', message: 'must be an object of values' }]);
  assert.deepEqual(field([{ thicknessMm: 18, colour: '#ffffff' }]), [{ path: 'own[0].thicknesses[0].colour', message: 'is not a field of this row' }]);
  assert.deepEqual(field(undefined), [{ path: 'own[0].thicknesses', message: 'is required' }]);
  assert.deepEqual(field(undefined, { ...STOCKS, optional: true }), []);
});

test('list field: the admin has what it needs to draw it (label, help, the fields of one row, at least one row)', () => {
  assert.equal(STOCKS.label, 'Thicknesses');
  assert.ok(STOCKS.help);
  assert.deepEqual(STOCKS.fields.map(f => f.key), ['id', 'thicknessMm', 'zones']);
  assert.equal(STOCKS.minRows ?? 1, 1);
});
