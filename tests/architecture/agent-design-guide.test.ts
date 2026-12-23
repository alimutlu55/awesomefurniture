import assert from 'node:assert/strict';
import test from 'node:test';
import { agentDesignGuide } from '../../src/assistants/app/agent-design-guide';
import { PRACTICE_RULES } from '../../src/checks/domain/practice/practice-rules';
import { FITTINGS } from '../../src/design/domain/wardrobe/fittings';
import { CASING_WIDTH } from '../../src/room/domain/opening-fit';
import { FIXTURES } from '../../src/design/domain/studio/fixtures/fixture-kinds';
import { FURNISHINGS } from '../../src/design/domain/studio/furnishings/furnishing-kinds';
import { KEPT_PURPOSES } from '../../src/design/domain/wardrobe/purposes';
import { studioSizes } from '../../src/assistants/app/agent-catalog-topics';
import { PLATFORM_STUDIO } from '../helpers/platform-catalog';
import { practiceAgent } from '../helpers/practice-designs';

/**
 * `guide {"topic": "design"}` is one way of working for anything built in, never a recipe for one kind of furniture (the
 * owner, 2026-12-22: "a framework to build things"). What is true of one kind alone is a fact with its reason.
 */
const text = (args: object) => practiceAgent().text('guide', args);
const sizes = studioSizes(PLATFORM_STUDIO);
const section = (guide: string, title: RegExp) => guide.split(/^## /m).find(part => title.test(part.split('\n')[0]!))!;

test('it is a way of working for any furniture: no part of it is about one kind, and it is short', async () => {
  const guide = await text({ topic: 'design' }), titles = [...guide.matchAll(/^#+ (.*)$/gm)].map(m => m[1]!);
  assert.ok(titles.length >= 7);
  for (const title of titles) assert.doesNotMatch(title, /kitchen|wardrobe|bedroom|shirt/i);
  // It lists every fitting there is: the waste bins and what they keep took it from under 9,500 letters to under 9,700.
  assert.ok(guide.length < 9700, `${guide.length} characters`);
});
test('it says why of every planning rule in the rule\'s own words, and what a cabinet can be filled for', async () => {
  const guide = await text({ topic: 'design' });
  for (const rule of PRACTICE_RULES) assert.ok(guide.includes(rule.why), rule.key);
  for (const purpose of KEPT_PURPOSES) assert.ok(guide.includes('`' + purpose + '`'), purpose);
});
test('what there is to build with is read from the registry: every fitting offered, with its heights, and none that is not', () => {
  const kinds = FITTINGS.map(f => f.key), blocks = section(agentDesignGuide({ units: [], fittings: kinds, sizes }), /floor up/);
  for (const f of FITTINGS.filter(f => f.nature !== 'space')) assert.ok(blocks.includes(`\`${f.key}\` ${f.min} to ${f.max}`), f.key);
  const few = agentDesignGuide({ units: [], fittings: ['drawer'], sizes });
  assert.ok(few.includes('`drawer` 15 to 30')); assert.ok(!few.includes('`long` 100'));
});
test('what stands in the room besides cabinets is named from its registries, and how a corner itself is used is said', async () => {
  const guide = await text({ topic: 'design' });
  for (const thing of [...FIXTURES, ...FURNISHINGS]) assert.ok(guide.includes(`\`${thing.key}\``), thing.key);
  assert.match(guide, /`fixtures`/); assert.match(guide, /`furnishings`/);
  assert.match(guide, /stands in the corner itself/);
  assert.match(guide, new RegExp(`stop ${CASING_WIDTH} cm short of a door or window`));
});
test('any furniture has a kind of cabinet to start from: tall, low or hung, or under a worktop, by the sizes each can be', async () => {
  const divide = section(await text({ topic: 'design' }), /Divide/);
  for (const said of [/`wardrobes`.*60 to 300 high, 20 to 600 wide, 15 to 90 deep/, /`storage`: from 43 high/, /"empty": true/, /`kitchen`.*worktop/]) assert.match(divide, said);
  // Another studio's own sizes, not the widest there are.
  const own = agentDesignGuide({ units: [], fittings: [], sizes: { tall: { w: [40, 300], h: [200, 260], d: [40, 65] }, low: 70 } });
  assert.match(own, /200 to 260 high, 40 to 300 wide, 40 to 65 deep/); assert.match(own, /`storage`: from 70 high/);
});
test('the first page sends whoever designs anything there', async () => {
  assert.match(await text({}), /guide \{"topic": "design"\}/);
  assert.doesNotMatch(await text({}), /A kitchen or a wardrobe: read/);
});
test('its one example shows how a design is written, not what to design: small, of several kinds, and it builds', async () => {
  const [example, ...more] = [...(await text({ topic: 'design' })).matchAll(/```json\n([\s\S]*?)\n```/g)].map(m => m[1]!), agent = practiceAgent();
  assert.equal(more.length, 0); assert.ok(example!.length < 1600, `${example!.length} letters`);
  const said = await agent.call('start_design', JSON.parse(example!));
  assert.equal(said.ok, true, JSON.stringify(said));
  // Only the wall it leaves free is said of it: it is the form of a design, not one.
  assert.deepEqual([...new Set((said.review?.found ?? []).map((f: { rule: string }) => f.rule))].filter(rule => rule !== 'free-wall'), [], JSON.stringify(said.review));
  assert.ok(new Set(said.pieces.map((p: { kind: string }) => p.kind.split(':')[0])).size >= 2);
  assert.equal((await agent.call('check', { design: said.design })).ready, true);
});
test('it says where a row ends at a corner as a sum, that a cabinet ends it and never a filler, and which wall is where', async () => {
  const guide = await text({ topic: 'design' });
  assert.match(guide, /350 - 58 - 5/); assert.match(guide, /350 - 35 - 5/);
  assert.match(guide, /never a (filler|`filler`)/);
  assert.match(guide, /wall 2 is on (the|its) right/i);
});
test('a studio without kitchen units gets the same way of working, its example without them', () => {
  const guide = agentDesignGuide({ units: [], fittings: ['drawer', 'short'], sizes });
  assert.doesNotMatch(guide, /"kitchen":/); assert.match(guide, /"wardrobes":/);
  assert.ok(guide.includes(PRACTICE_RULES[0]!.why));
});
