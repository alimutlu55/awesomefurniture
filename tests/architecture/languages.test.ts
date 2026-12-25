import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { layerOf, sourceFiles } from '../../scripts/architecture/source.mjs';
import { APP_LANGUAGES, chooseLanguage, supportedLanguage } from '../../src/kit/presentation/i18n/languages';
import { SLOT, translateMessage, untranslated } from '../../src/kit/presentation/i18n/message';

test('explicit and saved languages take precedence over regional browser preferences', () => {
  assert.equal(chooseLanguage('de', 'pl', ['fr-FR']), 'de');
  assert.equal(chooseLanguage(null, 'en', ['tr-TR']), 'en');
  assert.equal(chooseLanguage('unsupported', null, ['ja-JP', 'pt-BR']), 'pt');
  assert.equal(chooseLanguage(null, null, ['ja-JP']), 'en');
  assert.equal(supportedLanguage('PL-pl'), 'pl');
  assert.equal(supportedLanguage('__proto__'), null);
});

test('each language has matching messages and preserves every interpolation slot', () => {
  let keys: string[] | null = null;
  for (const { code } of APP_LANGUAGES.filter(language => language.code !== 'en')) {
    const messages = JSON.parse(readFileSync(`src/kit/presentation/i18n/locales/${code}.json`, 'utf8')) as Record<string, string>;
    const next = Object.keys(messages).sort();
    if (keys) assert.deepEqual(next, keys, code); else keys = next;
    for (const [source, target] of Object.entries(messages)) {
      assert.ok(target.trim(), `${code}: ${source}`);
      assert.deepEqual([...target.matchAll(/\{\d+\}/g)].map(m => m[0]).sort(),
        [...source.matchAll(SLOT)].map(m => `{${m[1]}}`).sort(), `${code}: ${source}`);
      assert.ok(!/<\/?(?:script|style|img|a|div)\b/.test(target), 'Translation is text, never executable markup');
    }
    for (const message of ['Language', 'Auto design', 'New design', 'Your designs', 'Technical drawings', 'Sign in', 'Buy credits', 'Width', 'Close']) {
      assert.ok(messages[message], `${code}: essential workflow missing ${message}`);
    }
  }
});

test('exact translation preserves whitespace, technical values and unknown messages', () => {
  const messages = { Width: 'Szerokość', 'Edited {0}': 'Edytowano {0}', 'Delete “{0}”?': 'Usunąć „{0}”?', 'Part (A) {0}': 'Część (A) {0}' };
  assert.equal(translateMessage('  Width\n', messages), '  Szerokość\n');
  assert.equal(translateMessage('240.5 cm', messages), '240.5 cm');
  assert.equal(translateMessage('My furniture named Width', messages), 'My furniture named Width');
  assert.equal(translateMessage('Edited 28.10.2026', messages), 'Edytowano 28.10.2026');
  assert.equal(translateMessage('Delete “<my design>”?', messages), 'Usunąć „<my design>”?');
  assert.equal(translateMessage('Part (A) 240', messages), 'Część (A) 240');
  assert.equal(translateMessage('Part XA 240', messages), 'Part XA 240');
  assert.equal(translateMessage('Width', {}), 'Width');
  assert.equal(translateMessage('constructor', {}), 'constructor');
  const counted = { '{0:n} credits': 'Kredyty: {0}' };
  assert.equal(translateMessage('Get credits', counted), 'Get credits');
  assert.equal(translateMessage('1,200 credits', counted), 'Kredyty: 1,200');
  assert.equal(translateMessage('Look: Midday', { 'Look: {0:ui}': 'Wygląd: {0}', Midday: 'Południe' }), 'Wygląd: Południe');
});

test('a text put together from known parts is said whole or its unknown parts are named', () => {
  const messages = { 'Oak': 'Eiche', 'Left side': 'Linke Seite', 'eased': 'gebrochen', 'polished': 'poliert', '{0:ui} and {1:ui}': '{0} und {1}', 'Shelf {0:n}': 'Boden {0}',
    '{0:ui board} is loose': '{0} ist lose', '{0:mark}: {1:ui} is too low.': '{0}: {1} ist zu niedrig.', 'Try it.': 'Probieren Sie es.' };
  const say = (text: string) => [translateMessage(text, messages, 'de'), untranslated(text, messages, 'de')] as const;
  assert.deepEqual(say('Oak · 12 mm · Shelf 3'), ['Eiche · 12 mm · Boden 3', []]);
  assert.deepEqual(say('eased and polished'), ['gebrochen und poliert', []]);
  assert.deepEqual(say('eased and gilded'), ['eased and gilded', ['eased and gilded']], 'half a text is not said in two languages');
  assert.deepEqual(say('W1: Left side is too low. Try it.'), ['W1: Linke Seite ist zu niedrig. Probieren Sie es.', []]);
  assert.deepEqual(say('W1: Left side is too low. Call us.')[1], ['Call us.']);
  assert.deepEqual(say('240 × 60 × 58 cm'), ['240 × 60 × 58 cm', []]);
});

test('nothing in the interface is looked up by its words: in another language it is not found, and stays hidden', () => {
  const files = sourceFiles('src').filter(file => layerOf(file) === 'presentation');
  assert.ok(files.length > 100);
  assert.deepEqual(files.filter(file => /\[(aria-label|title|placeholder)[*^$~|]?=/.test(readFileSync(file, 'utf8'))), []);
});

test('no markup is built from words that are shown already: they are translated by then, and would be translated twice', () => {
  const files = sourceFiles('src').filter(file => layerOf(file) === 'presentation');
  assert.deepEqual(files.filter(file => /innerHTML = [^;]*\.(?:textContent|innerText)\b/.test(readFileSync(file, 'utf8'))), []);
});

test('a panel is headed by the very word on its button', () => {
  for (const { code } of APP_LANGUAGES.filter(language => language.code !== 'en')) {
    const messages = JSON.parse(readFileSync(`src/kit/presentation/i18n/locales/${code}.json`, 'utf8')) as Record<string, string>;
    for (const word of ['Size', 'Fittings', 'Fronts', 'Finish'])
      assert.equal(messages[`${word} (tool)`], undefined, `${code}: "${word}" has no second word for its button`);
  }
});

test('the sections of the settings panel are found by a mark, never by the words of their headings', () => {
  const page = readFileSync('src/editor/presentation/editor.html', 'utf8'), panel = page.slice(page.indexOf('id="left-body"'), page.indexOf('</aside>', page.indexOf('id="left-body"')));
  const headings = panel.match(/<h2\b[^>]*>/g) ?? [];
  assert.ok(headings.length);
  for (const heading of headings) assert.match(heading, /data-wardrobe-section="/);
});
