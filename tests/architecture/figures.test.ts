import test from 'node:test';
import assert from 'node:assert/strict';
import { plainNumber, withDecimalSign, withInches } from '../../src/kit/presentation/figures';
import { setLanguage } from '../../src/kit/presentation/i18n/language';
import { setLengthUnit } from '../../src/kit/presentation/length-unit-state';
import { typeCard } from '../../src/furniture/presentation/front-style-cards';
import { translate } from '../../src/kit/presentation/i18n/language';

test('a number has the decimal sign of the chosen language, and a mark, a version, a date or thousands stay as they are', async () => {
  assert.equal(withDecimalSign('126.1 cm'), '126.1 cm');
  await setLanguage('de', false);
  assert.equal(withDecimalSign('W 126.1 × 59.8 cm, Ø5.5, -1.5 and 0.032 m'), 'W 126,1 × 59,8 cm, Ø5,5, -1,5 and 0,032 m');
  for (const text of ['K4.1', 'v1.2', '28.10.2026', '1.250 €', 'U-702.9']) assert.equal(withDecimalSign(text), text);
  await setLanguage('en', false);
});

test('a number is read with either sign', () => {
  assert.deepEqual(['1,5', '1.5', ' 20 ', '', '-', 'abc', '1,2,3'].map(plainNumber), ['1.5', '1.5', '20', '', '', '', '']);
});

test('in inches a size in millimetres keeps its millimetres beside it, and in cm it stays as it is', () => {
  assert.equal(withInches('18 mm'), '18 mm');
  setLengthUnit('in');
  assert.equal(withInches('18 mm'), '0.71 in (18 mm)');
  assert.equal(withInches('600 × 720 × 18 mm'), '23.62 × 28.35 × 0.71 in (600 × 720 × 18 mm)');
  assert.equal(withInches('It is 3964 mm wide.'), 'It is 156.06 in (3964 mm) wide.');
  assert.equal(withInches('mm'), 'mm');
  setLengthUnit('cm');
});

test('a door type is named from its kind, never from a word that is translated already', async () => {
  assert.match(typeCard('glass'), /<span>Glass<\/span>/);
  await setLanguage('tr', false);
  assert.equal(translate('Glass'), 'Cam');
  await setLanguage('en', false);
});
