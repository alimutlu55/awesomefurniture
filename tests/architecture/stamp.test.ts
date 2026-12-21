import { PLATFORM_SOURCE } from '../helpers/platform-catalog';
import assert from 'node:assert/strict';
import test from 'node:test';
import { createSceneCommands } from '../../src/application/commands/scene-commands';
import { createEditorModel } from '../../src/application/projects/editor-model';
import { startingScene } from '../../src/application/projects/editor-mapper';
import { createEditorState } from '../../src/application/projects/editor-state';
import type { EditorCabinet } from '../../src/application/projects/editor-scene';
import { catalogFromSource } from '../../src/domain/catalog/catalog-source';
import { studioContext } from '../../src/domain/catalog/studio-context';
import { platformCatalog } from '../../src/domain/catalog/platform-catalog';
import { resolveCatalog } from '../../src/domain/catalog/resolve-catalog';
import { stampNewPiece } from '../../src/domain/catalog/stamp';
import { createKitchenDesign } from '../../src/domain/kitchen/kitchen-design';
import { createInitialDesign } from '../../src/domain/wardrobe/default-design';
import { catalogPort } from '../../src/domain/catalog/catalog-port';
import { completeProfile } from '../helpers/complete-profile';

// B87: there is no fallback to compare with any more: the public catalog resolved from its source, as a page resolves it,
// makes the same pieces as the platform's catalog passed in by hand.
test('the public catalog resolved from its source leaves fresh pieces and neighbour-matched parts the same as the platform\'s', () => {
  function creations(port: () => ReturnType<typeof catalogPort>) {
    const add = () => {
      const scene = startingScene();
      const commands = createSceneCommands(() => scene, { studioCtx: port() });
      return [commands.addCabinet(), commands.addKitchenUnit('base')];
    };
    const extend = (x: number, z = 0, angle = 0) => {
      const unit = (id: number, x: number, z: number, angle: number): EditorCabinet => ({
        id, name: 'Base ' + id, x, y: 0, z, angle,
        state: { ...createKitchenDesign(port().items, 'base'), sel: 0, item: -1, divider: -1, space: null, open: false },
      });
      const scene = { wardrobes: [unit(1, 0, 0, 0), unit(2, x, z, angle)], activeWardrobe: 1, nextWardrobeId: 3 };
      return createSceneCommands(() => scene, { studioCtx: port() }).extendKitchenRun(1);
    };
    const scene = startingScene();
    const commands = createSceneCommands(() => scene, { studioCtx: port() });
    assert.ok(commands.addKitchenUnit('base'));
    const endPanel = commands.addKitchenUnit('end-panel');
    const standalone = (preset: string) => {
      const empty = { wardrobes: [], activeWardrobe: 0, nextWardrobeId: 1 };
      const part = createSceneCommands(() => empty, { studioCtx: port() }).addKitchenUnit(preset);
      assert.ok(part, preset);
      return part;
    };
    return {
      fresh: [createEditorState(port()), createEditorModel(port()).scene.wardrobes[0], ...add(), standalone('filler'), standalone('end-panel')],
      inherited: [endPanel, extend(63), extend(59, 65.8, -90)],
    };
  }
  const platform = creations(() => catalogPort(platformCatalog()));
  assert.ok(platform.fresh.every(Boolean) && platform.inherited.every(Boolean));
  const resolved = catalogFromSource(PLATFORM_SOURCE);
  assert.deepEqual(creations(() => catalogPort(resolved)), platform);
});

test('defaults that do not fit are skipped without changing the piece', () => {
  const result = resolveCatalog(completeProfile({
    parameters: { plinthHeight: { defaults: { kitchen: 30 } }, carcassThickness: { defaults: { wardrobe: 25 } } },
    collections: {
      materials: {
        own: [{
          id: 'oak-25', name: 'Natural Halifax Oak 25mm', code: 'H1318', supplier: 'Egger', surface: 'ST10',
          category: 'wood_melamine', construction: 'melamine', zones: ['carcass', 'fronts', 'drawers'], thicknessMm: 25,
          edgeBandMm: 1, edgeBandMatching: 'matching', edgeBanding: '1mm ABS matching', grain: 'vertical',
          colour: '#b89b72', description: '25mm Natural Halifax Oak carcass board',
        }],
      },
    },
  }), { business: 'test-shop' });
  assert.ok(result.ok);
  const known = studioContext(result.catalog);
  const kitchen = createKitchenDesign(known, 'base');
  kitchen.h = 103;
  assert.deepEqual(stampNewPiece(kitchen, result.catalog, known), {
    design: kitchen, skipped: [{ key: 'plinthHeight', value: 30, reason: 'outside-range' }],
  });

  const wardrobe = { ...createInitialDesign(), w: 70, h: 220,
    secs: [[{ k: 'sdrawer' as const, h: 12, y: 30 }], [], [], [], [], []] };
  assert.deepEqual(stampNewPiece(wardrobe, result.catalog, known), {
    design: wardrobe, skipped: [{ key: 'carcassThickness', value: 25, reason: 'does-not-fit' }],
  });
});
