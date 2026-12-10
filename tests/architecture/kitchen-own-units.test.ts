import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { ZodError } from 'zod';
import { KITCHEN_UNITS, kitchenUnit } from '../../src/domain/kitchen/kitchen-units';
import { KITCHEN_UNIT_TYPES } from '../../src/domain/kitchen/kitchen-unit-types';
import { resolveCatalog } from '../../src/domain/catalog/resolve-catalog';
import { deserializeBusinessProfile } from '../../src/infrastructure/serialization/business-profile-codec';

/** B73: a business's own kitchen unit types. */

const kitchenStudio = JSON.parse(readFileSync(new URL('../fixtures/businesses/kitchen-studio.json', import.meta.url), 'utf8')) as {
  collections: Record<string, Record<string, unknown>>;
};
const B45 = { id: 'b45', name: 'Base 45', code: 'B45', basedOn: 'base', widthCm: 45 };
/** kitchen-studio with `units` as its `kitchen-units` choice. */
const resolveWith = (units: Record<string, unknown>) => {
  const profile = structuredClone(kitchenStudio);
  profile.collections['kitchen-units'] = { ...profile.collections['kitchen-units'], ...units };
  return resolveCatalog(deserializeBusinessProfile(JSON.stringify(profile)), { business: 'kitchen-studio' });
};
const pathOf = (path: readonly PropertyKey[]) => path.map(part => typeof part === 'number' ? `[${part}]` : `.${String(part)}`).join('').slice(1);
/** What loading the profile refuses (the codec's shape check, or the resolver), each as `path: message`. */
const problemsOf = (units: Record<string, unknown>): string[] => {
  try {
    const result = resolveWith(units);
    return result.ok ? [] : result.problems.map(p => `${p.path}: ${p.message}`);
  } catch (error) {
    if (!(error instanceof ZodError)) throw error;
    return error.issues.map(issue => `${pathOf(issue.path)}: ${issue.message}`);
  }
};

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

test('own unit types · the platform types are the registry\'s units, each its own unit', () => {
  assert.deepEqual(KITCHEN_UNIT_TYPES.map(type => [type.id, type.unit, type.name, type.description]),
    KITCHEN_UNITS.map(unit => [unit.key, unit.key, unit.name, unit.description]));
  for (const type of KITCHEN_UNIT_TYPES) assert.equal(type.code, undefined);
});

test('own unit types · an own unit resolves to its base unit under its own id, name, code and size', () => {
  const result = resolveWith({ own: [B45] });
  assert.ok(result.ok, JSON.stringify(result.ok || result.problems));
  const units = result.catalog.collections.get('kitchen-units'), entry = units.get('b:kitchen-studio:b45');
  assert.ok(entry);
  assert.equal(entry.layer, 'own');
  assert.equal(entry.label, 'Base 45');
  assert.deepEqual(entry.item, {
    id: 'b:kitchen-studio:b45', unit: 'base', name: 'Base 45', description: kitchenUnit('base').description, code: 'B45', ownSize: { w: 45 },
  });
  assert.deepEqual(units.offered.map(e => e.id), ['base', 'upper', 'tall', 'b:kitchen-studio:b45']);
  const described = resolveWith({ own: [{ ...B45, description: 'Narrow base', heightCm: 80, depthCm: 50 }] });
  assert.ok(described.ok);
  const item = described.catalog.collections.get('kitchen-units').get('b:kitchen-studio:b45')!.item;
  assert.equal(item.description, 'Narrow base');
  assert.deepEqual(item.ownSize, { w: 45, h: 80, d: 50 });
  const plain = resolveWith({ own: [{ id: 'plain', name: 'Plain', basedOn: 'upper' }] });
  assert.ok(plain.ok);
  const bare = plain.catalog.collections.get('kitchen-units').get('b:kitchen-studio:plain')!.item;
  assert.equal(bare.code, undefined, 'no code: none');
  assert.deepEqual(bare.ownSize, {});
});

test('own unit types · a size outside the base unit\'s range is refused by path', () => {
  const [min, max] = kitchenUnit('base').sizes.w;
  assert.deepEqual(problemsOf({ own: [{ ...B45, widthCm: max + 10 }] }),
    [`collections.kitchen-units.own[0].widthCm: must be between ${min} and ${max} for a Base cabinet`]);
  const [, upperMax] = kitchenUnit('upper').sizes.d;
  assert.deepEqual(problemsOf({ own: [{ ...B45, basedOn: 'upper', depthCm: upperMax + 5 }] }),
    [`collections.kitchen-units.own[0].depthCm: must be between ${kitchenUnit('upper').sizes.d[0]} and ${upperMax} for a Wall cabinet`]);
  assert.deepEqual(problemsOf({ own: [{ id: 'sink', name: 'Sink 80', basedOn: 'sink-top', widthCm: 80 }] }),
    ['collections.kitchen-units.own[0].widthCm: a Sink keeps its own size: leave it out']);
  assert.deepEqual(problemsOf({ own: [{ id: 'sink', name: 'Sink S80', code: 'S80', basedOn: 'sink-top' }] }), [], 'an unsized unit with no size is fine');
});

test('own unit types · each field is checked by path', () => {
  const problems = problemsOf({ own: [{ ...B45, basedOn: 'nope' }] });
  assert.equal(problems.length, 1);
  assert.match(problems[0]!, /^collections\.kitchen-units\.own\[0\]\.basedOn/);
  assert.match(problemsOf({ own: [{ ...B45, code: 'A-VERY-LONG-CODE' }] })[0]!, /^collections\.kitchen-units\.own\[0\]\.code/);
  assert.match(problemsOf({ own: [{ ...B45, name: undefined }] })[0]!, /^collections\.kitchen-units\.own\[0\]\.name/);
  assert.match(problemsOf({ own: [{ ...B45, colour: 'red' }] })[0]!, /^collections\.kitchen-units\.own\[0\]\.colour/);
});
