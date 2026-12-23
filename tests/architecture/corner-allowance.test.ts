import { PLATFORM_STUDIO } from '../helpers/platform-catalog';
import test from 'node:test';
import assert from 'node:assert/strict';
import { createSceneCommands } from '../../src/layout/application/commands/scene-commands';
import type { EditorScene } from '../../src/editing/application/projects/editor-scene';
import { createEditorState } from '../../src/furniture/application/projects/editor-state';
import { studioContext } from '../../src/catalogue/domain/studio-context';
import { platformCatalog } from '../../src/setup/domain/platform-catalog';
import { createKitchenDesign } from '../../src/furniture/domain/kitchen/kitchen-design';

/** A kitchen corner's settings as a person changes them: how narrow it may be is said as that, and a corner saved before
 * its handles were allowed for can still be changed. */
const platform = studioContext(platformCatalog());
const state = (preset: string, change: object) => ({ ...createEditorState(platform), ...createKitchenDesign(PLATFORM_STUDIO, 'base', preset), ...change });
/** A blind corner and the cargo unit that returns from it, `gap` cm apart. */
const corner = (gap: number, saved?: number): EditorScene => ({ wardrobes: [
  { id: 1, name: 'Blind', x: 0, y: 0, z: 0, angle: 0, state: state('corner', { w: 102, ...saved ? { cornerStrip: saved } : {} }) },
  { id: 2, name: 'Return', x: 22, y: 0, z: 44 + gap, angle: 270, state: state('cargo', saved ? { cornerStrip: saved } : {}) }], activeWardrobe: 1, nextWardrobeId: 3 }) as EditorScene;
function set(scene: EditorScene, key: string, value: number) {
  const said: string[] = [];
  const kept = createSceneCommands(() => scene, { studioCtx: platform, report: (m: string) => { said.push(m); } }).setKitchenConstruction(key as never, value);
  return { kept, said };
}

test('a corner allowance too narrow for the handles is refused with the least it can be', () => {
  for (const asked of [3, 4, 4.5]) {
    const { kept, said } = set(corner(5), 'cornerStrip', asked);
    assert.equal(kept, false);
    assert.deepEqual(said, ['This corner needs at least 50 mm for its fronts and handles to pass each other.']);
  }
  for (const asked of [5, 6]) assert.deepEqual(set(corner(5), 'cornerStrip', asked), { kept: true, said: [] });
});

test('a kitchen saved with a 40 mm corner can have its plinth, its worktop and the corner itself changed', () => {
  for (const [key, value] of [['plinthHeight', 12], ['worktopThickness', 3], ['cornerStrip', 5]] as const) {
    const scene = corner(4, 4), { kept, said } = set(scene, key, value);
    assert.deepEqual([key, kept, said], [key, true, []]);
    assert.equal((scene.wardrobes[0]!.state as unknown as Record<string, number>)[key], value);
  }
});

test('a change that would stand in a piece it was clear of is still refused', () => {
  const scene = corner(5);
  scene.wardrobes.push({ id: 3, name: 'Hung', x: 0, y: scene.wardrobes[0]!.state.h + 4, z: 0, angle: 0, state: { ...createEditorState(platform), w: 40, h: 60, d: 30 } } as never);
  assert.equal(set(scene, 'plinthHeight', 18).kept, false);
});
