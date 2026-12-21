import { catalogFromSource } from '../../src/domain/catalog/catalog-source';
import { studioContext } from '../../src/domain/catalog/studio-context';
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import test from 'node:test';
import { createDesignCommands } from '../../src/application/commands/design-commands';
import { createEditorState } from '../../src/application/projects/editor-state';
import { stampNewPiece } from '../../src/domain/catalog/stamp';
import { pieceConstruction } from '../../src/domain/construction/piece-construction';
import { cuttingList } from '../../src/domain/drawings/cutting-list';
import { placePieces } from '../../src/domain/drawings/room-pieces';
import { assemblyGate } from '../../src/domain/engine/assembly-gate';
import { inspect } from '../../src/domain/engine/inspect';
import { createKitchenDesign } from '../../src/domain/kitchen/kitchen-design';
import { makePiece } from '../../src/domain/make/make-parts';
import { verifyPiece } from '../../src/domain/make/make-verify';
import { createInitialDesign } from '../../src/domain/wardrobe/default-design';
import type { EditorDesign } from '../../src/domain/wardrobe/editor-design';
import { deserializeBusinessProfile } from '../../src/infrastructure/serialization/business-profile-codec';
import { alone } from './rule-fixtures';
import { catalogPort } from '../../src/domain/catalog/catalog-port';
import { ownMaterialStock } from './own-material-stock';
import { changeParameters } from '../helpers/complete-profile';
const installedPort = () => catalogPort(testCatalog);

/** B12 with a business profile installed: joinery's oak, with an 8 mm back, 10 mm partition setback and 20 mm fitting
 * setback for its new pieces (own file: it installs a catalog for the whole process). */
const joinery = JSON.parse(readFileSync(new URL('../fixtures/businesses/joinery.json', import.meta.url), 'utf8'));
const oakBacking10 = { ...ownMaterialStock(joinery.collections.materials.own, 'oak-backing'),
  id: 'oak-backing-10', name: 'Atelier Oak backing 10mm', thicknessMm: 10 };
// The pieces here are sized before they are stamped (a 160 × 220 wardrobe), so joinery's wardrobe starting sizes (B51,
// 240 × 240, which the stamp applies to a new piece) are left out: they would widen its two bays past a shelf's span.
// B91: left out means the registries' own starting size, stated.
const profile = deserializeBusinessProfile(JSON.stringify(changeParameters({
  ...joinery,
  collections: { ...joinery.collections, materials: { ...joinery.collections.materials, own: [...joinery.collections.materials.own, oakBacking10] } },
}, {
  wardrobeDefaultWidth: undefined, wardrobeDefaultHeight: undefined,
  backThickness: { defaults: { wardrobe: 8, kitchen: 8 } },
  partitionSetback: { defaults: { wardrobe: 10, kitchen: 10 } },
  fittingSetback: { defaults: { wardrobe: 20 } },
})));
const testCatalog = catalogFromSource({ business: 'joinery', profile, assets: 'https://assets.example/joinery/' });
const testKnown = studioContext(testCatalog);

const BACKING_8 = 'b:joinery:oak-backing', BACKING_10 = 'b:joinery:oak-backing-10';
/** Two bays, drawers in the first. */
const withDrawers = (design: EditorDesign): EditorDesign =>
  ({ ...design, w: 160, h: 220, n: 2, secs: [[{ k: 'drawer', h: 20 }, { k: 'drawer', h: 20 }], [{ k: 'shelf', h: 40 }], [], [], [], []] } as EditorDesign);

test('backs catalog · a new wardrobe takes joinery’s 8 mm oak back and its setbacks', () => {
  const { design, skipped } = stampNewPiece(withDrawers(createInitialDesign()), installedPort().stamp, testKnown);
  assert.deepEqual(skipped, []);
  assert.equal(design.materials?.backingDecorId, BACKING_8);
  assert.equal(design.construction?.backThicknessMm, 8);
  assert.ok(design.construction?.stockBacked?.includes('back'), 'the back is cut from the backing stock');
  assert.deepEqual([design.construction?.partitionSetbackMm, design.construction?.fittingSetbackMm], [10, 20]);
  const built = pieceConstruction(testKnown, design);
  assert.deepEqual([built.backThickness, built.partitionSetback, built.fittingSetback], [8, 10, 20]);

  const mp = makePiece(testKnown, alone(design), 1);
  assert.ok(mp);
  assert.deepEqual(verifyPiece(testKnown, mp).map(f => f.what), [], 'Make proves it');
  assert.ok(mp.boards.find(b => b.name === 'Back')!.cut.thickness > .79, 'an 8 mm back');
  assert.deepEqual(assemblyGate(inspect(testKnown, alone(design), { profiles: [] }).evaluation, 1).blockers, [], 'the live check passes');

  const rows = cuttingList(testKnown, placePieces(testKnown, alone(design))).flatMap(t => t.rows);
  const back = rows.find(r => r[1] === 'Back')!, bottoms = rows.filter(r => r[1] === 'Box bottom');
  assert.ok(back.some(cell => /^Back panel 8 · .*ADB-OAK/.test(String(cell))), `the back is labelled with the 8 mm SKU: ${back.join(' | ')}`);
  assert.ok(bottoms.length > 0, 'the drawers have bottoms');
  for (const bottom of bottoms) {
    assert.ok(bottom.some(cell => /^Back panel 6\b/.test(String(cell))), `a drawer bottom is cut 6 mm: ${bottom.join(' | ')}`);
    assert.ok(!bottom.some(cell => String(cell).includes('ADB-OAK')), 'never labelled with the 8 mm oak backing');
  }
});

test('backs catalog · a kitchen unit keeps its own setback for shelves', () => {
  const { design, skipped } = stampNewPiece(createKitchenDesign(testKnown, 'base'), installedPort().stamp, testKnown);
  // Joinery's kitchen carcass (egger-u708-st9) has no 8 mm backing: the unit keeps its 6 mm back.
  assert.deepEqual(skipped.filter(s => s.key === 'backThickness').map(s => s.reason), ['missing-stock']);
  assert.equal(pieceConstruction(testKnown, design).backThickness, 6);
  assert.equal(design.construction?.partitionSetbackMm, 10);
  assert.equal(design.construction?.fittingSetbackMm, undefined);
  assert.equal(pieceConstruction(testKnown, design).fittingSetback, undefined);
});

test('backs catalog · choosing an 8 mm backing on a 6 mm stock-backed piece makes the back 8 mm, in one undo step', () => {
  const stamped = stampNewPiece(createInitialDesign(), installedPort().stamp, testKnown).design;
  const state = { ...createEditorState(installedPort()), ...stamped,
    materials: { ...stamped.materials!, backingDecorId: 'egger-h3170-st12-backing-6' },
    construction: { ...stamped.construction!, backThicknessMm: 6 } };
  let steps = 0, reported = '';
  const commands = createDesignCommands(testKnown, () => state, { checkpoint: () => { steps++; }, report: message => { reported = message; } }, { fittings: undefined, items: catalogPort(testCatalog), limits: catalogPort(testCatalog).limits });
  assert.equal(commands.setOwnDecor('backing', BACKING_8), true, reported);
  assert.equal(steps, 1, 'one undo step');
  assert.equal(state.materials?.backingDecorId, BACKING_8);
  assert.equal(state.construction?.backThicknessMm, 8);
  assert.ok(state.construction?.stockBacked?.includes('back'));

  assert.equal(commands.setOwnDecor('backing', BACKING_10), false, 'a nailed back stops at 8 mm');
  assert.match(reported, /nail/);
  assert.equal(state.construction?.backThicknessMm, 8, 'the refused choice changes nothing');
  assert.equal(state.materials?.backingDecorId, BACKING_8);
});
