import { PLATFORM_STUDIO } from '../helpers/platform-catalog';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PLATFORM_OFFER } from './platform-offer';
import { buildFromSpec } from '../../src/application/spec/build-from-spec';
import { createDesignSpecCodec } from '../../src/infrastructure/serialization/design-spec-codec';
import { platformStudio } from '../../src/domain/catalog/studio-context';
import { createEditorMapper } from '../../src/application/projects/editor-mapper';
import { buildModel } from '../../src/domain/engine/build-model';
import { clearanceFindings } from '../../src/domain/engine/rules/clearance-pack';
import type { EditorScene } from '../../src/application/projects/editor-scene';
import type { StudioFurnishing } from '../../src/domain/studio/studio';
const { projectToScene } = createEditorMapper({ studioCtx: PLATFORM_STUDIO });

/** Room clearances: a front that opens, or shelves that are reached, need the floor in front of them kept clear. */

const scene = (spec: object): EditorScene => {
  const r = buildFromSpec(createDesignSpecCodec({ studioCtx: platformStudio() }).parseDesignSpec({ specVersion: 1, ...spec }), 'p', { offer: PLATFORM_OFFER });
  assert.ok(r.ok, JSON.stringify(!r.ok && r.problems));
  return projectToScene(r.project)!;
};
const titles = (s: EditorScene) => clearanceFindings(buildModel(PLATFORM_STUDIO, { studio: s.studio,
  pieces: s.wardrobes.map(w => ({ id: w.id, name: w.name, x: w.x, y: w.y, z: w.z, angle: w.angle, design: w.state })) } as never)).map(f => f.title);
const moved = (s: EditorScene, kind: string, at: Partial<StudioFurnishing>): EditorScene =>
  ({ ...s, studio: { ...s.studio!, furnishings: (s.studio!.furnishings ?? []).map(f => f.kind === kind ? { ...f, ...at } : f) } }) as EditorScene;

const KITCHEN = { room: { width: 420, depth: 420, furnishings: [{ kind: 'bed', type: 'single', wall: 3, at: 130 }] },
  kitchen: [{ unit: 'drawers', against: 3, from: 100 }, { unit: 'dishwasher' }, { unit: 'base', steps: [{ do: 'doors', layout: 'bay' }] }] };

test('room clearances: a bed across the front of kitchen units is flagged for its drawers and doors', () => {
  const open = scene(KITCHEN);
  assert.deepEqual(titles(open), [], 'the bed against the far wall leaves the fronts clear');
  const [drawers, , cupboard] = open.wardrobes;
  for (const [piece, what] of [[drawers!, 'drawer'], [cupboard!, 'door']] as const) {
    const found = titles(moved(open, 'bed', { x: piece.x, z: piece.z - 160, angle: 0 }));
    assert.ok(found.some(t => new RegExp(`${what} can't open: the .*bed`, 'i').test(t)), found.join('\n'));
  }
});

test('room clearances: an armchair in front of open shelves keeps them out of reach', () => {
  const s = scene({ room: { width: 420, depth: 420, furnishings: [{ kind: 'armchair', wall: 2, at: 200 }] }, storage: [{ piece: 'bookcase', against: 1, from: 20 }] });
  assert.deepEqual(titles(s), []);
  const shelf = s.wardrobes[0]!;
  const found = titles(moved(s, 'armchair', { x: shelf.x, z: shelf.z + 80 }));
  assert.ok(found.some(t => /Shelves can't be reached: the .*armchair/i.test(t)), found.join('\n'));
});
