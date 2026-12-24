// The left bar: which section is open for what is chosen, and that every tool that opens a panel belongs to one section.
import assert from 'node:assert/strict';
import test from 'node:test';
import { LEFT_BAR_SECTIONS, nextSection, onSectionPage, opensSection, sectionOf, sectionTool, WORKSHOP, type Moment, type SectionId } from '../../src/layout/domain/pieces/left-bar-sections';
import { personTools, usableTools } from '../../src/layout/domain/pieces/contextual-actions.js';
import { FURNITURE } from '../../src/furniture/domain/furniture';
import { ICONP } from '../../src/kit/presentation/editor-format.js';

const PARTS = [...FURNITURE.map(kind => kind.key as string), 'leaf', 'item', 'divider', 'shelf', 'installation', 'fixture', 'none', 'all', 'run', 'several', 'studio', 'wall', 'opening', 'door', 'ceiling', 'stairs', 'slope', 'make'];

test('every tool of the left bar is a tool a person has, and opens one section', () => {
  const mine = LEFT_BAR_SECTIONS.flatMap(section => section.tools), known = new Set(personTools().map(tool => tool.split(':')[1]));
  assert.equal(new Set(mine).size, mine.length, 'no tool opens two sections');
  assert.deepEqual(mine.filter(tool => !known.has(tool)), [WORKSHOP], 'only the page of Make is no tool of its own: it holds tools');
  const pages = LEFT_BAR_SECTIONS.flatMap(({ page }) => page ?? []);
  assert.deepEqual(pages.filter(({ card }) => !known.has(card)), []);
  assert.deepEqual(pages.flatMap(({ card, lines }) => [card, ...lines]).filter(tool => mine.includes(tool) || !onSectionPage(tool)), []);
  for (const section of LEFT_BAR_SECTIONS) assert.ok(section.icon in ICONP, section.icon + ' is an icon');
});

test('whatever can be chosen has a section to open, by the first of its tools', () => {
  for (const part of PARTS.filter(part => part !== 'several')) assert.ok(LEFT_BAR_SECTIONS.some(section => sectionTool(section.id, usableTools(part))), part);
  // What is sized opens at its size, what is not at its type or the way it opens.
  assert.equal(sectionTool('size', ['fixture-type', 'fixture-size', 'remove']), 'fixture-size');
  assert.equal(sectionTool('size', ['furnishing-type', 'remove']), 'furnishing-type');
  assert.equal(sectionTool('size', usableTools('door')), 'opening-size');
  assert.deepEqual(usableTools('door').filter(tool => sectionOf(tool) && !opensSection(tool, usableTools('door'))), ['door-opens'], 'the other tool of a section is left to the toolbar');
});

test('a section opens what is chosen: a drawer has its own Fronts, a wall its paint', () => {
  assert.equal(sectionTool('fronts', usableTools('wardrobe')), 'handles');
  assert.equal(sectionTool('fronts', usableTools('item')), 'drawer-front');
  assert.equal(sectionTool('finish', usableTools('wall')), 'wall-paint');
  assert.equal(sectionTool('finish', usableTools('all')), 'all-finish');
  assert.equal(sectionTool('fittings', usableTools('leaf')), undefined);
  assert.equal(sectionOf('duplicate'), undefined);
});

/** What is open after something else is chosen. */
const next = (moment: Partial<Moment>) => nextSection({ showing: null, before: [], tools: null, added: false, home: 'add', ...moment });
const CASES: [string, Partial<Moment>, SectionId][] = [
  ['a piece chosen while Add is open opens its inside', { showing: 'add', tools: usableTools('wardrobe') }, 'fittings'],
  ['a piece just added leaves Add open for the next one', { showing: 'add', tools: usableTools('wardrobe'), added: true }, 'add'],
  ['a piece just added by Duplicate leaves the section it was made from', { showing: 'finish', tools: usableTools('wardrobe'), added: true }, 'finish'],
  ['another piece keeps the section', { showing: 'finish', tools: usableTools('kitchen') }, 'finish'],
  ['a door keeps Fronts', { showing: 'fronts', before: usableTools('wardrobe'), tools: usableTools('leaf') }, 'fronts'],
  ['another piece keeps Fronts', { showing: 'fronts', before: usableTools('wardrobe'), tools: usableTools('kitchen') }, 'fronts'],
  ['Fronts of a piece that was closed by something else does not start again by itself', { showing: 'fronts', before: [], tools: usableTools('wardrobe') }, 'fittings'],
  ['a drawer let go of does not start Fronts on its piece, where a tap chooses a column', { showing: 'fronts', before: usableTools('item'), tools: usableTools('wardrobe') }, 'fittings'],
  ['a door chosen while Fittings is open opens its front', { showing: 'fittings', tools: usableTools('leaf') }, 'fronts'],
  ['a shelf opens its size', { showing: 'fittings', tools: usableTools('shelf') }, 'size'],
  ['nothing chosen goes back to what can be added', { showing: 'finish' }, 'add'],
  ['nothing chosen in Room goes back to the room', { showing: 'size', home: 'room' }, 'room'],
  ['a wall keeps the room open, now for what goes in it', { showing: 'room', home: 'room', tools: usableTools('wall') }, 'room'],
  ['a window opens its size', { showing: 'room', home: 'room', tools: usableTools('opening') }, 'size'],
  ['Make is open while it is what is chosen', { showing: null, tools: usableTools('make') }, 'make'],
  ['the page of Make stays for another piece', { showing: 'make', before: [WORKSHOP], tools: [...usableTools('wardrobe'), WORKSHOP] }, 'make'],
  ['Make is never left open for another piece', { showing: 'make', before: usableTools('make'), tools: usableTools('wardrobe') }, 'fittings'],
  ['a part without a section of its own shows what can be added', { showing: null, tools: ['remove'] }, 'add'],
];
for (const [what, moment, section] of CASES) test(what, () => assert.equal(next(moment), section));
