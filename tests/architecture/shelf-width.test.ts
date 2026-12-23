import { PLATFORM_CATALOG, PLATFORM_STUDIO } from '../helpers/platform-catalog';
import test from 'node:test';
import assert from 'node:assert/strict';
import { alone } from './rule-fixtures';
import { createEditorState } from '../../src/furniture/application/projects/editor-state';
import { createDesignCommands } from '../../src/planner/application/commands/design-commands';
import { studioContext } from '../../src/catalogue/domain/studio-context';
import { makePiece } from '../../src/build/domain/make-parts';
import { verifyPiece } from '../../src/build/domain/make-verify';
import { dividerBoardRect } from '../../src/furniture/domain/wardrobe/carcass';
import { pieceOf, worked } from '../helpers/worked';
import { chooseInside } from '../../src/editing/application/projects/editor-scene';

const port = studioContext(PLATFORM_CATALOG);
const wardrobe = (back: 'nailed' | 'grooved' = 'nailed') => {
  const state = { ...createEditorState(port), n: 1, w: 100, h: 220, d: 60, doors: 'none', dividers: [], secs: [[]] } as ReturnType<typeof createEditorState>;
  state.construction = { ...(state.construction ?? {}), back } as typeof state.construction;
  const said: string[] = [], piece = pieceOf(state);
  const cmds = createDesignCommands(PLATFORM_STUDIO, () => piece, { report: m => { said.push(m); } }, { fittings: undefined, items: port, limits: port.limits });
  cmds.addShelfBoard();
  chooseInside(piece, { divider: 0 });
  return { state, cmds, said };
};

test('a shelf at full width has no open end in Make', () => {
  const { state } = wardrobe();
  const mp = makePiece(PLATFORM_STUDIO, alone(state), 1)!;
  assert.equal(mp.boards.find(b => b.name === 'Shelf')!.openEnds, undefined);
});

test('a shelf is made shorter from its right end, its left end on the side', () => {
  const { state, cmds } = wardrobe();
  const full = dividerBoardRect(PLATFORM_STUDIO, state, state.dividers[0]!);
  assert.equal(cmds.setShelfWidth(0, 60), true);
  const r = dividerBoardRect(PLATFORM_STUDIO, state, state.dividers[0]!);
  assert.equal(r.x0, full.x0); assert.ok(Math.abs(r.x1 - (full.x0 + 60)) < 1e-9);
  assert.equal(cmds.shelfOpenEnd(0), 'right');
});

test('a shelf is no wider than from support to support and no narrower than 15 cm', () => {
  const { state, cmds, said } = wardrobe();
  const full = dividerBoardRect(PLATFORM_STUDIO, state, state.dividers[0]!);
  assert.equal(cmds.setShelfWidth(0, 500), false, 'already full width');
  cmds.setShelfWidth(0, 60);
  assert.equal(cmds.setShelfWidth(0, 500), true);
  assert.deepEqual([dividerBoardRect(PLATFORM_STUDIO, state, state.dividers[0]!).x0, dividerBoardRect(PLATFORM_STUDIO, state, state.dividers[0]!).x1], [full.x0, full.x1]);
  assert.equal(cmds.setShelfWidth(0, 10), false);
  assert.match(said.at(-1)!, /at least 15 cm/);
});

test('a shelf on pins keeps its whole width', () => {
  const { cmds, said } = wardrobe();
  assert.equal(cmds.setDividerHold(0, 'pins'), true);
  assert.equal(cmds.setShelfWidth(0, 60), false);
  assert.match(said.at(-1)!, /on pins/);
  assert.equal(cmds.shelfOpenEnd(0), null);
});

test('a shorter shelf cannot go on pins', () => {
  const { cmds, said } = wardrobe();
  cmds.setShelfWidth(0, 60);
  assert.equal(cmds.setDividerHold(0, 'pins'), false);
  assert.match(said.at(-1)!, /open end/);
});

test('a shorter shelf keeps its width when it is moved up', () => {
  const { state, cmds } = wardrobe();
  cmds.setShelfWidth(0, 60);
  assert.ok(cmds.moveDividerTo(0, state.dividers[0]!.y! + 20));
  const r = dividerBoardRect(PLATFORM_STUDIO, state, state.dividers[0]!);
  assert.ok(Math.abs(r.x1 - r.x0 - 60) < 1e-9);
});

test('a preview step takes no undo step', () => {
  let checkpoints = 0;
  const { state } = wardrobe();
  const cmds = createDesignCommands(PLATFORM_STUDIO, worked(() => state), { checkpoint: () => { checkpoints++; } }, { fittings: undefined, items: port, limits: port.limits });
  assert.equal(cmds.setShelfWidth(0, 50, undefined, { preview: true }), true);
  assert.equal(checkpoints, 0);
  assert.equal(cmds.setShelfWidth(0, 40), true);
  assert.equal(checkpoints, 1);
});

for (const back of ['nailed', 'grooved'] as const) test(`Make: a shorter shelf in a ${back} back is buildable, its open end held`, () => {
  const { state, cmds } = wardrobe(back);
  cmds.setShelfWidth(0, 60);
  const mp = makePiece(PLATFORM_STUDIO, alone(state), 1)!;
  const shelf = mp.boards.findIndex(b => b.name === 'Shelf');
  assert.ok(shelf >= 0);
  assert.deepEqual(mp.boards[shelf]!.openEnds, ['right']);
  const nails = mp.fittings.filter(f => f.kind === 'nail' && f.boards.includes(shelf));
  assert.ok(nails.length >= 2, 'the back is nailed into its edge');
  // Held by nothing at its open end, it is not buildable.
  const unheld: typeof mp = { ...mp, fittings: mp.fittings.map(f => nails.includes(f) ? { ...f, boards: f.boards.filter(b => b !== shelf) } : f) };
  assert.match(verifyPiece(PLATFORM_STUDIO, unheld).map(d => d.what).join(), /held by nothing at its open end/);
  assert.deepEqual(verifyPiece(PLATFORM_STUDIO, mp).map(d => d.kind + ': ' + d.what), []);
});
