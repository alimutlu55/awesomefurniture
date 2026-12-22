// An agent and the quality levels: it is told what each level makes of a piece and what it costs before it chooses, sets
// it with one step on one piece or on all of them, reads back what the piece is at, and the design is saved and reopened so.
import { PLATFORM_CATALOG, PLATFORM_STUDIO } from '../helpers/platform-catalog';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createSceneCommands } from '../../src/application/commands/scene-commands';
import { createEditorMapper, startingScene } from '../../src/application/projects/editor-mapper';
import { buildFromSpec, createSpecOffer } from '../../src/application/spec/build-from-spec';
import { createSceneDescriber } from '../../src/application/spec/describe-scene';
import { partActions } from '../../src/app/agent-actions';
import { agentCatalog } from '../../src/app/agent-catalog';
import { catalogFromSource } from '../../src/domain/catalog/catalog-source';
import { studioContext, type StudioContext } from '../../src/domain/catalog/studio-context';
import { presetChoice } from '../../src/domain/furniture/piece-presets';
import { deserializeBusinessProfile } from '../../src/infrastructure/serialization/business-profile-codec';
import { createDesignSpecCodec } from '../../src/infrastructure/serialization/design-spec-codec';
import { createProjectCodec } from '../../src/infrastructure/serialization/project-codec';

const ctx = PLATFORM_STUDIO, LEVELS = ['basic', 'good', 'best'];
type Field = Readonly<Record<string, unknown>>;
function room(on: StudioContext, ...presets: string[]) {
  const scene = startingScene(), commands = createSceneCommands(() => scene, { studioCtx: on, report: () => {}, checkpoint: () => {} });
  for (const id of presets) commands.addCabinet(false, 'regular', undefined, presetChoice(on, id));
  return scene;
}
const asked = (on: StudioContext, preset: string, prices?: 'eur') => partActions(room(on, preset), { piece: 1 }, { ...createSpecOffer(on), prices });
const built = (spec: object) => {
  const made = buildFromSpec(createDesignSpecCodec({ studioCtx: ctx }).parseDesignSpec({ specVersion: 1, ...spec }), 'p', { offer: createSpecOffer(ctx) });
  assert.ok(made.ok, JSON.stringify(!made.ok && made.problems));
  return made;
};

test('before it chooses, an agent is told what each level makes of this piece, what the piece cannot take, and what it costs where prices are shown', () => {
  const level = (prices?: 'eur') => (asked(ctx, 'chest', prices).actions.find(a => a.do === 'quality')!.fields as Readonly<Record<string, Field>>)['level']!;
  const notes = level('eur')['notes'] as Readonly<Record<string, string>>;
  assert.deepEqual([level()['values'], Object.keys(notes)], [LEVELS, LEVELS]);
  assert.match(notes['good']!, /softly/);
  assert.match(notes['good']!, /\d+ EUR more/);
  assert.match(notes['best']!, /60 kg/, 'the runner a shallow chest does not take');
  assert.doesNotMatch(Object.values(level()['notes'] as object).join(), /EUR/);
});

test('one step sets a piece, or every piece there is, and each reads back its level and what it could not take', () => {
  const one = built({ storage: [{ piece: 'chest', steps: [{ do: 'quality', level: 'best' }] }, { piece: 'bookcase' }] }).report.wardrobes;
  assert.equal(one[0]!.quality!.level, 'best');
  assert.equal(one[0]!.quality!.notTaken!.length, 1);
  assert.deepEqual(one[1]!.quality, { level: 'basic' });
  // The last piece's step finds them all there; asked again for what they are, it is done.
  const all = built({ storage: [{ piece: 'chest' }, { piece: 'bookcase', steps: [{ do: 'quality', level: 'good', on: 'room' }, { do: 'quality', level: 'good' }] }] });
  assert.deepEqual(all.report.wardrobes.map(w => w.quality!.level), ['good', 'good']);

  const { serializeProject, deserializeProject } = createProjectCodec({ studioCtx: ctx }), mapper = createEditorMapper({ studioCtx: ctx });
  const reopened = mapper.projectToScene(deserializeProject(serializeProject(all.project)))!;
  assert.deepEqual(createSceneDescriber({ studioCtx: ctx }).describeScene(reopened).wardrobes.map(w => w.quality!.level), ['good', 'good']);
});

test('a piece changed after is a mix, and the nearest level is named', () => {
  const { quality } = built({ storage: [{ piece: 'chest', steps: [{ do: 'quality', level: 'good' }, { do: 'build-method', family: 'back', method: 'nailed' }] }] }).report.wardrobes[0]!;
  assert.deepEqual(quality, { level: null, nearest: 'good' });
});

test('the catalog says what each level is made of; a studio with one way of making has no step to take and nothing to read', async () => {
  const listed = await agentCatalog(PLATFORM_CATALOG, { topic: 'quality' });
  assert.deepEqual('items' in listed && listed.items.map(item => item.id), LEVELS);
  const file = readFileSync(new URL('../fixtures/businesses/joinery.json', import.meta.url), 'utf8');
  const source = { business: 'joinery', profile: deserializeBusinessProfile(file), assets: '/businesses/joinery/' }, joinery = studioContext(catalogFromSource(source), source);
  const offered = asked(joinery, 'chest');
  assert.ok(!offered.actions.some(a => a.do === 'quality') && offered.notNow.some(a => a.do === 'quality'));
  assert.equal(createSceneDescriber({ studioCtx: joinery }).describeScene(room(joinery, 'chest')).wardrobes[0]!.quality, null);
});
