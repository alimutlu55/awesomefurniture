import { test } from 'node:test';
import assert from 'node:assert/strict';
import { frontStyleIssues, frontStyleKeys } from '../../scripts/architecture/front-styles.mjs';
import { parseSource } from '../../scripts/architecture/source.mjs';

/** B20: check:architecture rule 10. A planted style key or a style's number read by name fails outside the registry. */
const keys = frontStyleKeys();
const issues = (file: string, text: string) => frontStyleIssues(parseSource(file, text), keys);

test('front style guard · it reads every platform style and geometry key', () => {
  for (const key of ['slab', 'shaker', 'profiled', 'rail', 'grip', 'grooved', 'slatted', 'louvre', 'framed-infill', 'aluminium-frame', 'raised', 'arched', 'mock-inframe']) {
    assert.ok(keys.has(key), key);
  }
});

test('front style guard · a planted key or number fails outside the registry', () => {
  const file = 'src/presentation/editor/door-mode.ts';
  for (const snippet of [
    "const fronts = { style: 'shaker' };", "if (design.fronts?.style === 'rail') draw();", "withFrontStyle(design, 'profiled');",
    "commands.setLeafStyle('0.0.0', 'slab');", "const preset = { frontStyle: 'shaker' };", "if (style.geometry !== 'slatted') return;",
    "const stile = frontNumber(style.numbers, 'stileMm');", 'const stile = style.numbers.stileMm;', "const recess = style.numbers['recessMm'];",
  ]) assert.equal(issues(file, snippet).length, 1, snippet);
});

test('front style guard · the registry, the geometries and their drawings may; other uses of the same words are not keys', () => {
  for (const file of ['src/domain/wardrobe/front-styles.ts', 'src/domain/wardrobe/front-geometries.ts', 'src/domain/wardrobe/front-geometries-slats.ts',
    'src/presentation/viewport/front-style-geometry.ts', 'src/presentation/viewport/front-slats-3d.ts', 'src/presentation/editor/front-style-art.ts']) {
    assert.deepEqual(issues(file, "const s = { style: 'shaker' }; frontNumber(n, 'stileMm');"), [], file);
  }
  const file = 'src/domain/wardrobe/fittings.ts';
  for (const snippet of ["if (k === 'rail') hang();", "materials.frontProfile = 'slab';", "const decor = { name: 'Shaker oak' };",
    'for (const f of g.numbers) check(style.numbers[f.key]);', 'const n = style.numbers;']) {
    assert.deepEqual(issues(file, snippet), [], snippet);
  }
});
