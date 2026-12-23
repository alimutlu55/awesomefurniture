// The ids in a design come from whoever saved it, and a shared design is opened by others: an id is only ever a name.
import test from 'node:test';
import assert from 'node:assert/strict';
import { PLATFORM_STUDIO } from '../helpers/platform-catalog';
import { createEditorMapper } from '../../src/saving/application/editor-mapper';
import { createEditorModel } from '../../src/editing/application/projects/editor-model';
import { addFixture } from '../../src/layout/domain/studio/fixtures/fixture-edit';
import { FIXTURES } from '../../src/design/domain/studio/fixtures/fixture-kinds';
import { createProject } from '../../src/design/domain/project/project';
import type { Studio } from '../../src/design/domain/studio/studio';
import { addOpening } from '../../src/room/domain/studio-edit';
import { rectangleStudio } from '../../src/design/domain/studio/studio-templates';
import { WALL_UTILITIES } from '../../src/design/domain/studio/wall-utilities';
import { createProjectCodec } from '../../src/saving/infrastructure/serialization/project-codec';
import { renderHandles, renderOpenings, renderWalls } from '../../src/room/presentation/studio-2d-canvas';
import { renderFixtures } from '../../src/layout/presentation/studio-2d-fixtures';
import { renderFurnishings } from '../../src/layout/presentation/studio-2d-furnishings';
import { rotationHandle } from '../../src/layout/presentation/studio-2d-rotate';
import { renderUtilities } from '../../src/room/presentation/studio-2d-utilities';

const MARKUP = '"><i>';

/** A room with one of each part the plan draws. One wall is taken out, so that its open ends can be extended. */
function furnishedRoom(): Studio {
  let room = rectangleStudio(600, 400);
  for (const kind of ['door', 'window', WALL_UTILITIES[0]!.kind] as const) room = addOpening(PLATFORM_STUDIO, room, kind === 'window' ? 'w2' : 'w1', kind)!;
  room = addFixture(room, 'w3', FIXTURES[0]!.key, 200)!;
  assert.equal(room.openings.length, 3);
  assert.equal(room.fixtures!.length, 1);
  return { ...room, walls: room.walls.slice(0, 3), furnishings: [{ id: 'f1', kind: 'bed', type: 'double', x: 0, z: 0, angle: 0, width: 160, depth: 200, height: 50 }] } as Studio;
}

/** The same room with `more` put behind every id, wherever it is named. */
const withIds = (room: Studio, more: string): Studio => JSON.parse(JSON.stringify(room), (key, value: unknown) =>
  ['id', 'wall', 'a', 'b'].includes(key) && typeof value === 'string' ? value + more : value) as Studio;

const plan = (room: Studio) => ({
  walls: renderWalls(room, null), openings: renderOpenings(room, null), corners: renderHandles(room, null),
  fixtures: renderFixtures(room, null), furnishings: renderFurnishings(room, null), utilities: renderUtilities(room, null, 1),
  turning: rotationHandle({ ...room.furnishings![0]!, state: { d: 200 } } as never, { width: 800, height: 600, panX: 0, panZ: 0, zoom: 1 }),
});

test('the plan writes every id as text, never as markup', () => {
  const room = furnishedRoom();
  for (const [part, markup] of Object.entries(plan(withIds(room, MARKUP)))) {
    assert.ok(markup.includes('&quot;&gt;&lt;i&gt;'), `${part}: its id is in the plan`);
    assert.ok(!markup.includes(MARKUP), `${part}: its id is not markup`);
  }
});

const codec = createProjectCodec({ studioCtx: PLATFORM_STUDIO });
/** A saved design with a piece, its fittings and a room, as plain data. */
function savedDesign(): string {
  const { sceneToProject } = createEditorMapper({ studioCtx: PLATFORM_STUDIO }), model = createEditorModel(PLATFORM_STUDIO);
  const room = addFixture(rectangleStudio(600, 400), 'w3', FIXTURES[0]!.key, 200)!;
  return codec.serializeProject(sceneToProject(createProject('p', 'P'), { ...model.scene, studio: room }));
}

test('a design with markup in an id is refused, whichever part has it', () => {
  const saved = savedDesign(), places: string[] = [];
  codec.deserializeProject(saved);
  const visit = (value: unknown, path: (string | number)[]) => {
    if (!value || typeof value !== 'object') return;
    for (const [key, inner] of Object.entries(value)) {
      if (key === 'id' && typeof inner === 'string') places.push(JSON.stringify([...path, key]));
      visit(inner, [...path, Array.isArray(value) ? Number(key) : key]);
    }
  };
  visit(JSON.parse(saved), []);
  assert.ok(places.length > 10, `${places.length} ids`);
  for (const place of places) {
    const design = JSON.parse(saved) as Record<string, unknown>, path = JSON.parse(place) as string[], last = path.pop()!;
    const holder = path.reduce<Record<string, unknown>>((at, key) => at[key] as Record<string, unknown>, design);
    holder[last] = String(holder[last]) + MARKUP;
    assert.throws(() => codec.deserializeProject(JSON.stringify(design)), /An id has only letters, digits/, place);
  }
});
