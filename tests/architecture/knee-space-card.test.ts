// Knee space in Fittings (editor/presentation/knee-space-card.ts): a card where the chosen section can be open to the floor.
import { PLATFORM_STUDIO } from '../helpers/platform-catalog';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createEditorState } from '../../src/furniture/application/projects/editor-state';
import { createKitchenDesign } from '../../src/furniture/domain/kitchen/kitchen-design';
import { createKneeSpaceCard } from '../../src/editor/presentation/knee-space-card';
import { pieceOf } from '../helpers/worked';

const { kneeSpaceCard, placeOfCard } = createKneeSpaceCard({ studioCtx: PLATFORM_STUDIO });
const desk = createEditorState(PLATFORM_STUDIO, 'desk');

test('knee space card · ticked on a new desk over its knees, there and not ticked once its floor board is back', () => {
  assert.match(kneeSpaceCard(pieceOf(desk, { bay: 1 })).join(), /aria-pressed="true" class="on"/);
  assert.match(kneeSpaceCard(pieceOf({ ...desk, openFloors: undefined }, { bay: 1 })).join(), /aria-pressed="false" title="Knee space"/);
});

test('knee space card · a kitchen unit has none', () => {
  assert.deepEqual(kneeSpaceCard(pieceOf(createKitchenDesign(PLATFORM_STUDIO, 'base'))), []);
});

test('knee space card · it stands after the first two fittings on a piece with a low top, after all of them on a tall one', () => {
  assert.equal(placeOfCard(desk, 7), 2);
  assert.equal(placeOfCard(desk, 1), 1);
  assert.equal(placeOfCard(createEditorState(PLATFORM_STUDIO), 7), 7);
});
