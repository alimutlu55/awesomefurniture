import assert from 'node:assert/strict';
import test from 'node:test';
import { createSceneCommands } from '../../src/application/commands/scene-commands';
import { buildStarterDesign } from '../../src/application/projects/build-starter-design';
import { projectToScene, startingScene } from '../../src/application/projects/editor-mapper';
import type { EditorCabinet } from '../../src/application/projects/editor-scene';
import { PIECE_PRESETS, presetChoice, type PiecePresetId } from '../../src/domain/furniture/piece-presets';

/** B53 in the public app: storage pieces (`PIECE_PRESETS`) made through the one creation path. */

/** What each creator made at ffeb11b4, before B53 (the Add sheet, `addPiece` and a starter link made the same piece). */
const before = (name: string, size: { w: number; h: number; d: number }, z: number, piecePreset: PiecePresetId,
  needs: { folded?: number; shoes?: number; small?: number }): EditorCabinet => ({
  id: 1, name, x: 0, y: 0, z, angle: 0,
  state: {
    ...size, n: 1, wt: [100, 100, 100, 100, 100, 100], secs: [[], [], [], [], [], []], dividers: [], fin: 'Oak', doors: 'none',
    profile: {
      needs: { short: 0, long: 0, pants: 0, folded: 0, shoes: 0, small: 0, handbags: 0, ...needs },
      reach: 185, longDrop: 160, upper: 'none', drawers: 'auto', allowLift: false, density: 'comfort', growth: 15, jackets: 0,
      coats: 0, accessible: false, reachStd: 185, engaged: false,
    },
    proposal: null,
    materials: {
      carcassDecorId: 'egger-h1318-st10', frontDecorId: 'egger-h1318-st10', handleFinish: 'brushed_brass',
      internalAccessoryFinish: 'anodized_champagne', linkedDecors: true,
    },
    sel: 0, item: -1, divider: -1, space: null, open: false, piecePreset,
  },
});
const BEFORE_B53: Record<PiecePresetId, EditorCabinet> = {
  chest: before('Chest of drawers 1', { w: 80, h: 90, d: 45 }, 22.5, 'chest', { folded: 24, small: 30 }),
  sideboard: before('Sideboard 1', { w: 180, h: 75, d: 45 }, 22.5, 'sideboard', { small: 30 }),
  'tv-unit': before('TV unit 1', { w: 200, h: 50, d: 40 }, 20, 'tv-unit', { small: 24 }),
  'shoe-cabinet': before('Shoe cabinet 1', { w: 80, h: 120, d: 35 }, 17.5, 'shoe-cabinet', { shoes: 16 }),
};

const fromAddSheet = (id: PiecePresetId) => {
  const scene = startingScene();
  return createSceneCommands(() => scene).addCabinet(false, 'regular', undefined, presetChoice(id));
};
const fromAddPiece = (id: PiecePresetId) => {
  const scene = startingScene(), added = createSceneCommands(() => scene).addPiece({ family: 'cabinet', id });
  return scene.wardrobes.find(piece => String(piece.id) === added?.id);
};
/** A starter is a saved project: read back as JSON, without the keys the mapper leaves undefined. */
const fromStarter = (id: PiecePresetId) => {
  const project = buildStarterDesign({ kind: 'piece', preset: id }, 'starter'), piece = project && projectToScene(project)?.wardrobes[0];
  return piece && JSON.parse(JSON.stringify(piece)) as EditorCabinet;
};

for (const preset of PIECE_PRESETS) test(`storage pieces · a new ${preset.name} is the design it was before B53, from every creator`, () => {
  for (const [creator, make] of [['Add sheet', fromAddSheet], ['addPiece', fromAddPiece], ['starter link', fromStarter]] as const) {
    const piece = make(preset.id);
    assert.ok(piece, creator);
    assert.deepEqual(piece, BEFORE_B53[preset.id], creator);
    assert.equal(piece.state.construction?.sizeLimitsMm, undefined, creator);
  }
});
