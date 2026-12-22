import { PLATFORM_CATALOG, PLATFORM_STUDIO } from '../helpers/platform-catalog';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createEditorState } from '../../src/application/projects/editor-state';
import { createPieceDescriber } from '../../src/application/spec/describe-piece';
import { SPEC_STEPS } from '../../src/application/spec/spec-steps';
import { specOffer } from '../../src/application/spec/build-from-spec';
import { CATALOG_TOPICS } from '../../src/app/agent-catalog-topics';
import { resolveMaterials } from '../../src/domain/materials/configured-materials';
import { decorCatalog, decorCode, getDecor } from '../../src/domain/materials/decor-catalog';
import { browseMaterials } from '../../src/domain/materials/material-browser';
import { stockAt } from '../../src/domain/materials/material-stocks';
import type { BoardDecorSKU } from '../../src/domain/materials/decor-types';
import type { EditorDesign } from '../../src/domain/wardrobe/editor-design';

/** A bookcase whose shelves are 25 mm on 18 mm sides, as a new one of this width is. */
const bookcase = (carcassDecorId: string): EditorDesign => {
  const design = createEditorState(PLATFORM_STUDIO, 'bookcase', false, { w: 60 });
  return { ...design, materials: { ...resolveMaterials(design), carcassDecorId, frontDecorId: carcassDecorId } };
};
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
