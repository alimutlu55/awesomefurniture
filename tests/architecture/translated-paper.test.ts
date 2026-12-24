import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { afterEach, test } from 'node:test';
import type { Sheet } from '../../src/basics/domain/drawings/drawing';
import { knownDecors } from '../../src/catalogue/domain/materials/decor-catalog';
import { browseMaterials } from '../../src/catalogue/domain/materials/material-browser';
import { fileNameOf } from '../../src/documents/presentation/file-name';
import { hardwareWords } from '../../src/documents/presentation/make/hardware-words';
import { words } from '../../src/documents/presentation/paper-marks';
import { withLetters } from '../../src/documents/presentation/pdf-letters';
import { marksToPdf } from '../../src/documents/presentation/pdf-writer';
import { translatedSheet } from '../../src/documents/presentation/translated-sheet';
import { setLanguage, translate, translateInSense } from '../../src/kit/presentation/i18n/language';
import { APP_LANGUAGES } from '../../src/kit/presentation/i18n/languages';
import { translateMessage } from '../../src/kit/presentation/i18n/message';
import { PLATFORM_STUDIO } from '../helpers/platform-catalog';

/** What leaves the app in the person's language: drawings, lists, PDFs and their names. */

afterEach(() => setLanguage('en', false));

test('a word is said in the sense it is meant, also inside a sentence', async () => {
  await setLanguage('de', false);
  assert.equal(translate('Back'), 'Zurück');
  assert.equal(translateInSense('Back', 'board'), 'Rückwand');
  assert.equal(translateInSense('Connect · Back', 'board'), 'Verbinden · Rückwand', 'the parts of a line are meant as the line is');
  assert.equal(translate('W1 Back must hold 120 kg (people sitting), 155% of its limit'), 'W1 Rückwand muss tragen: 120 kg (sitzende Personen), 155 % des Grenzwerts');
});

test('the parts of a line are told apart before the words an "and" joins', () => {
  const messages = { 'Edge, {0:ui}: {1:ui}': 'Kante, {0}: {1}', 'both ends: {0:ui}': 'beide Enden: {0}', front: 'vorn', above: 'oben', below: 'unten',
    'above and below': 'beidseitig', '{0:ui} and {1:ui}': '{0} und {1}' };
  assert.equal(translateMessage('Edge, front: above; both ends: above and below', messages, 'de'), 'Kante, vorn: oben; beide Enden: beidseitig');
});

test('a sentence that begins with what the person typed keeps its first letter', async () => {
  await setLanguage('tr', false);
  assert.equal(translate('A new code is on its way to ilker@example.com.'), 'ilker@example.com adresine yeni bir kod gönderildi.');
});

test('a drawing sheet is said in the language, its boards as boards', async () => {
  const sheet: Sheet = { number: 1, title: 'Cutting list', views: [], pieces: [], checks: [],
    table: { columns: ['Mark', 'Part', 'Note'], rows: [['W1', 'Back', 'Back']], numeric: [], boards: 1, notes: [] } };
  await setLanguage('de', false);
  const { title, table } = translatedSheet(sheet);
  assert.equal(title, 'Zuschnittliste');
  assert.deepEqual(table!.rows, [['W1', 'Rückwand', 'Zurück']]);
  assert.deepEqual(table!.columns.slice(1), ['Teil', 'Hinweis']);
});

test('hardware is named with its size, and files with plain letters', async () => {
  await setLanguage('pl', false);
  assert.equal(hardwareWords({ name: 'Connector screw', size: '7 × 50 mm' }), 'Konfirmat 7 × 50 mm');
  assert.equal(fileNameOf('Łóżko, Świerk żółty'), 'lozko-swierk-zolty');
  assert.equal(fileNameOf('Schränke, Größe'), 'schranke-grosse');
  assert.equal(fileNameOf('Işık Çekmece İki'), 'isik-cekmece-iki');
});

test('a PDF carries Polish and Turkish letters when its text has them, and only then', async () => {
  const pdf = async (text: string) => Buffer.from(await withLetters(letters =>
    marksToPdf([[words({ x: 10, y: 10 }, text, 'note')]], { w: 420, h: 297 }, text, 'Studio', [], letters))).toString('latin1');
  assert.ok(!(await pdf('Rückwand, façade')).includes('/FontFile2'));
  const polish = await pdf('Półka żółta');
  assert.ok(polish.includes('/FontFile2') && polish.includes('/zdotaccent'));
  assert.ok((await pdf('Çekmece ışığı')).includes('/FontFile2'));
  await assert.rejects(withLetters(() => { throw new Error('broken'); }), /broken/, 'any other failure is passed on');
});

test('every finish has a name of its own in every language, and is found by it', () => {
  const decors = knownDecors(PLATFORM_STUDIO), names = [...new Set(decors.map(d => d.name))];
  for (const { code } of APP_LANGUAGES.filter(language => language.code !== 'en')) {
    const messages = JSON.parse(readFileSync(`src/kit/presentation/i18n/locales/${code}.json`, 'utf8')) as Record<string, string>;
    const shown = (name: string) => translateMessage(name, messages, code), all = names.map(shown);
    assert.deepEqual(all.filter((name, i) => all.indexOf(name) !== i), [], `${code}: two finishes under one name`);
    const walnut = shown('Walnut').toLowerCase().normalize('NFD').replace(/\p{M}/gu, '');
    assert.ok(browseMaterials(decors, 'fronts', walnut, 'all', shown).length > 1, `${code}: ${walnut}`);
  }
});
