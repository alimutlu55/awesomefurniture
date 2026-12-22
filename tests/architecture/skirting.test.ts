// The room's skirting board (domain/studio/skirting.ts): its size, none, how it is saved, set by an agent and read back.
import { PLATFORM_STUDIO } from '../helpers/platform-catalog';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkSpecFor } from '../../src/app/agent-design';
import { createEditorMapper } from '../../src/application/projects/editor-mapper';
import type { EditorScene } from '../../src/application/projects/editor-scene';
import { createSceneCommands } from '../../src/application/commands/scene-commands';
import { DEFAULT_SKIRTING, setSkirting, skirtingOf } from '../../src/domain/studio/skirting';
import { createStudio } from '../../src/domain/studio/studio-templates';
import { createProject } from '../../src/domain/project/project';
import { createProjectCodec } from '../../src/infrastructure/serialization/project-codec';

const S = PLATFORM_STUDIO;
const codec = createProjectCodec({ studioCtx: S }), mapper = createEditorMapper({ studioCtx: S });
const sceneIn = (studio: EditorScene['studio']): EditorScene => ({ wardrobes: [], activeWardrobe: 1, nextWardrobeId: 1, studio } as unknown as EditorScene);
const saved = (scene: EditorScene) => JSON.parse(JSON.stringify(mapper.sceneToProject(createProject('p1', 'A room'), scene))) as { studio: Record<string, unknown> };
type Result = ReturnType<typeof checkSpecFor>;
const check = (spec: Record<string, unknown>, onto?: EditorScene) => checkSpecFor(S, { specVersion: 1, ...spec }, onto ? { onto } : {});
const roomRead = ({ result }: Result) => { assert.ok(result.ok, JSON.stringify(result)); return (result as unknown as { report: { room: { skirting: unknown } } }).report.room.skirting; };
const refused = ({ result }: Result) => { assert.equal(result.ok, false); return (result as unknown as { problems: { path: string; message: string }[] }).problems[0]!; };
const sceneOf = ({ project }: Result) => mapper.projectToScene(project!)! as EditorScene;
const alcove = { width: 220, depth: 300 };

test('a room that says nothing has the usual skirting, and is saved as it always was', () => {
  const room = createStudio('bedroom');
  assert.deepEqual(skirtingOf(room), DEFAULT_SKIRTING);
  assert.equal(skirtingOf(undefined), undefined, 'no room, no skirting');
  assert.ok(!('skirting' in saved(sceneIn(room)).studio));
});

test('a room\'s own size, or none, is saved and opened as it was set', () => {
  const room = createStudio('bedroom');
  for (const to of ['none', { height: 18, thickness: 2.2 }] as const) {
    const project = codec.parseProject(saved(sceneIn(setSkirting(room, to))));
    assert.deepEqual(project.studio!.skirting, to);
    assert.deepEqual(skirtingOf(project.studio), to === 'none' ? undefined : to);
  }
  assert.deepEqual(skirtingOf(setSkirting(setSkirting(room, { thickness: 2 }), { height: 12 })), { height: 12, thickness: 2 }, 'a size left out stays');
  assert.deepEqual(skirtingOf(setSkirting(setSkirting(room, 'none'), { height: 12 })), { height: 12, thickness: DEFAULT_SKIRTING.thickness });
});

test('a size no skirting has is refused in the editor, with the reason', () => {
  const scene = sceneIn(createStudio('bedroom')), said: string[] = [];
  let steps = 0;
  const commands = createSceneCommands(() => scene, { studioCtx: S, checkpoint: () => { steps++; }, report: m => said.push(m) });
  assert.ok(commands.editStudio(room => setSkirting(room, { height: 30, thickness: 4 })), said.join());
  assert.equal(steps, 1, 'one undo step');
  assert.equal(commands.editStudio(room => setSkirting(room, { height: 31 })), false);
  assert.match(said.at(-1)!, /30 cm high/);
  assert.equal(commands.editStudio(room => setSkirting(room, { thickness: 4.5 })), false);
  assert.match(said.at(-1)!, /4 cm thick/);
});

test('an agent sets it with the room or by a step, and reads it back', () => {
  assert.deepEqual(roomRead(check({ room: alcove })), DEFAULT_SKIRTING);
  assert.equal(roomRead(check({ room: { ...alcove, skirting: 'none' } })), null);
  const tall = check({ room: { ...alcove, skirting: { height: 18 } } });
  assert.deepEqual(roomRead(tall), { height: 18, thickness: DEFAULT_SKIRTING.thickness });
  const step = (...steps: unknown[]) => check({ room: { steps } }, sceneOf(tall));
  assert.deepEqual(roomRead(step({ do: 'skirting', thickness: 2 })), { height: 18, thickness: 2 });
  assert.equal(roomRead(step({ do: 'skirting', board: 'none' })), null);
  assert.deepEqual(roomRead(step({ do: 'skirting', board: 'none' }, { do: 'skirting', board: 'on' })), DEFAULT_SKIRTING);
  assert.deepEqual(roomRead(check({ room: { skirting: { height: 18 } } }, sceneOf(tall))), { height: 18, thickness: DEFAULT_SKIRTING.thickness }, 'asked for what it is, it is done');
  assert.match(refused(check({ room: { ...alcove, skirting: { height: 40 } } })).path, /room.skirting/);
  assert.equal(refused(step({ do: 'skirting', height: 40 })).path, 'room.steps[0].height');
});
