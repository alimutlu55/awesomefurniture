// The left bar: which sections what is chosen has, whether an open one stays for another choice, and that every tool has its one place.
import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { heldBySection, opensSection } from '../helpers/left-bar-sections';
import { LEFT_BAR_SECTIONS, sectionLabel, sectionOf, sectionsFor, sectionTool, staysOpen, WORKSHOP, WORKSHOP_TOOLS, type Moment } from '../../src/layout/domain/pieces/left-bar-sections';
import { personTools, usableTools } from '../../src/layout/domain/pieces/contextual-actions.js';
import { FURNITURE } from '../../src/furniture/domain/furniture';
import { ICONP } from '../../src/kit/presentation/editor-format.js';
import { APP_LANGUAGES } from '../../src/kit/presentation/i18n/languages';
import { translateMessage } from '../../src/kit/presentation/i18n/message';

const PARTS = [...FURNITURE.map(kind => kind.key as string), 'leaf', 'item', 'divider', 'shelf', 'installation', 'fixture', 'none', 'all', 'run', 'studio', 'wall', 'opening', 'door', 'ceiling', 'stairs', 'slope', 'make'];

test('every tool of the left bar is a tool a person has, and belongs to one section', () => {
  const mine = LEFT_BAR_SECTIONS.flatMap(section => [...section.tools, ...section.holds ?? []]), known = new Set(personTools().map(tool => tool.split(':')[1]));
  assert.equal(new Set(mine).size, mine.length, 'no tool is in two sections');
  assert.deepEqual(mine.filter(tool => !known.has(tool) && !(WORKSHOP_TOOLS as readonly string[]).includes(tool)), [WORKSHOP], 'only the page of Drawings, and what is made there of the whole design, is no tool of a part');
  assert.deepEqual(mine.filter(tool => heldBySection(tool) && sectionOf(tool)), [], 'what a section holds does not open one');
  assert.ok(WORKSHOP_TOOLS.every(heldBySection));
  for (const section of LEFT_BAR_SECTIONS) assert.ok(section.icon in ICONP, section.icon + ' is an icon');
});

test('whatever can be chosen has a section to open, by the first of its tools', () => {
  for (const part of PARTS.filter(part => part !== 'make')) assert.ok(sectionsFor(usableTools(part)).length, part);
  // What is sized opens at its size; a room door also has the way it opens there, which the toolbar keeps.
  assert.equal(sectionTool('size', usableTools('door')), 'opening-size');
  assert.deepEqual(usableTools('door').filter(tool => sectionOf(tool) && !opensSection(tool, usableTools('door'))), ['door-opens']);
});

test('the bar shows only what can be done with what is chosen', () => {
  assert.deepEqual(sectionsFor([...usableTools('all'), WORKSHOP]), ['add', 'fronts', 'finish', 'drawings'], 'nothing chosen');
  assert.deepEqual(sectionsFor(usableTools('wardrobe')), ['fittings', 'fronts', 'finish', 'size', 'legs', 'make'], 'a piece');
  assert.deepEqual(sectionsFor(usableTools('studio')), ['add', 'size', 'paint'], 'the room');
  assert.deepEqual(sectionsFor(usableTools('wall')), ['add', 'size', 'paint'], 'a wall');
  assert.deepEqual(sectionsFor(usableTools('leaf')), ['fronts', 'finish', 'size'], 'a door');
  assert.deepEqual(sectionsFor(usableTools('opening')), ['size'], 'a window');
});

test('a section opens what is chosen: a drawer has its own Fronts, a wall its own paint', () => {
  assert.equal(sectionTool('fronts', usableTools('wardrobe')), 'handles');
  assert.equal(sectionTool('fronts', usableTools('item')), 'drawer-front');
  assert.equal(sectionTool('paint', usableTools('wall')), 'wall-paint');
  assert.equal(sectionTool('paint', usableTools('studio')), 'room-paint');
  assert.equal(sectionTool('finish', usableTools('all')), 'all-finish');
  assert.equal(sectionTool('fittings', usableTools('leaf')), undefined);
  assert.equal(sectionOf('duplicate'), undefined);
});

test('what Add adds is in its name where that is furniture', () => {
  assert.deepEqual([usableTools('all'), ['add'], usableTools('studio'), usableTools('wall')].map(tools => sectionLabel('add', tools)), ['Add furniture', 'Add furniture', 'Add', 'Add']);
  assert.equal(sectionLabel('size', usableTools('door')), 'Size');
});

test('no word of a section is longer than its button is wide, in any language', () => {
  const names = [...new Set(LEFT_BAR_SECTIONS.flatMap(({ label, labels }) => [label, ...Object.values(labels ?? {})]))];
  const long = APP_LANGUAGES.flatMap(({ code }) => {
    const messages = code === 'en' ? {} : JSON.parse(readFileSync(`src/kit/presentation/i18n/locales/${code}.json`, 'utf8')) as Record<string, string>;
    return names.map(name => translateMessage(name, messages, code, 'left bar')).filter(name => name.split(' ').some(word => word.length > 9));
  });
  assert.deepEqual(long, []);
});

/** Whether the open section is still open after something else is chosen. */
const stays = (moment: Partial<Moment>) => staysOpen({ showing: 'finish', before: [], tools: [], chosen: true, added: false, ...moment });
const CASES: [string, Partial<Moment>, boolean][] = [
  ['another piece keeps the section', { tools: usableTools('kitchen') }, true],
  ['a door keeps Fronts, now for itself', { showing: 'fronts', before: usableTools('wardrobe'), tools: usableTools('leaf') }, true],
  ['a piece just added has its own sections, not Add', { showing: 'add', before: usableTools('all'), tools: usableTools('wardrobe'), added: true }, false],
  ['a fitting just added keeps Fittings, for the next one', { showing: 'fittings', before: usableTools('wardrobe'), tools: usableTools('item'), added: true }, true],
  ['a piece chosen by hand closes Add, which was not for it', { showing: 'add', tools: usableTools('wardrobe') }, false],
  ['a door has no Fittings', { showing: 'fittings', tools: usableTools('leaf') }, false],
  ['a panel for one piece does not turn into one for every piece', { before: usableTools('wardrobe'), tools: usableTools('all'), chosen: false }, false],
  ['what is the design’s own stays with nothing chosen', { showing: 'add', before: usableTools('none'), tools: usableTools('all'), chosen: false }, true],
];
for (const [what, moment, open] of CASES) test(what, () => assert.equal(stays(moment), open));
