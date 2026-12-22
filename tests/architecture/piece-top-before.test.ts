// A piece that says nothing of its top (its own thickness, how far it stands out, its edge) is built as it was before a
// top could have any of them: every storage preset, a wardrobe with hinged, sliding and no doors, a sloped one, one of
// thick boards, and one with its sides running through. tests/fixtures/tops-built-before.json holds what the code before
// them built (boards and Make, hashed). A later change that means to build these pieces otherwise records them again
// (UPDATE_GOLDEN=1) and says why in its commit.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { PLATFORM_STUDIO } from '../helpers/platform-catalog';
import { createDesignCommands } from '../../src/application/commands/design-commands.js';
import { createSceneCommands } from '../../src/application/commands/scene-commands';
import { createEditorMapper, startingScene } from '../../src/application/projects/editor-mapper';
import { createMethodChoices } from '../../src/application/commands/method-commands';
import { createProjectCodec } from '../../src/infrastructure/serialization/project-codec';
import { createProject } from '../../src/domain/project/project';
import { PIECE_PRESETS, presetChoice } from '../../src/domain/furniture/piece-presets';
import { cabinetBoards } from '../../src/domain/drawings/cabinet-boards';
import { makePiece } from '../../src/domain/make/make-parts';
import type { EditorScene, EditorState } from '../../src/application/projects/editor-scene';

const FILE = 'tests/fixtures/tops-built-before.json';
const recorded = (() => { try { return JSON.parse(readFileSync(FILE, 'utf8')) as Record<string, string>; } catch { return {}; } })();
const update = process.env.UPDATE_GOLDEN === '1', now: Record<string, string> = {};
const codec = createProjectCodec({ studioCtx: PLATFORM_STUDIO }), mapper = createEditorMapper({ studioCtx: PLATFORM_STUDIO });
/** The scene saved and opened again: what a saved design builds. */
const reopened = (scene: EditorScene): EditorScene =>
  mapper.projectToScene(codec.deserializeProject(codec.serializeProject(mapper.sceneToProject(createProject('t', 'T'), scene)))) as EditorScene;
function hashOf(scene: EditorScene): string {
  const opened = reopened(scene), piece = opened.wardrobes[0]!;
  const input = { studio: opened.studio, pieces: opened.wardrobes.map(p => ({ id: p.id, name: p.name, x: p.x, y: p.y || 0, z: p.z, angle: p.angle, design: p.state })) };
  const { piece: _piece, ...make } = makePiece(PLATFORM_STUDIO, input, piece.id)! as unknown as Record<string, unknown>;
  return createHash('sha256').update(JSON.stringify([cabinetBoards(PLATFORM_STUDIO, piece.state), make])).digest('hex');
}
type Case = { name: string; preset?: string; change?: (scene: EditorScene, commands: ReturnType<typeof createSceneCommands>) => void };
const design = (scene: EditorScene) => scene.wardrobes[0]!.state as EditorState;
const method = (family: string, key: string) => (scene: EditorScene) => {
  const done = createMethodChoices({ studioCtx: PLATFORM_STUDIO }).chooseMethod(design(scene) as never, family, key);
  assert.ok('design' in done, 'refusal' in done ? done.refusal : '');
  Object.assign(design(scene), done.design);
};
const CASES: readonly Case[] = [
  ...PIECE_PRESETS.map(p => ({ name: p.id, preset: p.id })),
  { name: 'wardrobe' },
  { name: 'wardrobe, hinged doors', change: scene => { design(scene).doors = 'hinged' as never; } },
  { name: 'wardrobe, sliding doors', change: scene => {
    assert.ok(createDesignCommands(PLATFORM_STUDIO, () => design(scene), { report: () => {} }, { fittings: undefined, items: PLATFORM_STUDIO, limits: PLATFORM_STUDIO.limits }).setSlidingDoors({}));
  } },
  { name: 'wardrobe, sloped', change: (_scene, commands) => { commands.applyShapeTemplate('sloped'); } },
  // Thick boards all round, and a thick shelf over an upright: joined with the screws they always were.
  { name: 'wardrobe, 30 mm boards', change: scene => { design(scene).construction = { joints: 'confirmat', back: 'nailed', panelThicknessMm: 30 } as never; } },
  { name: 'wardrobe, sloped, 30 mm boards', change: (scene, commands) => { commands.applyShapeTemplate('sloped'); design(scene).construction = { joints: 'confirmat', back: 'nailed', panelThicknessMm: 30 } as never; } },
  { name: 'wardrobe, an upright under a 36 mm shelf', change: scene => {
    Object.assign(design(scene), { w: 100, n: 1, secs: [[], [], [], [], [], []], dividers: [{ i: 0, orientation: 'horizontal', y: 80, x0: 0, x1: 96.4, thicknessMm: 36 }, { i: 0, orientation: 'vertical', x: 48, y0: 0, y1: 79.1 }] });
  } },
  { name: 'sideboard, sides through', preset: 'sideboard', change: method('carcass', 'sides-through') },
];
for (const one of CASES) test(`a piece that says nothing of its top is built as before · ${one.name}`, () => {
  const scene = startingScene() as EditorScene;
  const commands = createSceneCommands(() => scene, { studioCtx: PLATFORM_STUDIO, report: () => {} });
  commands.addCabinet(false, 'regular', undefined, one.preset ? presetChoice(PLATFORM_STUDIO, one.preset as never) : undefined);
  scene.wardrobes = scene.wardrobes.slice(-1); scene.activeWardrobe = scene.wardrobes[0]!.id;
  one.change?.(scene, commands);
  now[one.name] = hashOf(scene);
  if (!update) assert.equal(now[one.name], recorded[one.name]);
});
test.after(() => { if (update) writeFileSync(FILE, JSON.stringify(now, null, 1) + '\n'); });
