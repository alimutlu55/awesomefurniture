import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { editorSheets } from '../helpers/editor-sheets';

/** The editor's type and corner sizes, and its one chosen look (the accent): blue is for measuring and drawing only. */
const TYPE = new Set([11, 12, 12.5, 13, 13.5, 15, 16, 18, 22, 28]), CORNERS = new Set([0, 4, 8, 12, 16, 22, 28, 999]);
const sheets = editorSheets().map(file => ({ file, css: readFileSync(file, 'utf8') }));
const px = (text: string) => [...text.matchAll(/([\d.]+)px/g)].map(match => Number(match[1]));

test('editor text uses the type scale', () => {
  for (const { file, css } of sheets) {
    const sizes = [...css.matchAll(/font-size:\s*([\d.]+)px/g), ...css.matchAll(/[;{\s]font:\s*[^;}]*?([\d.]+)px/g)];
    for (const [rule, size] of sizes) assert.ok(TYPE.has(Number(size)), `${file}: ${rule.trim()} is not one of ${[...TYPE].join(', ')} px`);
  }
});

test('editor corners use the corner scale', () => {
  for (const { file, css } of sheets) for (const [rule, value] of css.matchAll(/border-radius:\s*([^;}]+)/g))
    for (const size of px(value!)) assert.ok(CORNERS.has(size), `${file}: ${rule} is not one of ${[...CORNERS].join(', ')} px`);
});

test('blue marks a measurement or a drawing, never a choice', () => {
  for (const { file, css } of sheets) for (const rule of css.split('}'))
    if (/#0a84ff|#0a64c8/i.test(rule)) assert.match(rule, /\.measure-|\.sp2d-/, `${file}: ${rule.trim().slice(0, 120)}`);
});

test('a name breaks between its words only: no browser parts a word by itself', () => {
  for (const { file, css } of sheets) assert.doesNotMatch(css, /hyphens:\s*auto|word-break:\s*break-(?:all|word)/, file);
});
