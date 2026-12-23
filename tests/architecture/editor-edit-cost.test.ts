import { PLATFORM_STUDIO } from '../helpers/platform-catalog';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createDesignCommands } from '../../src/planner/application/commands/design-commands';
import { createEditorState } from '../../src/furniture/application/projects/editor-state';
import { studioContext } from '../../src/catalogue/domain/studio-context';
import { platformCatalog } from '../../src/setup/domain/platform-catalog';
import { createBoardGeometryCache } from '../../src/view-3d/presentation/board-geometry';
import { wardrobeDesignFingerprint } from '../../src/view-3d/presentation/cabinet-build-cache.js';
import { nothingChosen } from '../../src/editing/application/projects/editor-scene';
import { pieceOf } from '../helpers/worked';

const catalog = studioContext(platformCatalog());

test('a drawer add publishes only its final selection and keeps one undo step', () => {
  const state = createEditorState(catalog);
  const seen: number[] = [], piece = pieceOf(state);
  let checkpoints = 0;
  const commands = createDesignCommands(PLATFORM_STUDIO, () => piece, {
    checkpoint: () => checkpoints++,
    changed: () => seen.push(piece.chosen.item),
  }, { fittings: undefined, items: catalog, limits: catalog.limits });
  const count = state.secs[piece.chosen.bay]!.length;
  commands.addMod('drawer');
  assert.equal(state.secs[piece.chosen.bay]!.length, count + 1);
  assert.equal(checkpoints, 1);
  assert.deepEqual(seen, [-1]);
  commands.removeTop();
  assert.equal(state.secs[piece.chosen.bay]!.length, count);
  assert.equal(checkpoints, 2);
  assert.deepEqual(seen, [-1, -1]);
});

test('an unfocused wardrobe stays reusable when Add furniture selects the new piece', () => {
  const wardrobe = { id: 1, state: createEditorState(catalog), chosen: nothingChosen() };
  const key = (active: number, focusOn: boolean) => wardrobeDesignFingerprint(wardrobe, active, { focusOn }, {});
  assert.equal(key(1, false), key(2, true));
  assert.notEqual(key(1, true), key(2, true));
});

test('board buffers survive edits and cached neighbours, then release when no longer used', () => {
  const cache = createBoardGeometryCache();
  const board = () => cache.get(80, 2, 60, 123, 'vertical');
  const first = board();
  let disposed = 0;
  first.addEventListener('dispose', () => disposed++);
  cache.endBuild();
  cache.beginBuild();
  assert.equal(board(), first);
  assert.notEqual(cache.get(80, 2, 60, 124, 'vertical'), first);
  assert.notEqual(cache.get(80, 2, 60, 123, 'horizontal'), first);
  assert.notEqual(cache.get(80, 2, 60, 123, 'vertical', { sizeCm: [200, 100], grainAxis: 'v' }), first);
  cache.endBuild();
  cache.beginBuild();
  cache.retain(new Set([first]));
  cache.endBuild();
  cache.beginBuild();
  assert.equal(disposed, 0);
  assert.equal(cache.sharedGeometries.size, 1);
  cache.endBuild();
  cache.beginBuild();
  assert.equal(disposed, 1);
  assert.notEqual(board(), first);
  cache.dispose();
  assert.equal(cache.sharedGeometries.size, 0);
  assert.equal(disposed, 1);
});
