import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { KITCHEN_UNITS, kitchenUnit } from '../../src/domain/kitchen/kitchen-units';

/** B73: a business's own kitchen unit types. */

const sources = (dir: string): string[] => readdirSync(dir).flatMap(name => {
  const path = join(dir, name);
  return statSync(path).isDirectory() ? sources(path) : /\.(ts|js)$/.test(name) ? [path] : [];
});

test('kitchenUnit: no key is the first unit, an unknown key throws instead of becoming a base unit', () => {
  assert.equal(kitchenUnit(undefined), KITCHEN_UNITS[0]);
  for (const unit of KITCHEN_UNITS) assert.equal(kitchenUnit(unit.key), unit);
  assert.throws(() => kitchenUnit('nope'), /Unknown kitchen unit: nope/);
  assert.throws(() => kitchenUnit('b:kitchen-studio:b45'), /Unknown kitchen unit/);
});

test('no source passes a unit type (an own id) to kitchenUnit', () => {
  const callers = sources('src').flatMap(path => readFileSync(path, 'utf8').split('\n')
    .map((line, i) => [`${path}:${i + 1}`, line] as const)
    .filter(([, line]) => /kitchenUnit(Def)?\([^)]*unitType/.test(line)));
  assert.deepEqual(callers, []);
});
