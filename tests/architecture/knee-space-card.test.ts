// Knee space in Fittings (presentation/editor/knee-space-card.ts): a card where the chosen section can be open to the floor.
import { PLATFORM_STUDIO } from '../helpers/platform-catalog';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createEditorState } from '../../src/application/projects/editor-state';
import { createKitchenDesign } from '../../src/domain/kitchen/kitchen-design';
import { createKneeSpaceCard } from '../../src/presentation/editor/knee-space-card';

const { kneeSpaceCard, placeOfCard } = createKneeSpaceCard({ studioCtx: PLATFORM_STUDIO });
const desk = (sel: number) => ({ ...createEditorState(PLATFORM_STUDIO, 'desk'), sel });

test('knee space card · ticked on a new desk over its knees, there and not ticked on an empty wardrobe\'s section', () => {
  assert.match(kneeSpaceCard(desk(1)).join(), /aria-pressed="true" class="on"/);
  assert.match(kneeSpaceCard({ ...createEditorState(PLATFORM_STUDIO, 'wardrobe', true), sel: 0 }).join(), /aria-pressed="false" title="Knee space"/);
});

test('knee space card · a kitchen unit has none', () => {
  assert.deepEqual(kneeSpaceCard({ ...createKitchenDesign(PLATFORM_STUDIO, 'base'), sel: 0 }), []);
});

test('knee space card · it stands after the first two fittings on a piece with a low top, after all of them on a tall one', () => {
  assert.equal(placeOfCard(desk(1), 7), 2);
  assert.equal(placeOfCard(desk(1), 1), 1);
  assert.equal(placeOfCard({ ...createEditorState(PLATFORM_STUDIO), sel: 0 }, 7), 7);
});
