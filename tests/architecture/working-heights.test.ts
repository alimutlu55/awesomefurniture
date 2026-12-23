import assert from 'node:assert/strict';
import test from 'node:test';
import { WORKING_HEIGHTS, clampPersonHeight, heightsFor, PERSON_HEIGHT, workingHeight, type WorkingHeightKey } from '../../src/design/domain/ergonomics/working-heights';

test('each working height follows from the height of the person, in whole centimetres', () => {
  const people = [150, 160, 170, 180, 190];
  const table: Partial<Record<WorkingHeightKey, number[]>> = {
    worktop: [85, 91, 97, 103, 110],
    reach: [163, 174, 185, 196, 207],
    desk: [66, 71, 75, 79, 84],
    seat: [40, 42, 45, 48, 50],
    drawer: [115, 122, 130, 138, 145],
    shoulder: [123, 131, 139, 148, 156],
  };
  for (const [key, heights] of Object.entries(table)) {
    assert.deepEqual(people.map(person => workingHeight(key as WorkingHeightKey, person)), heights, key);
  }
});

test('every rule says what it is for, why, and where it comes from', () => {
  for (const rule of WORKING_HEIGHTS) {
    for (const words of [rule.name, rule.reason, rule.source]) assert.ok(words.length > 3, rule.key);
    assert.equal(typeof rule.confirm, 'boolean', rule.key);
  }
  const { worktop, desk } = heightsFor(180);
  assert.equal(worktop, 103);
  assert.equal(desk, 79);
});

test('a height typed out of range is held at the nearest one a person can have', () => {
  assert.equal(clampPersonHeight(90), PERSON_HEIGHT.least);
  assert.equal(clampPersonHeight(260), PERSON_HEIGHT.most);
  assert.equal(clampPersonHeight(170.18), 170.2);
  assert.deepEqual([PERSON_HEIGHT.least, PERSON_HEIGHT.usual, PERSON_HEIGHT.most], [120, 170, 215]);
});
