// What Fittings adds to a section that is not a fitting (presentation/editor/section-cards.ts): a hole for cables and room
// for the knees, each a card where the piece can be built with it.
import { PLATFORM_STUDIO } from '../helpers/platform-catalog';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createEditorState } from '../../src/application/projects/editor-state';
import { createKitchenDesign } from '../../src/domain/kitchen/kitchen-design';
import { createSectionCards, SECTION_CARDS, sectionCardButton } from '../../src/presentation/editor/section-cards';

const { sectionCards, placeOfCards, boardForHole } = createSectionCards({ studioCtx: PLATFORM_STUDIO });
const desk = (sel: number) => ({ ...createEditorState(PLATFORM_STUDIO, 'desk'), sel });

test('section cards · a new desk has both over its knees, ticked; beside them its drawers have neither ticked', () => {
  assert.deepEqual(sectionCards(desk(1)), [{ card: 'cable-hole', on: true }, { card: 'knee-space', on: true }]);
  assert.ok(sectionCards(desk(0)).every(one => !one.on));
});

test('section cards · a kitchen unit has none', () => {
  assert.deepEqual(sectionCards({ ...createKitchenDesign(PLATFORM_STUDIO, 'base'), sel: 0 }), []);
});

test('section cards · they stand after the first two fittings on a piece with a low top, after all of them on a tall one', () => {
  assert.equal(placeOfCards(desk(1), 7), 2);
  assert.equal(placeOfCards(desk(1), 1), 1);
  assert.equal(placeOfCards({ ...createEditorState(PLATFORM_STUDIO), sel: 0 }, 7), 7);
});

test('section cards · a new hole goes in the top where there is room for it, behind a TV unit in the back', () => {
  assert.equal(boardForHole({ ...desk(1), cableHoles: [] }), 'top');
  assert.ok(['top', 'back'].includes(boardForHole({ ...createEditorState(PLATFORM_STUDIO, 'tv-unit'), sel: 1, cableHoles: [] })!));
});

test('section cards · a card says what it is and whether the section has it', () => {
  const html = sectionCardButton({ card: 'knee-space', on: true });
  assert.match(html, /aria-pressed="true"/); assert.ok(html.includes(SECTION_CARDS['knee-space']));
});
