import assert from 'node:assert/strict';
import test from 'node:test';
import { agentDesignGuide } from '../../src/app/agent-design-guide';
import { PRACTICE_RULES } from '../../src/domain/practice/practice-rules';
import { KEPT_PURPOSES } from '../../src/domain/wardrobe/purposes';
import { practiceAgent } from '../helpers/practice-designs';

/** `guide {"topic": "design"}`: how a kitchen and a wardrobe wall are planned well, with a whole kitchen written in one call. */
const text = (args: object) => practiceAgent().text('guide', args);

test('the design topic says why of every planning rule, in the rule\'s own words, and what a cabinet can be filled for', async () => {
  const guide = await text({ topic: 'design' });
  for (const rule of PRACTICE_RULES) assert.ok(guide.includes(rule.why), rule.key);
  for (const purpose of KEPT_PURPOSES) assert.ok(guide.includes('`' + purpose + '`'), purpose);
  assert.ok(guide.length < 11000, `${guide.length} characters`);
});
test('the first page sends a designer there', async () => {
  assert.match(await text({}), /guide \{"topic": "design"\}/);
});
test('its example is a whole kitchen in one call that comes back with nothing to mend, every cabinet filled and no part overloaded', async () => {
  const example = /```json\n([\s\S]*?)\n```/.exec(await text({ topic: 'design' }))![1]!, agent = practiceAgent();
  const said = await agent.call('start_design', JSON.parse(example));
  assert.equal(said.ok, true, JSON.stringify(said));
  const seen = await agent.call('view_design', { design: said.design }), check = await agent.call('check', { design: said.design });
  assert.equal(seen.review, undefined, JSON.stringify(seen.review));
  assert.equal(seen.pieces.some((p: { warnings?: string[] }) => p.warnings), false);
  assert.deepEqual(seen.pieces.filter((p: { empty?: boolean }) => p.empty).length, 1, 'only the one under the sink');
  assert.equal(check.ready, true);
  assert.deepEqual(check.findings.filter((f: { title: string }) => /1\d\d% of its limit/.test(f.title)), []);
});
test('its wardrobe is one call too: wall to wall and to the ceiling, its doors in two rows, with room for all it is asked to hold', async () => {
  const example = [...(await text({ topic: 'design' })).matchAll(/```json\n([\s\S]*?)\n```/g)][1]![1]!, agent = practiceAgent(), asked = JSON.parse(example);
  const said = await agent.call('start_design', asked), [piece] = said.pieces, room = asked.spec.room, wanted = { long: 8, short: 30, folded: 30, shoes: 10, small: 10 };
  assert.equal(said.ok, true, JSON.stringify(said));
  assert.ok(piece.to - piece.from >= room.width - 1 && piece.top >= room.height - 6, `${piece.to - piece.from} by ${piece.top} in ${room.width} by ${room.height}`);
  for (const [key, n] of Object.entries<number>(wanted)) assert.ok(piece.roomFor[key] >= n, `${key}: ${piece.roomFor[key]} of ${n}`);
  assert.equal(piece.notCounted, undefined, JSON.stringify(piece.notCounted));
  const { short, long, folded, shoes } = piece.roomFor;
  assert.ok((await text({ topic: 'design' })).includes(`holds ${short} shirts, ${long} long pieces, ${folded} folded and ${shoes} pairs of shoes`), 'the guide says what it holds');
  assert.equal(said.review, undefined, JSON.stringify(said.review));
  const seen = await agent.call('view_design', { design: said.design, piece: 1 });
  assert.equal(seen.noDoor, undefined, JSON.stringify(seen.noDoor));
  assert.equal((await agent.call('check', { design: said.design })).ready, true);
});
test('it says where a row ends at a corner as a sum, that a cabinet ends it and never a filler, and which wall is where', async () => {
  const guide = await text({ topic: 'design' });
  assert.match(guide, /350 - 58 - 5/); assert.match(guide, /350 - 35 - 5/);
  assert.match(guide, /never a (filler|`filler`)/);
  assert.match(guide, /wall 2 is on (the|its) right/i);
});
test('a studio without those kitchen units gets the craft without the example', () => {
  const guide = agentDesignGuide({ units: ['base'] });
  assert.doesNotMatch(guide, /"kitchen":/);
  assert.ok(guide.includes(PRACTICE_RULES[0]!.why));
});
