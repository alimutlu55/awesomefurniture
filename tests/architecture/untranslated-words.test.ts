import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { SLOT, uiWords } from '../../scripts/architecture/ui-words.mjs';
import { HARDWARE } from '../../src/catalogue/domain/hardware/hardware-registry';
import { platformCatalog } from '../../src/setup/domain/platform-catalog';
import { untranslated } from '../../src/kit/presentation/i18n/message';

/** German stands for all: every language has the same texts (languages.test.ts). */
const messages: Record<string, string> = JSON.parse(readFileSync('src/kit/presentation/i18n/locales/de.json', 'utf8'));
const known = Object.keys(messages), said = (text: string) => !untranslated(text, messages, 'de').length;

/** What a value put into a text may be: a number, a thing, a size, or nothing. */
const VALUES = ['12', 'Drawer', '12 cm', ''];
const literal = (text: string) => text.replace(/[\\^$.*+?()[\]{}|]/g, '\\$&');
/** Whether some way of filling a sentence's slots is translated: "Move it to the {left}". */
const filled = (sentence: string) => {
  const any = new RegExp(`^${sentence.split(SLOT).map(literal).join('.*')}$`);
  return known.some(key => any.test(key));
};
/** Notes put after a text, one or none of each: "D2 Plinth 100 · 18mm board{ · set back 50}{ · 3 mm reveal}". */
const ADDED = new RegExp(`${SLOT}{2,}$`);
const SENTENCES = /(?<=[.!?]\u0001?) (?=\u0001)|(?<=[.!?\u0001]) (?=[A-Z])/;
const read = (text: string) => VALUES.some(value => said(text.replaceAll(SLOT, value).replace(/\s+/g, ' ').replace(/^[ ·,]+|[ ·,]+$/g, '')))
  || filled(text) || text.split(SENTENCES).every(sentence => said(sentence.replaceAll(SLOT, '12')) || filled(sentence));
const translated = (text: string) => read(text) || read(text.replace(ADDED, ''));

/** Words that are the same everywhere: makers of paint, languages, boards and file formats by name, paper, and what no person reads. */
const SAME_EVERYWHERE = /^(?:English|Deutsch|Français|Español|Polski|Português|Türkçe|Flügger|Jotun|Tikkurila|Farrow & Ball|Dulux|MDF|HDF|Comparison|\u0001 · A3 · mm\u0001|Flügger, Jotun, S1002-Y50R|CNC DXF|WoodWOP|Biesse|AI assistants: .*|:host.*|dialog\{.*)$/s;

test('every text the app shows has words in every language', () => {
  const missing = uiWords().filter(({ text }) => !SAME_EVERYWHERE.test(text) && !translated(text))
    .map(({ file, line, text }) => `${file}:${line} ${text.replaceAll(SLOT, '{}')}`);
  assert.deepEqual(missing, [], 'add these to src/kit/presentation/i18n/locales, in all six languages');
});

/** What a person reads of an item: its name, what it is for, how it is sized. */
const READ = new Set(['name', 'label', 'description', 'use', 'size', 'itemName', 'frontName', 'frontLabel', 'smallItemsLabel', 'addLabel', 'sizeLabel', 'short', 'layout', 'edgeBandingSpec']);
/** Every text of `value` that a person reads, whatever it is kept in. */
function* readOf(value: unknown, field = '', seen = new Set<unknown>()): Generator<string> {
  if (typeof value === 'string') { if (READ.has(field) && /^\p{Lu}\p{L}| /u.test(value)) yield value; return; }
  if (!value || typeof value !== 'object' || seen.has(value)) return;
  seen.add(value);
  if (Symbol.iterator in value) for (const one of value as Iterable<unknown>) yield* readOf(one, field, seen);
  else for (const [key, one] of Object.entries(value)) yield* readOf(one, key, seen);
}

test('every item of the catalog is named in every language', () => {
  const { collections } = platformCatalog();
  const texts = new Set(collections.list.flatMap(({ known }) => [...readOf(known)]));
  assert.ok(texts.size > 500);
  assert.deepEqual([...texts].filter(text => !said(text)), []);
});

test('every piece of hardware says what it is and how it is fitted in every language', () => {
  const texts = new Set(HARDWARE.flatMap(({ name, display: { listLine, make }, assembly: { cue, cutWith, tightenWith, instructions } }) =>
    [name, listLine.label, make?.name, cue, cutWith, tightenWith, instructions?.title, instructions?.fix ?? instructions?.place ?? instructions?.summary].flatMap(text => text ?? [])));
  assert.deepEqual([...texts].filter(text => !said(text)), []);
});
