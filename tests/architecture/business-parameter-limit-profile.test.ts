import assert from 'node:assert/strict';
import test from 'node:test';
import { ZodError } from 'zod';
import { checkParameterChoice } from '../../src/domain/catalog/business-profile';
import { resolveCatalog } from '../../src/domain/catalog/resolve-catalog';
import { allows, limitText, limitValues, type ParameterLimit } from '../../src/domain/construction/parameter-limit';
import { parameter } from '../../src/domain/construction/parameters';
import { parseBusinessProfile } from '../../src/infrastructure/serialization/business-profile-codec';

/** B69: a business's limit on a setting is a range or a list; the profile check refuses a bad list at its path. */

const problemsOf = (parameters: Record<string, unknown>) => {
  const result = resolveCatalog({ schemaVersion: 1, parameters } as never, { business: 'limits' });
  return result.ok ? [] : result.problems.map(problem => `${problem.path}: ${problem.message}`);
};
const pathsOf = (parameters: Record<string, unknown>) => problemsOf(parameters).map(problem => problem.split(': ')[0]);

test('a limit allows, lists and names its values', () => {
  const range: ParameterLimit = { kind: 'range', min: 10, max: 16, step: 0.1 };
  const list: ParameterLimit = { kind: 'list', values: [1.8, 2.5] };
  assert.ok(allows(range, 10) && allows(range, 16) && allows(range, 16 + 1e-10));
  assert.ok(!allows(range, 9.9) && !allows(range, 16.1) && !allows(range, Number.NaN));
  assert.ok(allows(list, 1.8) && allows(list, 2.5) && allows(list, 2.5 - 1e-10));
  assert.ok(!allows(list, 2.2) && !allows({ kind: 'list', values: [] }, 1.8));
  assert.deepEqual(limitValues({ kind: 'range', min: 2, max: 4, step: 1 }), [2, 3, 4]);
  assert.deepEqual(limitValues({ kind: 'range', min: 1.6, max: 1.9, step: 0.1 }), [1.6, 1.7, 1.8, 1.9]);
  assert.deepEqual(limitValues({ kind: 'range', min: 4, max: 2, step: 1 }), []);
  assert.deepEqual(limitValues(list), [1.8, 2.5]);
  assert.equal(limitText(range, 'cm'), '10–16 cm');
  assert.equal(limitText(list, 'cm'), '1.8 or 2.5 cm');
  assert.equal(limitText({ kind: 'list', values: [19, 22, 25] }, 'mm'), '19, 22 or 25 mm');
  assert.equal(limitText({ kind: 'list', values: [19] }, 'mm'), '19 mm');
});

test('a listed limit is taken with its defaults among the values', () => {
  const fronts = parameter('frontThickness');
  assert.deepEqual(checkParameterChoice(fronts, { values: [1.8, 2.5], defaults: { wardrobe: 1.8, kitchen: 1.8 } }), []);
  // A new kitchen unit's reveal is 3 mm (its hinge's): left out of [2, 4], it needs a default.
  assert.deepEqual(pathsOf({ frontReveal: { values: [2, 4] } }), ['parameters.frontReveal.defaults.kitchen']);
  const reveal = { values: [2, 4], defaults: { kitchen: 2 } };
  assert.deepEqual(problemsOf({ frontReveal: reveal }), []);
  const parsed = parseBusinessProfile({ schemaVersion: 1, parameters: { frontReveal: reveal } });
  assert.deepEqual(parsed.parameters?.frontReveal, reveal);
});

test('a bad list is refused at its path, by the profile section and by the codec', () => {
  const defaults = { wardrobe: 1.8, kitchen: 1.8 };
  const cases: [Record<string, unknown>, string, RegExp][] = [
    [{ frontThickness: { values: [1.85], defaults: { wardrobe: 1.85, kitchen: 1.85 } } }, 'parameters.frontThickness.values[0]', /multiple of 0.1/],
    [{ frontThickness: { values: [5.5], defaults } }, 'parameters.frontThickness.values[0]', /between 0.4 and 5/],
    [{ frontThickness: { values: [2.5, 1.8], defaults } }, 'parameters.frontThickness.values[1]', /above the value before it/],
    [{ frontThickness: { values: [1.8, 1.8], defaults } }, 'parameters.frontThickness.values[1]', /above the value before it/],
    [{ frontThickness: { min: 1.8, values: [1.8], defaults } }, 'parameters.frontThickness.values', /a range \(min, max\) or a list \(values\), not both/],
    [{ frontThickness: { values: [], defaults } }, 'parameters.frontThickness.values', /needs at least one value/],
    [{ frontThickness: { values: [1.8, 2.5], defaults: { wardrobe: 1.8, kitchen: 2.0 } } }, 'parameters.frontThickness.defaults.kitchen', /must be one of the listed values/],
    [{ liftPresetWidth: { values: [600] } }, 'parameters.liftPresetWidth.values', /a value read at creation takes a range/],
  ];
  for (const [parameters, path, message] of cases) {
    const problems = problemsOf(parameters);
    assert.ok(problems.some(problem => problem.startsWith(path + ': ') && message.test(problem)), `${JSON.stringify(parameters)}: ${problems.join('; ')}`);
    assert.throws(() => parseBusinessProfile({ schemaVersion: 1, parameters }), (error: unknown) => error instanceof ZodError
      && error.issues.some(issue => issue.path.map(String).join('.').replace(/\.(\d+)(?=\.|$)/g, '[$1]') === path && message.test(issue.message)),
    JSON.stringify(parameters));
  }
});

test('a new piece that starts outside the listed values needs a default', () => {
  // A new wardrobe's fronts are 1.8 cm, a new kitchen unit's 1.6 cm: both left out of [2, 2.5].
  assert.deepEqual(pathsOf({ frontThickness: { values: [2, 2.5] } }),
    ['parameters.frontThickness.defaults.wardrobe', 'parameters.frontThickness.defaults.kitchen']);
  assert.match(problemsOf({ frontThickness: { values: [2, 2.5] } })[0]!, /outside the business values/);
  assert.deepEqual(pathsOf({ frontThickness: { values: [2, 2.5], defaults: { wardrobe: 2, kitchen: 2.5 } } }), []);
});

test('a pair that may not exceed its partner reads a list by its first and last value', () => {
  const low = { values: [200, 250], defaults: { wardrobe: 200 } }, high = { values: [180, 190], defaults: { wardrobe: 190 } };
  assert.deepEqual(pathsOf({ drawerMinHeight: low, drawerMaxHeight: high }),
    ['parameters.drawerMinHeight.defaults.wardrobe', 'parameters.drawerMinHeight.values[0]']);
  assert.deepEqual(pathsOf({ drawerMinHeight: low, drawerMaxHeight: { values: [190, 300], defaults: { wardrobe: 300 } } }), []);
  assert.deepEqual(pathsOf({ drawerMinHeight: { min: 200, max: 250, defaults: { wardrobe: 200 } }, drawerMaxHeight: high }),
    ['parameters.drawerMinHeight.defaults.wardrobe', 'parameters.drawerMinHeight.min']);
});
