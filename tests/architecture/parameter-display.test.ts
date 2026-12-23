import test from 'node:test';
import assert from 'node:assert/strict';
import { PARAMETERS, parameter } from '../../src/furniture/domain/construction/parameters';
import { numberField } from '../../src/catalogue/domain/construction/field-descriptors';
import { onStep } from '../../src/basics/domain/construction/step-grid';
import { LENGTH_UNITS } from '../../src/basics/domain/geometry/length-units';
import { fromShown, parameterDisplay, toShown } from '../../src/kit/presentation/parameter-display';

/** A parameter's value in the studio's length unit (B56). The domain keeps cm and mm; this is display only. */
const field = (key: Parameters<typeof parameter>[0]) => numberField(parameter(key));

test('display · under inches, a cm length shows in inches and reads back in cm', () => {
  const plinth = field('plinthHeight');
  assert.equal(toShown(10, plinth, 'in'), 3.94);
  assert.equal(fromShown(3.94, plinth, 'in'), 10);
  assert.equal(parameterDisplay(plinth, 'in').suffix, 'in');
});

test('display · under inches, an mm length shows in inches and reads back in mm', () => {
  const rail = field('railDrop');
  assert.equal(toShown(60, rail, 'in'), 2.36);
  assert.equal(fromShown(2.36, rail, 'in'), 60);
});

test('display · a board stock thickness stays in whole millimetres in every unit', () => {
  const carcass = field('carcassThickness');
  for (const { key } of LENGTH_UNITS) {
    assert.equal(toShown(19, carcass, key), 19, key);
    assert.equal(fromShown(19, carcass, key), 19, key);
    assert.deepEqual(parameterDisplay(carcass, key), { min: carcass.min, max: carcass.max, step: '1', suffix: 'mm' }, key);
  }
});

test('display · under millimetres and centimetres', () => {
  assert.equal(toShown(10, field('plinthHeight'), 'mm'), 100);
  assert.equal(fromShown(100, field('plinthHeight'), 'mm'), 10);
  assert.equal(toShown(60, field('railDrop'), 'cm'), 6);
  assert.equal(fromShown(6, field('railDrop'), 'cm'), 60);
  assert.equal(parameterDisplay(field('plinthHeight'), 'mm').suffix, 'mm');
  assert.equal(parameterDisplay(field('railDrop'), 'cm').suffix, 'cm');
});

test('display · a typed value is rounded to the parameter\'s platform step', () => {
  assert.equal(fromShown(3.95, field('plinthHeight'), 'in'), 10, '10.033 cm is 10.0 on a 0.1 cm step');
  assert.equal(fromShown(2.6, field('railDrop'), 'in'), 65, '66.04 mm is 65 on the rail drop\'s 5 mm step');
  assert.equal(fromShown(.43, field('backGrooveLip'), 'in'), 11, '10.92 mm is 11 on a 1 mm step');
  assert.equal(fromShown(3.24, field('sawKerf'), 'mm'), 3.2, 'the kerf keeps its 0.1 mm step');
});

test('display · the bounds follow the unit; the kerf\'s fine step stays typeable', () => {
  const plinth = field('plinthHeight'), mm = parameterDisplay(plinth, 'mm'), inch = parameterDisplay(plinth, 'in');
  assert.equal(mm.min, plinth.min * 10); assert.equal(mm.max, plinth.max * 10); assert.equal(mm.step, '1');
  assert.equal(inch.step, 'any');
  assert.equal(parameterDisplay(field('sawKerf'), 'mm').step, '0.1');
  assert.equal(parameterDisplay(field('sawKerf'), 'cm').step, '0.01');
});

test('display · every parameter\'s bounds round-trip in every unit', () => {
  for (const p of PARAMETERS) {
    const f = numberField(p);
    for (const { key } of LENGTH_UNITS) {
      for (const value of [f.min, f.max]) {
        const back = fromShown(toShown(value, f, key), f, key);
        assert.ok(onStep(back, f.min, f.step), `${p.key} ${value} under ${key}: ${back} is on its step`);
        // Inches show two decimals: within half a step of the shown number, the value reads back as it was.
        const tolerance = key === 'in' ? (p.unit === 'cm' ? .013 : .13) + f.step : 1e-9;
        assert.ok(Math.abs(back - value) <= tolerance, `${p.key} ${value} under ${key} reads back as ${back}`);
      }
    }
  }
});
