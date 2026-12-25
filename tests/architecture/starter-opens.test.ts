// What a start link opens on: the main piece of the design it built, chosen, with that piece's own first section beside it; a
// kitchen with Kitchen cabinets, for the one that goes beside its first.
import test, { type TestContext } from 'node:test';
import assert from 'node:assert/strict';
import { openEditor, page } from '../helpers/mounted-editor';
import { PLATFORM_OFFER } from './platform-offer';
import { PLATFORM_STUDIO } from '../helpers/platform-catalog';
import { mainPiece } from '../../src/design/domain/project/main-piece';
import type { StarterDesign } from '../../src/ideas/domain/project/starter-design';
import { buildStarterDesign } from '../../src/ideas/application/projects/build-starter-design';
import { createEditorMapper } from '../../src/saving/application/editor-mapper';
import { createStudioCommands } from '../../src/layout/application/commands/studio-commands';

const timeout = 120_000;

/** The page as a start link opens it: what is chosen, and the section that is open with the name of the page in it. */
async function opened(t: TestContext, starter: StarterDesign) {
  const open = await openEditor(t, starter), root = open.root.shadowRoot!;
  const words = (selector: string) => [...root.querySelectorAll<HTMLElement>(selector)].map(element => element.textContent!.trim());
  return { open, root, chosen: words('[data-chosen]').join(), section: root.querySelector<HTMLElement>('[data-section][aria-expanded="true"]')?.dataset.section,
    grips: () => [...root.querySelectorAll<HTMLElement>('.array-grip')].filter(grip => !grip.hidden).length };
}

test('the first cabinet of a kitchen stands against the back wall, in every room it can start in', () => {
  for (const room of [undefined, 'corner', 'alcove', 'l-shaped', 'walk-in'] as const) {
    const scene = createEditorMapper({ studioCtx: PLATFORM_STUDIO }).projectToScene(buildStarterDesign({ kind: 'kitchen' }, 'kitchen', PLATFORM_OFFER, room)!)!;
    const walls = createStudioCommands(PLATFORM_STUDIO, () => scene, { checkpoint: () => {}, discardCheckpoint: () => {}, report: () => {} });
    // Behind it: the wall whose room side faces the way the cabinet does.
    const behind = scene.studio!.walls.filter(wall => walls.standingAgainst(wall.id).list.length);
    assert.equal(scene.studio!.template, room ?? 'bedroom');
    assert.equal(behind.length, 1, room);
    assert.equal(scene.wardrobes[0]!.angle, 0);
    const ends = scene.studio!.corners.filter(({ id }) => id === behind[0]!.a || id === behind[0]!.b), { z, state } = scene.wardrobes[0]!;
    for (const end of ends) assert.ok(Math.abs(z - state.d / 2 - behind[0]!.thickness / 2 - end.z) < .1, `${room}: its back on the wall`);
  }
});

test('the main piece is the one with the largest front, the first of equals', () => {
  const pieces = [[60, 215], [180, 75], [120, 230], [230, 120]].map(([w, h], id) => ({ id, state: { w: w!, h: h! } }));
  assert.equal(mainPiece(pieces).id, 2);
});

test('a kitchen link opens on its cabinet, which can be continued, with Kitchen cabinets open', { timeout }, async t => {
  const { open, root, chosen, section, grips } = await opened(t, { kind: 'kitchen' });
  assert.deepEqual([chosen, section, grips()], ['Base cabinet 1', 'add', 2]);
  assert.equal(root.querySelector('.furniture-catalog .page-title')?.textContent, 'Kitchen cabinets');
  assert.equal(open.notice(), '');
  assert.deepEqual(open.errors, []);
});

test('any other link opens on its main piece, with Fittings', { timeout }, async t => {
  const { open, chosen, section } = await opened(t, { kind: 'wardrobe', width: 240, shape: 'under-stairs' });
  assert.deepEqual([chosen, section], ['Wardrobe 1', 'fittings']);
  await page.leave();
  // The first piece of this set is a small drinks cabinet; its long sideboard is what it is about.
  const room = await opened(t, { kind: 'set', set: 'dining-drinks' });
  assert.deepEqual([room.chosen, room.section], ['Sideboard 2', 'fittings']);
  assert.deepEqual([open.errors, room.open.errors], [[], []]);
});
