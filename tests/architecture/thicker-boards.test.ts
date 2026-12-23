import { PLATFORM_CATALOG, PLATFORM_STUDIO } from '../helpers/platform-catalog';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createEditorModel } from '../../src/editing/application/projects/editor-model';
import type { CommandEffects } from '../../src/editing/application/commands/command-effects';
import { createDesignCommands } from '../../src/furniture/application/commands/design-commands';
import { createSceneCommands } from '../../src/layout/application/commands/scene-commands';
import type { EditorState } from '../../src/editing/application/projects/editor-scene';
import { createEditorState } from '../../src/furniture/application/projects/editor-state';
import { createPieceDescriber } from '../../src/spec/application/describe-piece';
import { SPEC_STEPS } from '../../src/spec/application/spec-steps';
import { specOffer } from '../../src/spec/application/spec-offer';
import { CATALOG_TOPICS } from '../../src/assistants/app/agent-catalog-topics';
import { cuttingList } from '../../src/build/domain/drawings/cutting-list';
import { materialSchedule } from '../../src/documents/domain/material-schedule';
import { placePieces } from '../../src/layout/domain/room-pieces';
import { buildModel } from '../../src/checks/domain/build-model';
import { BUILDER_PROFILES } from '../../src/checks/domain/catalog/builder-profiles';
import { boardEurM2 } from '../../src/catalogue/domain/engine/catalog/price-list';
import { quote } from '../../src/checks/domain/catalog/quote';
import { joinLayouts, pieceCutLayout } from '../../src/build/domain/make-cut-layout';
import { makePiece } from '../../src/build/domain/make-parts';
import { resolveMaterials } from '../../src/catalogue/domain/materials/configured-materials';
import { decorCatalog, decorCode, getDecor } from '../../src/catalogue/domain/materials/decor-catalog';
import { browseMaterials } from '../../src/catalogue/domain/materials/material-browser';
import { stockAt } from '../../src/catalogue/domain/materials/material-stocks';
import type { BoardDecorSKU } from '../../src/catalogue/domain/materials/decor-types';
import type { EditorDesign } from '../../src/design/domain/wardrobe/editor-design';

/** A bookcase whose shelves are 25 mm on 18 mm sides, as a new one of this width is. */
const bookcase = (carcassDecorId: string): EditorDesign => {
  const design = createEditorState(PLATFORM_STUDIO, 'bookcase', false, { w: 60 });
  return { ...design, materials: { ...resolveMaterials(design), carcassDecorId, frontDecorId: carcassDecorId } };
};
const inputOf = (design: EditorDesign) => ({ pieces: [{ id: 1, name: 'Bookcase', x: 0, y: 0, z: 0, angle: 0, design }] }) as never;
const carcassBoards = decorCatalog.filter(d => d.allowedZones.includes('carcass') && !d.stockOf);
/** A lacquered board (PerfectSense, PM), whose construction two of its entries leave out. */
const lacquered = (d: BoardDecorSKU) => d.construction === 'lacquered_mdf' || d.surfaceStructure === 'PM';
const melamine = carcassBoards.filter(d => (d.construction ?? 'melamine') === 'melamine' && !lacquered(d));

test('25 mm boards · every melamine board of a piece is sold 25 mm thick, for the carcass alone; no other board is', () => {
  assert.ok(melamine.length > 100, `${melamine.length} melamine boards`);
  for (const board of melamine) {
    const thick = stockAt(PLATFORM_STUDIO, board.id, 25, 'carcass');
    assert.ok(thick, `${board.id} at 25 mm`);
    assert.deepEqual([thick.stockOf, thick.name, decorCode(thick), thick.edgeBand], [board.id, board.name, decorCode(board), board.edgeBand], board.id);
    assert.deepEqual(thick.pbr, board.pbr, `${board.id}: the same pictures`);
    for (const zone of ['fronts', 'drawers', 'backing', 'worktop'] as const) assert.equal(stockAt(PLATFORM_STUDIO, board.id, 25, zone), undefined, `${board.id}: ${zone}`);
  }
  for (const board of carcassBoards.filter(d => !melamine.includes(d))) assert.equal(stockAt(PLATFORM_STUDIO, board.id, 25, 'carcass'), undefined, board.id);
});

test('25 mm boards · a 25 mm shelf is cut, taped and laid from the board\'s 25 mm stock, the sides from its 18 mm', () => {
  for (const board of melamine) {
    const made = makePiece(PLATFORM_STUDIO, inputOf(bookcase(board.id)), 1)!, thick = `${board.id}-board-25`;
    assert.ok(made.parts.some(p => p.cut.thickness === 2.5), 'the bookcase has 25 mm shelves');
    for (const p of made.parts.filter(p => p.stock !== 'back')) assert.equal(p.decorId, p.cut.thickness === 2.5 ? thick : board.id, `${board.id}: ${p.name}`);
    const layout = pieceCutLayout(PLATFORM_STUDIO, made);
    assert.deepEqual(layout.sheets.filter(s => s.thickness === 25).map(s => s.decorId), [thick], board.id);
    const tapes = joinLayouts([layout, layout]).band;
    assert.equal(tapes.find(b => b.decorId === thick)?.boardMm, 25, `${board.id}: its tape says which boards it covers`);
    assert.equal(tapes.find(b => b.decorId === board.id)?.boardMm, undefined);
  }
});

test('25 mm boards · the cut list, the drawings\' materials and the prices name the board at both thicknesses', () => {
  for (const id of ['egger-h1318-st10', 'kronospan-5981-bs', 'swiss-krono-d3025-ow', 'cleaf-fa45-penelope']) {
    const board = getDecor(PLATFORM_STUDIO, id), input = inputOf(bookcase(id)), pieces = placePieces(PLATFORM_STUDIO, input);
    const cut = cuttingList(PLATFORM_STUDIO, pieces).flatMap(t => t.rows).filter(r => r[5] === '25');
    assert.ok(cut.length && cut.every(r => r[6] === `Board 25 · ${decorCode(board)}`), `${id}: ${JSON.stringify(cut)}`);
    const rows = materialSchedule(PLATFORM_STUDIO, pieces).flatMap(t => t.rows).filter(r => r[1] === 'Carcass Board');
    assert.deepEqual(rows.map(r => [r[2], r[3]]), ['18mm', '25mm'].map(mm => [`${decorCode(board)} (${board.name})`, mm]), id);
    const lines = quote(PLATFORM_STUDIO, buildModel(PLATFORM_STUDIO, input), BUILDER_PROFILES[0]!, 'eur').lines.filter(l => l.group === 'boards');
    const priceOf = (mm: number) => lines.find(l => l.label.includes(`${mm} mm`))?.unitPrice;
    assert.ok(priceOf(25)! > priceOf(18)!, `${id}: a 25 mm board costs more: ${JSON.stringify(lines)}`);
  }
});

test('25 mm boards · a melamine board is priced by its thickness from 18 mm up; every other board as before', () => {
  assert.equal(boardEurM2(PLATFORM_STUDIO, 'egger-h1318-st10', 1.8), 14);
  assert.equal(boardEurM2(PLATFORM_STUDIO, 'egger-h1318-st10', 1.6), 14);
  assert.equal(Math.round(boardEurM2(PLATFORM_STUDIO, 'egger-h1318-st10-board-25', 2.5) * 100), 1944);
  const other = carcassBoards.find(d => d.construction === 'lacquered_mdf')!;
  assert.equal(boardEurM2(PLATFORM_STUDIO, other.id, 2.5), boardEurM2(PLATFORM_STUDIO, other.id, 1.8));
});

test('25 mm boards · each board is chosen once: in the Finish panel, by a search, and by an agent', () => {
  const offered = PLATFORM_STUDIO.offered('materials').map(entry => entry.item);
  const once = (ids: readonly string[], where: string) => {
    assert.deepEqual(ids.filter(id => getDecor(PLATFORM_STUDIO, id).stockOf), [], `${where}: no board twice`);
    for (const board of melamine) assert.ok(ids.includes(board.id), `${where}: ${board.id}`);
  };
  once(browseMaterials(offered, 'carcass').map(d => d.id), 'Finish');
  assert.deepEqual(browseMaterials(offered, 'carcass', 'H1318').map(d => d.id), ['egger-h1318-st10']);
  once((CATALOG_TOPICS.find(t => t.key === 'finishes')!.items(PLATFORM_STUDIO, PLATFORM_CATALOG) as readonly { id: string }[]).map(d => d.id), 'the catalog agents read');
  const finish = SPEC_STEPS.find(step => step.key === 'finish')!.fields['decor'] as unknown as { of: (design: unknown, offer: unknown) => readonly string[] };
  once(finish.of(bookcase('egger-h1318-st10'), specOffer(PLATFORM_CATALOG)), 'the finish step');
  // A studio that offers only the thicker one still offers it.
  assert.deepEqual(browseMaterials(offered.filter(d => d.id === 'egger-h1318-st10-board-25'), 'carcass').map(d => d.id), ['egger-h1318-st10-board-25']);
});

test('25 mm boards · a piece cut from the 25 mm stock throughout is described by the board it is', () => {
  const { describeDress } = createPieceDescriber({ studioCtx: PLATFORM_STUDIO });
  const finishes = describeDress(bookcase('egger-h1318-st10-board-25') as never, false).finishes;
  assert.equal(finishes['carcass'], 'egger-h1318-st10');
});

test('25 mm boards · a finish not listed that thick is taken and told once; one that is, or a piece without such boards, says nothing', () => {
  const model = createEditorModel(PLATFORM_STUDIO), said: string[] = [], [first] = model.scene.wardrobes;
  const commands = createSceneCommands(() => model.scene, { studioCtx: PLATFORM_STUDIO, checkpoint: () => {}, discardCheckpoint: () => {}, announce: m => { said.push(m); } });
  const shelved = [structuredClone(first!), structuredClone(first!)].map((piece, i) => Object.assign(piece, { id: 10 + i, x: 200 * (i + 1), state: bookcase('egger-h1318-st10') }));
  model.scene.wardrobes.push(...shelved as typeof model.scene.wardrobes);
  const lacquer = carcassBoards.find(d => d.construction === 'lacquered_mdf')!;
  const paint = (id: string) => commands.paintEveryPiece({ kind: 'decor', zone: 'carcass', id });
  assert.equal(paint('egger-u702-st9'), 3);
  assert.deepEqual(said, []);
  assert.equal(paint(lacquer.id), 3, 'no piece is refused');
  for (const piece of shelved) assert.equal(resolveMaterials(piece.state).carcassDecorId, lacquer.id);
  assert.deepEqual(said, [`${lacquer.name} (${decorCode(lacquer)}) is not listed 25 mm thick, and this piece has boards that thick. Ask your supplier, or choose another finish.`]);
  // From one lacquered board to another nothing is lost.
  said.length = 0;
  paint(carcassBoards.filter(d => d.construction === 'lacquered_mdf')[1]!.id);
  assert.deepEqual(said, []);
  // One piece, from its own Finish panel; where only `report` listens (an agent), it is told there.
  const single = (effects: CommandEffects) => {
    const design = bookcase('egger-h1318-st10') as EditorState;
    return createDesignCommands(PLATFORM_STUDIO, () => design, effects, { fittings: undefined, items: PLATFORM_STUDIO, limits: PLATFORM_STUDIO.limits });
  };
  const noticed: string[] = [], reported: string[] = [];
  assert.ok(single({ announce: m => { noticed.push(m); }, report: m => { reported.push(m); } }).setOwnDecor('carcass', lacquer.id));
  assert.deepEqual([noticed.length, reported.length], [1, 0]);
  assert.ok(single({ report: m => { reported.push(m); } }).setOwnDecor('carcass', lacquer.id));
  assert.deepEqual(reported, noticed);
});
