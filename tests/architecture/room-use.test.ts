import { PLATFORM_STUDIO } from '../helpers/platform-catalog';
import test from 'node:test';
import assert from 'node:assert/strict';
import { wardrobe } from './rule-fixtures';
import { createDesignCommands } from '../../src/furniture/application/commands/design-commands';
import { createWardrobeGeometry } from '../../src/furniture/domain/geometry/wardrobe-geometry.js';
import { interiorOf } from '../../src/furniture/domain/interior/interior';
import { horizontalDividerOrdinate } from '../../src/furniture/domain/wardrobe/carcass';
import { studioContext } from '../../src/catalogue/domain/studio-context';
import { platformCatalog } from '../../src/setup/domain/platform-catalog';
const platform = studioContext(platformCatalog());

/** A room between boards put to a use (Add item › Folded shelf, Boxes, Shoes in a chosen room): the use takes the room as
 * it is where the heights set for it allow, and adds no board. A room taller than the use may be gets one of the usual
 * height, with the board that closes it. */

/** A piece with shelf boards put in by hand `at` cm above the base board, and the room starting at `from` chosen. */
function shelved(at: number[], from: number) {
  const design = wardrobe({ w: 104, h: 220, d: 60, n: 1, wt: [1], doors: 'none' as const, secs: [[]],
    dividers: at.map(y => ({ i: 0, orientation: 'horizontal' as const, x0: 0, x1: 100.4, y: horizontalDividerOrdinate(y) })) });
  const state = Object.assign(design, { sel: 0, item: -1, divider: -1, space: null as { i: number; x: number; y: number } | null });
  const rules = createWardrobeGeometry(PLATFORM_STUDIO, () => state), said: string[] = [];
  state.space = { i: 0, x: 50, y: rules.interiorFloor() + from + 5 };
  const commands = createDesignCommands(PLATFORM_STUDIO, () => state as never, { report: m => said.push(m) }, { fittings: undefined, items: platform, limits: platform.limits });
  return { state, rules, commands, said };
}

test('a use given to a room between two boards takes the room and adds no board', () => {
  // Boards at 40 and 100 cm: the room between them is 58.2 cm clear, taller than a room of boxes usually is and within
  // what it may be.
  const { state, rules, commands, said } = shelved([40, 100], 41.8), before = interiorOf(PLATFORM_STUDIO, state)[0]!.boards.length;
  assert.ok(58.2 <= rules.effectiveMax('seasonal') && 58.2 > rules.usualHeight('seasonal'));
  commands.addMod('seasonal');
  assert.deepEqual(said, []);
  assert.deepEqual(state.secs[0]!.map(it => [it.k, it.h, it.y]), [['seasonal', 58.2, 41.8]], 'from the board under it to the board over it');
  const bay = interiorOf(PLATFORM_STUDIO, state)[0]!;
  assert.equal(bay.boards.length, before, 'no board is added');
  assert.ok(bay.boards.every(b => 'divider' in b.owner));
  const room = bay.openings.find(o => o.uses.length)!;
  assert.deepEqual(room.uses.map(u => u.kind), ['seasonal']);
  assert.ok(Math.abs(room.y1 - room.y0 - 58.2) < .01, 'the whole room is the use\'s');
});

test('a room taller than the use may be gets a room of the usual height, closed by a board of its own', () => {
  // Boards at 40 and 140 cm: 98.2 cm between them, more than a room of boxes may be.
  const { state, rules, commands } = shelved([40, 140], 41.8), before = interiorOf(PLATFORM_STUDIO, state)[0]!.boards.length;
  assert.ok(98.2 > rules.effectiveMax('seasonal'));
  commands.addMod('seasonal');
  assert.deepEqual(state.secs[0]!.map(it => [it.k, it.h, it.y]), [['seasonal', rules.usualHeight('seasonal'), 41.8]]);
  assert.equal(interiorOf(PLATFORM_STUDIO, state)[0]!.boards.length, before + 1, 'the board over it parts the room');
  assert.ok(state.secs[0]!.every(it => it.h <= rules.effectiveMax(it.k)));
});

test('a room lower than the use needs is refused with what it needs, as before', () => {
  const { state, commands, said } = shelved([40, 60], 41.8);
  commands.addMod('seasonal');
  assert.deepEqual(state.secs[0], []);
  assert.equal(said.length, 1);
});
