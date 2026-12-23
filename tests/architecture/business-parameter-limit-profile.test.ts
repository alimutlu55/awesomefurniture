import { PLATFORM_STUDIO } from '../helpers/platform-catalog';
import assert from 'node:assert/strict';
import test from 'node:test';
import { ZodError } from 'zod';
import { checkParameterChoice } from '../../src/setup/domain/business-profile';
import { studioContext } from '../../src/catalogue/domain/studio-context';
import { resolveCatalog } from '../../src/setup/domain/resolve-catalog';
import { allows, limitText, limitValues, type ParameterLimit } from '../../src/catalogue/domain/construction/parameter-limit';
import { parameter } from '../../src/furniture/domain/construction/parameters';
import { parameterDesigns } from '../fixtures/parameter-designs';
import { parseBusinessProfile } from '../../src/setup/infrastructure/serialization/business-profile-codec';
import { completeProfile } from '../helpers/complete-profile';

/** B69: a business's limit on a setting is a range or a list; the profile check refuses a bad list at its path. */

const problemsOf = (parameters: Record<string, unknown>) => {
  const result = resolveCatalog(completeProfile({ parameters }) as never, { business: 'limits' });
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
  assert.deepEqual(checkParameterChoice(fronts, { values: [1.8, 2.5], defaults: { wardrobe: 1.8, kitchen: 1.8 } }, PLATFORM_STUDIO), []);
  // A new kitchen unit's reveal is 3 mm (its hinge's): left out of [2, 4], it needs a default.
  assert.deepEqual(pathsOf({ frontReveal: { values: [2, 4] } }), ['parameters.frontReveal.defaults.kitchen']);
  const reveal = { values: [2, 4], defaults: { kitchen: 2 } };
  assert.deepEqual(problemsOf({ frontReveal: reveal }), []);
  const parsed = parseBusinessProfile(completeProfile({ parameters: { frontReveal: reveal } }));
  // B91: complete, it states the wardrobe's 2 mm too.
  assert.deepEqual(parsed.parameters?.frontReveal, { values: [2, 4], defaults: { wardrobe: 2, kitchen: 2 } });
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
    assert.throws(() => parseBusinessProfile(completeProfile({ parameters })), (error: unknown) => error instanceof ZodError
      && error.issues.some(issue => issue.path.map(String).join('.').replace(/\.(\d+)(?=\.|$)/g, '[$1]') === path && message.test(issue.message)),
    JSON.stringify(parameters));
  }
});

test('a new piece that starts outside the listed values needs a default among them', () => {
  // A new wardrobe's reveal is 2 mm, a new kitchen unit's 3 mm: only the wardrobe is left out of [3, 4]. B91: a complete
  // profile states the 2 mm, which the list refuses; "unsaved" is no number either, so it needs one among the values.
  assert.deepEqual(pathsOf({ frontReveal: { values: [3, 4] } }), ['parameters.frontReveal.defaults.wardrobe']);
  assert.match(problemsOf({ frontReveal: { values: [3, 4] } })[0]!, /must be one of the listed values/);
  assert.match(checkParameterChoice(parameter('frontThickness'), { values: [2.2], defaults: { wardrobe: 'unsaved', kitchen: 2.2 } }, PLATFORM_STUDIO)[0]!.message,
    /starts at 1.6 cm, outside the business values/);
  assert.deepEqual(pathsOf({ frontReveal: { values: [3, 4], defaults: { wardrobe: 3 } } }), []);
});

test('a pair that may not exceed its partner reads a list by its first and last value', () => {
  const low = { values: [200, 250], defaults: { wardrobe: 200, kitchen: 200 } }, high = { values: [180, 190], defaults: { wardrobe: 190, kitchen: 190 } };
  assert.deepEqual(pathsOf({ drawerMinHeight: low, drawerMaxHeight: high }),
    ['parameters.drawerMinHeight.defaults.wardrobe', 'parameters.drawerMinHeight.defaults.kitchen', 'parameters.drawerMinHeight.values[0]']);
  assert.deepEqual(pathsOf({ drawerMinHeight: low, drawerMaxHeight: { values: [190, 300], defaults: { wardrobe: 300, kitchen: 300 } } }), []);
  assert.deepEqual(pathsOf({ drawerMinHeight: { min: 200, max: 250, defaults: { wardrobe: 200, kitchen: 200 } }, drawerMaxHeight: high }),
    ['parameters.drawerMinHeight.defaults.wardrobe', 'parameters.drawerMinHeight.defaults.kitchen', 'parameters.drawerMinHeight.min']);
});

test('a listed board stock must be one an offered material comes in for its zone (D4)', () => {
  // The platform's carcass materials come in 18 and 25 mm: 22 mm is no carcass stock.
  assert.deepEqual(problemsOf({ carcassThickness: { values: [18, 22] } }),
    ['parameters.carcassThickness.values[1]: 22 mm is not a stock any offered material comes in for carcass']);
  assert.deepEqual(problemsOf({ carcassThickness: { values: [18, 25] } }), []);
  // Fronts are listed in cm and come in 6 and 18 mm: 1.8 is a stock, 2.5 is not.
  assert.deepEqual(problemsOf({ frontThickness: { values: [1.8, 2.5], defaults: { wardrobe: 1.8, kitchen: 1.8 } } }),
    ['parameters.frontThickness.values[1]: 25 mm is not a stock any offered material comes in for fronts']);
  // A range is not checked: its stock is chosen when it is read.
  assert.deepEqual(problemsOf({ carcassThickness: { min: 18, max: 25 } }), []);
});

test('a list that is not a list is refused at its path, with defaults, and nothing throws', () => {
  const problems = problemsOf({ frontReveal: { values: 5, defaults: { wardrobe: 2 } } });
  assert.ok(problems.some(problem => problem.startsWith('parameters.frontReveal.values: ')), problems.join('; '));
});

test('a limit that leaves a buildable piece no value is the studio\'s refusal, naming the hardware', () => {
  const result = resolveCatalog(completeProfile({ studio: { name: 'Thick Fronts' },
    parameters: { frontThickness: { min: 2.4, max: 2.6, defaults: { wardrobe: 2.4, kitchen: 2.4 } } } }) as never, { business: 'thick' });
  assert.ok(result.ok, result.ok ? '' : result.problems.map(p => `${p.path}: ${p.message}`).join('; '));
  // The fridge preset's appliance kit holds fronts up to 2.2 cm: none of 2.4–2.6, though the piece takes 1.6–2.2.
  const fridge = parameterDesigns()['kitchen-preset:fridge']!;
  const limits = studioContext(result.catalog).limits;
  assert.deepEqual(limits.refusal(PLATFORM_STUDIO, 'frontThickness', fridge, 2), {
    reason: 'not-offered',
    message: 'Thick Fronts: Front thickness is 2.4–2.6 cm here, and this piece cannot be built with any of it (applianceKit).',
  });
});
