import { catalogFromSource } from '../../src/domain/catalog/catalog-source';
import { studioContext } from '../../src/domain/catalog/studio-context';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { createSceneCommands } from '../../src/application/commands/scene-commands';
import type { EditorScene } from '../../src/application/projects/editor-scene';
import { param } from '../../src/domain/construction/parameters';
import { ventilationGrille } from '../../src/domain/kitchen/ventilation';
import { wardrobePanelThickness } from '../../src/domain/wardrobe/carcass';
import { deserializeBusinessProfile } from '../../src/infrastructure/serialization/business-profile-codec';
import { catalogPort } from '../../src/domain/catalog/catalog-port';
const installedPort = () => catalogPort(testCatalog);

/** B54 with joinery installed: 22 mm end panels and 600 × 80 mm grilles. Joinery asks for 19 mm carcasses, but its kitchen
 * carcass material has no 19 mm stock, so a kitchen unit's carcass stays 18 mm (the stamp skips it as missing-stock). A pane added beside a unit or on
 * its own is 2.2 cm, a typed panel width wins, and a grille switched on takes the other size fitted to the unit (own file:
 * it installs a catalog for the whole process). */
const profile = deserializeBusinessProfile(readFileSync(new URL('../fixtures/businesses/joinery.json', import.meta.url), 'utf8'));
const testCatalog = catalogFromSource({ business: 'joinery', profile, assets: '/businesses/joinery/' });
const testKnown = studioContext(testCatalog);

const room = () => {
  const scene: EditorScene = { wardrobes: [], activeWardrobe: 0, nextWardrobeId: 1 };
  return { scene, commands: createSceneCommands(() => scene, { studioCtx: installedPort() }) };
};

test('joinery · a new base unit saves 22 mm end panels and a 600 × 80 mm grille; its carcass stays 18 mm', () => {
  const base = room().commands.addKitchenUnit('base')!;
  const { endPanelThicknessMm, ventGrilleWidthMm, ventGrilleHeightMm } = base.state.construction ?? {};
  assert.deepEqual([endPanelThicknessMm, ventGrilleWidthMm, ventGrilleHeightMm], [22, 600, 80]);
  assert.equal(wardrobePanelThickness(testKnown, base.state), 1.8, 'the end panel is not the carcass board');
  assert.equal(param(testKnown, base.state, 'endPanelDefaultThickness'), 22);
});

test('joinery · a pane added beside the selected base unit is 2.2 at x 31.1; a standalone pane is 2.2', () => {
  const { commands } = room();
  const base = commands.addKitchenUnit('base')!;
  const pane = commands.addKitchenUnit('end-panel')!;
  assert.deepEqual([pane.x, pane.state.w], [base.x + 30 + 1.1, 2.2]);
  assert.equal(pane.x, 31.1);
  assert.equal(pane.state.construction?.endPanelThicknessMm, undefined);
  const alone = room().commands.addKitchenUnit('end-panel')!;
  assert.equal(alone.state.w, 2.2);
});

test('joinery · a pane added beside a selected filler or sink takes the business value too: 2.2', () => {
  const { commands } = room();
  commands.addKitchenUnit('base');
  const filler = commands.addKitchenUnit('filler')!;
  assert.equal(filler.state.unit, 'filler');
  const pane = commands.addKitchenUnit('end-panel')!;
  assert.equal(pane.state.unit, 'end-panel');
  assert.equal(pane.state.w, 2.2);
  const sinkRoom = room();
  sinkRoom.commands.addKitchenUnit('base');
  sinkRoom.commands.addKitchenUnit('sink-top');
  assert.equal(sinkRoom.commands.addKitchenUnit('end-panel')!.state.w, 2.2);
});

test('joinery · a unit typed to a right panel of 1.8 keeps 1.8', () => {
  const { scene, commands } = room();
  commands.addKitchenUnit('base');
  assert.ok(commands.setKitchenConstruction('rightPanelThickness', 1.8));
  const state = scene.wardrobes[0]!.state;
  assert.equal(state.rightPanelThickness, 1.8);
  assert.equal(param(testKnown, state, 'rightPanelThickness'), 1.8);
});

test('joinery · a fridge unit: the width typed gives height 8; the height typed first gives width 60 at most', () => {
  const width = room();
  width.commands.addKitchenUnit('fridge-under');
  assert.ok(width.commands.setKitchenConstruction('ventilationWidth', 45));
  const a = width.scene.wardrobes[0]!.state;
  assert.deepEqual([a.ventilationWidth, a.ventilationHeight], [45, 8]);
  assert.deepEqual([ventilationGrille(a)?.width, ventilationGrille(a)?.height], [45, 8]);

  const height = room();
  const fridge = height.commands.addKitchenUnit('fridge-under')!;
  assert.equal(fridge.state.w, 60);
  assert.ok(height.commands.setKitchenConstruction('ventilationHeight', 6));
  const b = height.scene.wardrobes[0]!.state;
  assert.deepEqual([b.ventilationWidth, b.ventilationHeight], [60, 6]);
  assert.deepEqual([ventilationGrille(b)?.width, ventilationGrille(b)?.height], [60, 6]);
});

test('joinery · a unit that already has a grille keeps its other size when one is changed', () => {
  const { scene, commands } = room();
  commands.addKitchenUnit('fridge-under');
  assert.ok(commands.setKitchenConstruction('ventilationWidth', 45));
  assert.ok(commands.setKitchenConstruction('ventilationHeight', 6));
  assert.deepEqual([scene.wardrobes[0]!.state.ventilationWidth, scene.wardrobes[0]!.state.ventilationHeight], [45, 6]);
  assert.ok(commands.setKitchenConstruction('ventilationWidth', 50));
  assert.deepEqual([scene.wardrobes[0]!.state.ventilationWidth, scene.wardrobes[0]!.state.ventilationHeight], [50, 6]);
});
