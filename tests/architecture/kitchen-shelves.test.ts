import { pieceBoards } from '../../src/furniture/domain/boards/piece-boards';
import type { EditorDesign } from '../../src/design/domain/wardrobe/editor-design';
import { constructionOf } from '../../src/catalogue/domain/make/saved-construction';
import { PLATFORM_STUDIO } from '../helpers/platform-catalog';
import test from 'node:test';
import assert from 'node:assert/strict';
import { createEditorState } from '../../src/furniture/application/projects/editor-state';
import { createDesignCommands } from '../../src/planner/application/commands/design-commands';
import { placePieces } from '../../src/layout/domain/room-pieces';
import { createKitchenDesign } from '../../src/furniture/domain/kitchen/kitchen-design';
import { type Construction } from '../../src/design/domain/make/make-construction';
import { makePiece } from '../../src/build/domain/make-parts';
import { alone } from './rule-fixtures';
import { studioContext } from '../../src/catalogue/domain/studio-context';
import { platformCatalog } from '../../src/setup/domain/platform-catalog';
import { worked } from '../helpers/worked';
const platform = studioContext(platformCatalog());

/** B14: a shelf in a kitchen unit is a loose shelf board (Add fitting › Shelf, divider-commands.ts addShelfBoard). Set on
 * pins, it is cut to one span (kitchen-shelves.ts kitchenShelfSpan, read by cabinetBoards): clear of the sides, the front
 * and the back's face (bug 2: a 25 mm back ran 5 mm into the shelf). A fixed one is joined between the sides, full depth. */

const r = (v: number) => Math.round(v * 1000) / 1000;
type Box = { x0: number; x1: number; z0: number; z1: number; thickness: number };
const rounded = (b: Box) => ({ x0: r(b.x0), x1: r(b.x1), z0: r(b.z0), z1: r(b.z1), thickness: r(b.thickness) });
/** An empty base unit with two shelf boards put in by Add fitting, held as `held`. */
const unit = (construction: Partial<Construction> = {}, held: 'pins' | 'fixed' = 'pins') => {
  const state = Object.assign(createEditorState(platform), createKitchenDesign(PLATFORM_STUDIO, 'base')) as EditorDesign;
  state.construction = constructionOf({ construction: { ...constructionOf(state), ...construction } });
  const said: string[] = [];
  const commands = createDesignCommands(PLATFORM_STUDIO, worked(() => state), { report: (message: string) => said.push(message) }, { fittings: undefined, items: platform, limits: platform.limits });
  commands.addMod('shelf'); commands.addMod('shelf');
  assert.equal(state.dividers.length, 2, `two shelves: ${said.join('; ')}`);
  if (held === 'pins') for (const i of [0, 1]) assert.ok(commands.setDividerHold(i, 'pins'), `shelf ${i} on pins: ${said.join('; ')}`);
  return state;
};

/** The shelves as the drawings cut them (cabinetBoards through pieceBoards), from the left face and the rear. */
function cutShelves(state: EditorDesign): (Box & { note?: string })[] {
  const placed = placePieces(PLATFORM_STUDIO, alone(state));
  return pieceBoards(PLATFORM_STUDIO, placed[0]!, placed).filter(b => b.name === 'Shelf').map(b => ({ ...rounded({ ...b, thickness: b.y1 - b.y0 }), ...(b.note ? { note: b.note } : {}) }));
}
/** The shelves Make sets out. */
const madeShelves = (state: EditorDesign): Box[] => makePiece(PLATFORM_STUDIO, alone(state), 1)!.boards.filter(b => b.name === 'Shelf')
  .map(b => rounded({ ...b, thickness: b.y1 - b.y0 }));

test('kitchen shelves · a shelf on pins in the default base unit is 55.4 × 52 × 1.8 at x 2.3–57.7, z 2–54, cut and made', () => {
  const state = unit(), shelf = { x0: 2.3, x1: 57.7, z0: 2, z1: 54, thickness: 1.8 };
  assert.deepEqual(cutShelves(state), [{ ...shelf, note: 'adjustable' }, { ...shelf, note: 'adjustable' }], 'the drawings');
  assert.deepEqual(madeShelves(state), [shelf, shelf], 'Make');
});

test('kitchen shelves · a fixed shelf is joined between the sides, the depth of the carcass, with no insets', () => {
  const shelf = { x0: 1.8, x1: 58.2, z0: .6, z1: 56.6, thickness: 1.8 };
  assert.deepEqual(cutShelves(unit({}, 'fixed')), [shelf, shelf]);
  // The insets are a shelf on pins' only.
  assert.deepEqual(cutShelves(unit({ kitchenShelfBackGapMm: 30, kitchenShelfFrontInsetMm: 60, kitchenShelfSideGapMm: 2 }, 'fixed')), [shelf, shelf]);
});

test('bug 2 · a 25 mm back: a shelf on pins starts 1.4 cm in front of the back\'s face, in the drawings and Make', () => {
  const state = unit({ backThicknessMm: 25 });
  const shelf = { x0: 2.3, x1: 57.7, z0: 3.9, z1: 54, thickness: 1.8 };
  assert.deepEqual(cutShelves(state), [{ ...shelf, note: 'adjustable' }, { ...shelf, note: 'adjustable' }], 'the drawings');
  assert.deepEqual(madeShelves(state), [shelf, shelf], 'Make');
  const back = placePieces(PLATFORM_STUDIO, alone(state)), backBoard = pieceBoards(PLATFORM_STUDIO, back[0]!, back).find(b => b.name === 'Back')!;
  assert.ok(backBoard.z1 <= shelf.z0 - 1.4 + 1e-9, `the back (z ${backBoard.z0}–${backBoard.z1}) stays behind the shelf`);
});

test('kitchen shelves · the insets move the cut and made shelves on pins together', () => {
  const state = unit({ kitchenShelfBackGapMm: 30, kitchenShelfFrontInsetMm: 60, kitchenShelfSideGapMm: 2 });
  const shelf = { x0: 2, x1: 58, z0: 3.6, z1: 52, thickness: 1.8 };
  assert.deepEqual(cutShelves(state), [{ ...shelf, note: 'adjustable' }, { ...shelf, note: 'adjustable' }]);
  assert.deepEqual(madeShelves(state), [shelf, shelf]);
});
