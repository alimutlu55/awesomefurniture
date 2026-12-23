import { catalogFromSource } from '../../src/setup/domain/catalog-source';
import { studioContext } from '../../src/catalogue/domain/studio-context';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createSceneCommands } from '../../src/layout/application/commands/scene-commands';
import { buildModel } from '../../src/checks/domain/build-model';
import { hardware } from '../../src/catalogue/domain/hardware/hardware-registry';
import { pieceVariant } from '../../src/catalogue/domain/hardware/piece-variants';
import { CABINET_HANGER_ENTRY } from '../../src/catalogue/domain/hardware/legs-brackets-hardware';
import { PULL_DOWN_RAIL_ENTRY } from '../../src/catalogue/domain/hardware/pullout-hardware';
import { createKitchenDesign } from '../../src/furniture/domain/kitchen/kitchen-design';
import { findHinge } from '../../src/furniture/domain/wardrobe/hinge-rules';
import type { EditorDesign } from '../../src/design/domain/wardrobe/editor-design';
import { deserializeBusinessProfile } from '../../src/setup/infrastructure/serialization/business-profile-codec';

/**
 * A studio's own products carry what the studio says they carry: the engine holds a piece to the rating of the product
 * it uses, not to the platform product's. The joinery fixture with a stronger pull-down rail and a lighter wall hanger
 * of its own, each its default.
 */
const raw = JSON.parse(readFileSync(new URL('../fixtures/businesses/joinery.json', import.meta.url), 'utf8'));
raw.collections['pull-down-rails'].own = [{ id: 'heavy-20', name: 'Atelier heavy lift', code: 'ADB-L20', supplier: 'Atelier du Bois', loadKg: 20 }];
raw.collections['pull-down-rails'].defaults.pieces.wardrobe = 'b:joinery:heavy-20';
raw.collections['wall-unit-hangers'].own = [{ id: 'light-30', name: 'Atelier light hanger', code: 'ADB-H30', supplier: 'Atelier du Bois', loadKg: 30 }];
raw.collections['wall-unit-hangers'].defaults.pieces.kitchen = 'b:joinery:light-30';
const testCatalog = catalogFromSource({ business: 'joinery', profile: deserializeBusinessProfile(JSON.stringify(raw)), assets: 'https://assets.example/joinery/' });
const testStudio = studioContext(testCatalog);
const port = studioContext(testCatalog);

const at = (design: EditorDesign, y = 0) => ({ pieces: [{ id: 1, name: 'W', x: 0, y, z: 0, angle: 0, design }] });
function newWardrobe(change: Partial<EditorDesign>): EditorDesign {
  const scene = { wardrobes: [], activeWardrobe: 0, nextWardrobeId: 1 };
  const added = createSceneCommands(() => scene as never, { studioCtx: port } as never).addCabinet()!;
  return Object.assign(added.state, change) as unknown as EditorDesign;
}

test('own ratings · a pull-down rail lifts what the studio\'s own product lifts', () => {
  const design = newWardrobe({ w: 104, h: 240, n: 1, wt: [1], secs: [[{ k: 'lift', h: 120, purpose: 'long' }]] } as Partial<EditorDesign>);
  assert.equal(pieceVariant(testStudio, design, PULL_DOWN_RAIL_ENTRY).loadKg, 20);
  assert.notEqual(PULL_DOWN_RAIL_ENTRY.rules.ratedLoadKg, 20);
  const lift = buildModel(testStudio, at(design)).pieces[0]!.loads.find(l => l.kind === 'lift-load')!;
  assert.equal(lift.limit, 20);
});

test('own ratings · a wall unit hangs on what the studio\'s own hangers carry', () => {
  const design = { ...createKitchenDesign(testStudio, 'upper', 'lift'), construction: newWardrobe({}).construction } as EditorDesign;
  const used = pieceVariant(testStudio, { construction: { hardware: { [CABINET_HANGER_ENTRY.key]: 'b:joinery:light-30' } } }, CABINET_HANGER_ENTRY);
  assert.equal(used.loadKg, 30);
  const hung = { ...design, construction: { ...design.construction, hardware: { ...design.construction?.hardware, [CABINET_HANGER_ENTRY.key]: 'b:joinery:light-30' } } } as EditorDesign;
  const load = buildModel(testStudio, at(hung, 140)).pieces[0]!.loads.find(l => l.kind === 'hanger-load')!;
  assert.equal(load.limit, 30);
  assert.ok(load.utilisation > 1, 'a full wall unit is too much for a 30 kg pair');
});

test('own ratings · a door is held to the hinge it hangs on', () => {
  const design = newWardrobe({ w: 104, h: 240, n: 2, wt: [1, 1], doors: 'hinged' } as Partial<EditorDesign>);
  const piece = buildModel(testStudio, at(design)).pieces[0]!, hinges = piece.make.fittings.filter(f => f.kind === 'hinge');
  assert.ok(hinges.length > 0);
  for (const l of piece.loads.filter(q => q.kind === 'hinge-load')) {
    const own = hinges.filter(f => f.boards[0] === l.board);
    assert.equal(l.limit, own.reduce((s, f) => s + findHinge(testStudio, f.item)!.loadKg, 0));
  }
  assert.ok(hardware('hinge'));
});
