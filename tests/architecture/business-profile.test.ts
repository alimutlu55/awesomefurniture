import assert from 'node:assert/strict';
import test from 'node:test';
import { businessParameters, checkCollectionShape, checkParameterChoice } from '../../src/domain/catalog/business-profile';
import { collection } from '../../src/domain/catalog/collections';
import { parameter } from '../../src/domain/construction/parameters';
import { FURNITURE } from '../../src/domain/furniture/furniture';
import { APP_LANGUAGES } from '../../src/domain/language/app-languages';
import { APP_LANGUAGES as presentationLanguages } from '../../src/presentation/i18n/languages';

test('business defaults belong to workshop standards that apply to a new piece', () => {
  const parameters = businessParameters();
  assert.deepEqual(parameters.map(parameter => parameter.key), [
    'plinthHeight', 'cornerStrip', 'frontThickness', 'worktopThickness', 'carcassThickness', 'shelfThickness',
  ]);
  const newPieces = FURNITURE.map(module => module.newDesign());
  for (const parameter of parameters) {
    assert.ok(newPieces.some(piece => parameter.appliesTo(piece)), parameter.key);
  }
});

test('the domain keeps the original presentation language list and order', () => {
  assert.strictEqual(APP_LANGUAGES, presentationLanguages);
  assert.deepEqual(APP_LANGUAGES, [
    { code: 'en', name: 'English' }, { code: 'de', name: 'Deutsch' }, { code: 'fr', name: 'Français' },
    { code: 'es', name: 'Español' }, { code: 'pl', name: 'Polski' }, { code: 'pt', name: 'Português' }, { code: 'tr', name: 'Türkçe' },
  ]);
});

test('parameter choices are checked against the workshop range and the new piece', () => {
  const carcass = parameter('carcassThickness');
  assert.deepEqual(checkParameterChoice(carcass, { min: 18, max: 22, defaults: { wardrobe: 19 } }), []);
  assert.deepEqual(checkParameterChoice(carcass, { min: 19, max: 22, defaults: { wardrobe: 18, kitchen: 19, other: 19 } })
    .map(problem => problem.path), ['defaults.wardrobe', 'defaults.kitchen', 'defaults.other']);
});

test('collection shape validates slots and kind applicability independently of item availability', () => {
  const materials = collection('materials');
  assert.deepEqual(checkCollectionShape(materials, { allow: ['no-such-item'], defaults: { fronts: { kitchen: 'unknown' } } }), []);
  assert.deepEqual(checkCollectionShape(materials, { own: [], defaults: { unknown: {}, worktop: { wardrobe: 'unknown' } } })
    .map(problem => problem.path), ['own', 'defaults.unknown', 'defaults.worktop.wardrobe']);
});
