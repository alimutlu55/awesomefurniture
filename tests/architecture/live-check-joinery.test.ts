import { catalogFromSource } from '../../src/setup/domain/catalog-source';
import { studioContext } from '../../src/catalogue/domain/studio-context';
import { reshareKitchenContents } from '../../src/furniture/domain/kitchen/kitchen-design';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { pieceMethods } from '../../src/furniture/domain/construction/piece-methods';
import { LEG_ENTRY } from '../../src/catalogue/domain/hardware/hardware-registry';
import { pieceVariant } from '../../src/catalogue/domain/hardware/piece-variants';
import { makePiece } from '../../src/build/domain/make-parts';
import { validateForManufacture } from '../../src/checks/domain/drawings/manufacturing-validation';
import { deserializeBusinessProfile } from '../../src/setup/infrastructure/serialization/business-profile-codec';
import { createMakePanelTabs } from '../../src/documents/presentation/make/make-panel-tabs';
import { liveCheck, PASSES, passes, sceneWith } from './live-check-fixtures';

/** B32 with joinery installed (own file: it installs a catalog for the whole process). joinery's pieces stand on its own
 * Sockel 120 legs (100–150 mm), so a plinth of 16 cm, inside joinery's own 10–16, cannot be built: the evaluation, the
 * gate and the release all say so, naming the leg. */
const profile = deserializeBusinessProfile(readFileSync(new URL('../fixtures/businesses/joinery.json', import.meta.url), 'utf8'));
const testCatalog = catalogFromSource({ business: 'joinery', profile, assets: '/businesses/joinery/' });
const testStudio = studioContext(testCatalog);
const { hardwareDisplay } = createMakePanelTabs({ studioCtx: testStudio });

const wardrobeAt = (plinthHeight: number, changes: object = {}) => sceneWith(commands => {
  const added = commands.addCabinet();
  assert.ok(added);
  Object.assign(added.state, { w: 200, h: 230, plinthHeight, ...changes });
  assert.equal(pieceMethods(added.state).base, 'legs');
  assert.equal(pieceVariant(testStudio, added.state, LEG_ENTRY).name, 'Sockel 120');
}, testCatalog).input();

const sixteen = (mark: string) => `${mark} Plinth height 16 cm cannot be built on Sockel 120 (10–15 cm; 0 for none)`;

function assertBlocked(check: ReturnType<typeof liveCheck>, mark: string) {
  assert.deepEqual(check.blockers, [`manufacturing:method-limit:${mark}:plinthHeight`]);
  assert.deepEqual(check.titles, [sixteen(mark)]);
  assert.equal(check.gate, false);
  assert.equal(check.ready, false);
  assert.deepEqual(check.release, [sixteen(mark)], 'BLOCKING on the check sheet');
}

test('joinery · a 200 × 230 wardrobe on Sockel 120 at 16 cm is blocked in all three, naming the leg', () => {
  assertBlocked(liveCheck(wardrobeAt(16), 1, testCatalog), 'W1');
});

test('joinery · the same wardrobe at 12 cm passes all three', () => {
  assert.deepEqual(passes(liveCheck(wardrobeAt(12), 1, testCatalog)), PASSES);
});

test('joinery · a base unit at 16 cm is blocked the same way', () => {
  const { input } = sceneWith(commands => {
    const added = commands.addKitchenUnit('base');
    assert.ok(added);
    added.state.plinthHeight = 16;
    // Its Shelves (a plain unit holds them now) laid out for the lower inside, as the editor refits a unit's contents.
    Object.assign(added.state, reshareKitchenContents(testStudio, added.state, added.state.h));
  }, testCatalog);
  const mark = liveCheck(input(), 1, testCatalog).blockers[0]?.split(':')[2] ?? '';
  assertBlocked(liveCheck(input(), 1, testCatalog), mark);
});

test('joinery · a run of three base units at 12 cm passes all three', () => {
  const { input } = sceneWith(commands => {
    for (let i = 0; i < 3; i++) {
      const added = commands.addKitchenUnit('base');
      assert.ok(added);
      added.state.plinthHeight = 12;
    }
  }, testCatalog);
  for (const piece of [1, 2, 3]) assert.deepEqual(passes(liveCheck(input(), piece, testCatalog)), PASSES, `piece ${piece}`);
});

test('joinery · a wardrobe with hinged doors passes the release with no list finding, and Make buys joinery\'s hinge and leg', () => {
  // Two bays of hinged doors in joinery's own Shaker 80/8, in a decor it is made in: one 200 cm bay would hang two 998 mm
  // leaves, too wide for any hinge (leaf-width, rightly).
  const input = wardrobeAt(12, { doors: 'hinged', n: 2, wt: [1, 1] });
  const design = input.pieces[0]!.design;
  design.fronts = { ...design.fronts, style: 'b:joinery:shaker-80' };
  design.materials = { ...design.materials!, frontDecorId: 'egger-u702-st9' };
  const doors = makePiece(testStudio, input, 1)!.parts.filter(part => part.stock === 'door');
  assert.ok(doors.length && doors.every(part => part.name === 'Door, Shaker 80/8'), 'joinery\'s doors are styled: ' + doors.map(part => part.name).join(', '));
  assert.deepEqual(validateForManufacture(testStudio, input).findings.filter(f => f.id.startsWith('list:')), [], 'joinery\'s styled fronts are counted as the cutting list names them');
  assert.deepEqual(passes(liveCheck(input, 1, testCatalog)), PASSES);
  const bought = makePiece(testStudio, input, 1)!.buy.map(line => hardwareDisplay(line).name);
  assert.ok(bought.includes('Atelier 110° · ADB-H110'), JSON.stringify(bought));
  assert.ok(bought.includes('Sockel 120 · SK120'), JSON.stringify(bought));
});
