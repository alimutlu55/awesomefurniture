import assert from 'node:assert/strict';
import test from 'node:test';
import { defineParameter, type ParameterDefinition } from '../../src/domain/construction/parameter-registry';

/** B51: starting sizes stamped on a new piece, presets' own sizes and the wall unit's height read at creation. */

const readAtCreation: ParameterDefinition<'probeAtCreation'> = {
  key: 'probeAtCreation', unit: 'mm', platform: { min: 100, max: 200, step: 1 }, levels: ['business'], group: 'boards',
  label: 'Probe', field: false, readAtCreation: true, saved: () => undefined, fallback: () => 150, appliesTo: () => true,
};

test('starting sizes · a value read at creation is the business level only, never assigned, with no field', () => {
  const entry = defineParameter(readAtCreation);
  assert.equal(entry.readAtCreation, true);
  assert.equal(entry.assign, undefined);
  assert.equal(entry.field, false);
  assert.throws(() => defineParameter({ ...readAtCreation, levels: ['business', 'piece'] }), /only the business level/);
  assert.throws(() => defineParameter({ ...readAtCreation, levels: ['piece'] }), /only the business level/);
  assert.throws(() => defineParameter({ ...readAtCreation, assign: design => design }), /never assigned/);
  assert.throws(() => defineParameter({ ...readAtCreation, field: true }), /no editor field/);
  const { field: _field, ...defaultField } = readAtCreation;
  assert.throws(() => defineParameter(defaultField), /no editor field/);
  // Without it, the business level still asks for assign.
  const { readAtCreation: _read, ...plain } = readAtCreation;
  assert.throws(() => defineParameter(plain), /the business level requires assign or readAtCreation/);
});
