import assert from 'node:assert/strict';
import test from 'node:test';
import { agentGuide, checkSpecFor } from '../../src/assistants/app/agent-design';
import { checkSpec } from '../../src/assistants/app/agent-api';
import { everyAction } from '../../src/assistants/app/agent-actions';
import { createDesignSpecJsonSchema } from '../../src/spec/infrastructure/serialization/design-spec-codec';
import { PLATFORM_STUDIO as studioCtx } from '../helpers/platform-catalog';
import { practiceAgent } from '../helpers/practice-designs';

/**
 * Auto design is a person's tool, not an assistant's (the owner, 2026-12-22): an assistant sets a wardrobe out itself, and
 * is told how much it has room for. What a person already has still opens: a link that plans its wardrobe, a ready-made room.
 */
const room = { width: 300, depth: 360, height: 260 }, planned = { against: 1, width: 200, height: 230, for: { short: 20, folded: 20 } };
const spec = { specVersion: 1, room, wardrobes: [planned] };

test('a wardrobe an assistant asks to have planned is refused, and told how to set it out', async () => {
  const agent = practiceAgent(), said = await agent.call('start_design', { spec });
  assert.equal(said.ok, false);
  assert.equal(said.problems[0].path, 'wardrobes[0].for'); assert.match(said.problems[0].message, /place-fitting.*roomFor/s);
  const auto = await agent.call('start_design', { spec: { specVersion: 1, room, wardrobes: [{ against: 1, width: 200, autoDesign: true }] } });
  assert.deepEqual([auto.ok, auto.problems[0].path], [false, 'wardrobes[0].autoDesign']);
  // On the page too: check, build and change read a spec through the same check.
  assert.equal(checkSpec(studioCtx, spec).result.ok, false);
});

test('a design is not changed by Auto design either: not a wardrobe added, not a bay', async () => {
  const agent = practiceAgent(), made = await agent.call('start_design', { spec: { specVersion: 1, room, wardrobes: [{ against: 1, width: 200 }] } });
  const change = (action: object) => agent.call('apply', { design: made.design, revision: made.revision, actions: [action] });
  const bay = await change({ do: 'fill-bay', piece: 1, bay: 1 });
  assert.equal(bay.ok, false); assert.match(bay.problems[0].path, /^actions\[0\]/); assert.match(bay.problems[0].message, /place-fitting/);
  const added = await change({ do: 'add', wardrobe: { against: 3, width: 120, for: { shoes: 8 } } });
  assert.equal(added.ok, false); assert.match(added.problems[0].path, /^actions\[0\]\.wardrobe\.for$/);
});

test('nothing an assistant reads offers it', async () => {
  const schema = createDesignSpecJsonSchema(studioCtx) as any, wardrobe = schema.properties.wardrobes.items.properties;
  assert.deepEqual([wardrobe.for, wardrobe.autoDesign], [undefined, undefined]);
  assert.doesNotMatch(JSON.stringify(schema), /fill-bay/);
  assert.equal(everyAction().some(action => action.do === 'fill-bay'), false);
  const agent = practiceAgent(), made = await agent.call('start_design', { spec: { specVersion: 1, room, wardrobes: [{ against: 1, width: 200 }] } });
  const read = [agentGuide({ priceEstimates: true, readySets: true, readyRooms: true, studioCtx }), ...await Promise.all([{}, { topic: 'design' }, { topic: 'actions' }, { topic: 'spec' }].map(topic => agent.text('guide', topic))),
    await agent.text('actions', { design: made.design }), await agent.text('actions', { design: made.design, add: 'wardrobe' }), await agent.text('actions', { design: made.design, piece: 1, bay: 1 }), await agent.text('catalog', { topic: 'stored-items' })];
  for (const text of read) assert.doesNotMatch(text, /fill-bay|autoDesign|`for`|"for"|\.for`/);
});

test('what a person has already still opens: a link that plans its wardrobe, and a ready-made room', async () => {
  assert.equal(checkSpecFor(studioCtx, spec, { planned: true }).result.ok, true);
  const agent = practiceAgent(), link = 'https://example.test/editor#spec=' + encodeURIComponent(JSON.stringify(spec));
  const opened = await agent.call('start_design', { from: link });
  assert.equal(opened.ok, true, JSON.stringify(opened.problems)); assert.ok(opened.pieces[0].roomFor.short >= 20);
  assert.equal((await agent.call('start_design', { template: 'bedroom-wardrobes' })).ok, true);
});

test('a wardrobe that has as many bays as asked for already is set out all the same', async () => {
  const agent = practiceAgent(), at = { against: 1, width: 240 }, bare = await agent.call('start_design', { spec: { specVersion: 1, room, wardrobes: [at] } });
  const count = (await agent.call('view_design', { design: bare.design, piece: 1 })).bays.length;
  const said = await agent.call('start_design', { spec: { specVersion: 1, room, wardrobes: [{ ...at, steps: [{ do: 'bays', count }, { do: 'place-fitting', bay: 1, kind: 'short', from: 0, height: 90 }] }] } });
  assert.equal(said.ok, true, JSON.stringify(said.problems)); assert.ok(said.pieces[0].roomFor.short > 10);
});
