import { catalogFromSource } from '../../src/setup/domain/catalog-source';
import { studioContext } from '../../src/catalogue/domain/studio-context';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { createSceneCommands } from '../../src/layout/application/commands/scene-commands';
import type { EditorScene } from '../../src/editing/application/projects/editor-scene';
import { furnitureModule } from '../../src/furniture/domain/furniture';
import { presetChoice, type PiecePresetId } from '../../src/furniture/domain/piece-presets';
import type { EditorDesign } from '../../src/design/domain/wardrobe/editor-design';
import { doubledBoards } from '../helpers/doubled-boards';
import { deserializeBusinessProfile } from '../../src/setup/infrastructure/serialization/business-profile-codec';

/** B53 with joinery installed: chests start 100 cm wide and are held to 120, TV units start 55 cm high; the other storage
 * pieces and wardrobes are as before (own file: it installs a catalog for the whole process). */
const profile = deserializeBusinessProfile(readFileSync(new URL('../fixtures/businesses/joinery.json', import.meta.url), 'utf8'));
const testCatalog = catalogFromSource({ business: 'joinery', profile, assets: '/businesses/joinery/' });
const testStudio = studioContext(testCatalog);

const size = (design: EditorDesign) => [design.w, design.h, design.d];
const room = () => {
  const scene: EditorScene = { wardrobes: [], activeWardrobe: 0, nextWardrobeId: 1 };
  const commands = createSceneCommands(() => scene, { studioCtx: testStudio });
  return { commands, add: (id: PiecePresetId) => commands.addCabinet(false, 'regular', undefined, presetChoice(testStudio, id))! };
};

test('joinery storage · a new chest starts 100 cm wide with its own record and is held to 120', () => {
  const { commands, add } = room(), chest = add('chest');
  assert.deepEqual(size(chest.state), [100, 90, 45]);
  assert.deepEqual(chest.state.construction?.sizeLimitsMm, { kind: 'chestPiece', w: { max: 1200 } });
  assert.deepEqual(furnitureModule(chest.state).sizes(testStudio, chest.state).w, [20, 120]);
  commands.setCabinetSize('w', 130);
  assert.equal(chest.state.w, 120);
});

test('joinery storage · a new TV unit is 55 cm high; a new sideboard keeps its own size', () => {
  const { add } = room();
  assert.deepEqual(size(add('tv-unit').state), [200, 55, 40]);
  const sideboard = add('sideboard');
  assert.deepEqual(size(sideboard.state), [180, 75, 45]);
  assert.equal(sideboard.state.construction?.sizeLimitsMm, undefined);
});

test('joinery storage · a new wardrobe is still 240 × 240 and held to 300 cm wide', () => {
  const { commands } = room(), wardrobe = commands.addCabinet()!;
  assert.deepEqual([wardrobe.state.w, wardrobe.state.h], [240, 240]);
  assert.deepEqual(wardrobe.state.construction?.sizeLimitsMm?.kind, 'wardrobe');
  commands.setCabinetSize('w', 320);
  assert.equal(wardrobe.state.w, 300);
});

test('joinery storage · Reset keeps a chest 100 wide with its chestPiece record', () => {
  const { commands, add } = room(), chest = add('chest');
  chest.state.profile = { ...chest.state.profile, needs: { ...chest.state.profile.needs, folded: 3 } };
  assert.equal(commands.resetCabinet(), true);
  assert.equal(chest.state.w, 100);
  assert.equal(chest.state.piecePreset, 'chest');
  assert.equal(chest.state.profile.needs.folded, 24);
  assert.deepEqual(chest.state.construction?.sizeLimitsMm, { kind: 'chestPiece', w: { max: 1200 } });
});

test('joinery storage · on its own 12 cm legs and 19 mm boards, what stands to the top of a shoe cabinet and lockers still does', () => {
  const { add } = room();
  for (const [id, kinds] of [['shoe-cabinet', ['shoe', 'shoe', 'shoe', 'shoe']], ['lockers', ['long', 'shelf']]] as const) {
    const { state } = add(id), items = state.secs[0]!;
    assert.deepEqual(items.map(it => it.k), kinds, `${id} opens built, not empty`);
    // 4.2 cm lower inside than the platform's: the highest gives it up, so nothing lies right under the top.
    assert.ok(Math.abs(Math.max(...items.map(it => it.y! + it.h)) - (state.h - 12 - 3.8)) < .05, id);
    assert.deepEqual(doubledBoards(testStudio, state), [], id);
  }
});
