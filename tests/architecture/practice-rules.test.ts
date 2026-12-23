import assert from 'node:assert/strict';
import test from 'node:test';
import { outlineRoom } from '../../src/checks/domain/practice/read-room';
import { PRACTICE_RULES, practiceFindings } from '../../src/checks/domain/practice/practice-rules';
import { buildModel } from '../../src/checks/domain/build-model';
import { evaluate } from '../../src/checks/domain/rules/rule-packs';
import { PLATFORM_STUDIO as S } from '../helpers/platform-catalog';
import { practiceAgent, type PracticeDesign, practiceDesign, practiceDocument } from '../helpers/practice-designs';

/** What a kitchen or a wardrobe wall that can be built is badly planned in. The faults of the three saved designs were found by eye. */
const found = async (name: PracticeDesign) => practiceFindings(outlineRoom(S, (await practiceDesign(name)).input));
const of = (list: Awaited<ReturnType<typeof found>>, rule: string) => list.filter(f => f.rule === rule);
const pieces = (list: ReturnType<typeof of>) => list.flatMap(f => f.pieces).sort((a, b) => a - b);

test('the kitchen designed well has nothing said against it', async () => assert.deepEqual(await found('good-u-kitchen'), []));

test('a corner cabinet of two bays is reached through the bay in the corner: a door 15 cm wide there is said, and no wall is called free that would make one', async () => {
  const agent = practiceAgent(), good = await agent.open(await practiceDocument('good-u-kitchen'));
  const beside = (from: number) => ({ do: 'add', kitchen: { unit: 'upper', against: 1, from, width: 55, height: 104, steps: [{ do: 'fill', bay: 1, purpose: 'dishes' }, { do: 'doors', layout: 'bay' }] } });
  const made = await agent.call('apply', { design: good.id, revision: good.revision, actions: [beside(40), beside(195)] });
  assert.equal(made.ok, true, JSON.stringify(made.problems));
  const said = (made.review?.found ?? []).filter((f: any) => f.rule === 'corner');
  assert.deepEqual(said.map((f: any) => [f.pieces, f.measured]).sort(), [[[18], 14.1], [[24], 14.1]], JSON.stringify(made.review));
  assert.match(said[0].says, /bay \d/); assert.match(said[0].fix, /bay-width/);
});

test('the bad U kitchen: every empty cabinet, the wall cabinet across the window, the drawers and the pull-out in dead corners', async () => {
  const list = await found('u-kitchen');
  assert.deepEqual(pieces(of(list, 'empty')), [13, 15, 16, 17, 19, 20, 21, 22], 'all seven wall cabinets and a base cabinet; not the one under the sink');
  assert.deepEqual(of(list, 'window').map(f => [f.pieces, f.measured]), [[[16], 20]]);
  assert.deepEqual(of(list, 'corner').map(f => [f.pieces, f.measured]), [[[15], 7.5], [[1], 32], [[5], 58]], 'the wall row that ends 7.5 cm before a corner cabinet jams its door');
  assert.match(of(list, 'corner')[1]!.fix, /98 cm/, 'the width at which its pull-out can be reached');
  assert.ok(of(list, 'free-wall').some(f => f.wall === 2 && /from 0 to 45/.test(f.says)), 'a wall cabinet fits at the left end of wall 2');
  assert.deepEqual(of(list, 'left-over').map(f => [f.wall, f.measured]), [[1, 20], [4, 2.5]]);
});
test('the L kitchen: a pull-out nobody reaches, a wall cabinet facing another across the corner, a broken line of tops', async () => {
  const list = await found('l-kitchen');
  assert.deepEqual(of(list, 'corner').map(f => [f.pieces, f.measured]), [[[1], 27]]);
  assert.deepEqual(of(list, 'access').map(f => [f.pieces, f.measured]), [[[7], 28]]);
  assert.deepEqual(pieces(of(list, 'empty')), [8, 9, 15, 17]);
  assert.equal(of(list, 'level').length, 1);
});
test('the bedroom: the wardrobe the shoe cupboard stands in front of', async () => {
  assert.deepEqual(of(await found('bedroom-wall'), 'access').map(f => [f.pieces, f.measured]), [[[1], 5]]);
});

/** What is meant so in our own ready-made furniture is no fault: a desk's place for knees, a laundry without a hob, the nook beside a tall cabinet. */
test('a desk, a laundry and the nook at a tall cabinet\'s side are not faults', async () => {
  const said = async (set: string) => { const made = await practiceAgent().call('start_design', { spec: { specVersion: 1, room: { width: 620, depth: 520, height: 270 }, sets: [{ set, against: 1 }] } });
    assert.equal(made.ok, true, JSON.stringify(made)); return ((made.review?.found ?? []) as { rule: string }[]).map(f => f.rule); };
  assert.deepEqual(await said('office-window-desk'), []);
  const laundry = await said('laundry-l');
  assert.ok(!laundry.includes('passage') && !laundry.includes('complete'), laundry.join());
});

/** A small kitchen on one wall, changed one thing at a time. */
async function kitchen(units: readonly object[], room: object = { width: 420, depth: 380, height: 260 }) {
  const agent = practiceAgent(), made = await agent.call('start_design', { spec: { specVersion: 1, room, kitchen: units } });
  assert.equal(made.ok, true, JSON.stringify(made));
  return { agent, made };
}
test('over a hob: a cupboard hung low is said, a hood is not', async () => {
  const row = [{ unit: 'base', against: 1, from: 100, width: 80 }, { unit: 'hob-top' }];
  const low = (await kitchen([...row, { unit: 'upper', against: 1, from: 100 }])).made.review.found.filter((f: any) => f.rule === 'over-hob');
  assert.deepEqual(low.map((f: any) => [f.pieces, f.measured, f.limit]), [[[3], 50, 76]]);
  assert.deepEqual((await kitchen([...row, { unit: 'hood', against: 1, from: 100 }])).made.review?.found.filter((f: any) => f.rule === 'over-hob') ?? [], []);
});

test('drawers and a drop-down door with a cabinet in their way are said, by how far they come out', async () => {
  const facing = async (unit: string, depth: number) => {
    const { made } = await kitchen([{ unit, against: 1, from: 100 }, { unit: 'base', against: 3, from: 260 }], { width: 420, depth, height: 260 });
    return made.review.found.filter((f: any) => f.rule === 'access' && f.pieces[0] === 1).map((f: any) => [f.pieces, f.measured, f.limit, f.says]);
  };
  const drawers = await facing('drawers', 58 * 2 + 40), washer = await facing('dishwasher', 58 * 2 + 60);
  assert.equal(drawers.length, 1); assert.deepEqual(drawers[0].slice(0, 2), [[1], 40]); assert.match(drawers[0][3], /drawers come out \d+ cm and have 40/);
  assert.equal(washer.length, 1); assert.match(washer[0][3], /door falls open \d+ cm and has 60/);
});

test('open wardrobes that turn a corner: the end behind the next one is no fault, unless something there pulls out', async () => {
  const walkIn = async (kind: string) => {
    const said = await practiceAgent().call('start_design', { spec: { specVersion: 1, room: { width: 320, depth: 300, height: 260 }, wardrobes: [
      { against: 1, from: 58, width: 200, depth: 58 }, { against: 4, from: 70, width: 230, depth: 58, steps: [{ do: 'bays', count: 3 }, { do: 'add-fitting', bay: 3, kind }] }] } });
    assert.equal(said.ok, true, JSON.stringify(said));
    return (said.review?.found ?? []).filter((f: any) => f.rule === 'access').map((f: any) => [f.pieces, f.says]);
  };
  assert.deepEqual(await walkIn('short'), []);
  const drawers = await walkIn('drawer');
  assert.deepEqual(drawers.map((f: any) => f[0]), [[2]]);
  assert.match(drawers[0][1], /what comes out of bay 3 meets/);
});

test('a change is answered with what is newly wrong, the worst first, at most five and how many more; nothing when nothing is', async () => {
  const agent = practiceAgent(), good = await agent.open(await practiceDocument('good-u-kitchen'));
  const quiet = await agent.call('apply', { design: good.id, revision: good.revision, actions: [{ do: 'finish', piece: 10, part: 'fronts', decor: 'egger-u963-st9' }] });
  assert.equal(quiet.review, undefined);
  const hung = await agent.call('apply', { design: good.id, revision: quiet.revision, actions: [{ do: 'remove', piece: 21 }] });
  assert.deepEqual(hung.review.found.map((f: any) => [f.rule, f.wall]), [['free-wall', 2]]);
  const again = await agent.call('apply', { design: good.id, revision: hung.revision, actions: [{ do: 'finish', piece: 10, part: 'fronts', decor: 'egger-u560-st9' }] });
  assert.equal(again.review, undefined, 'told once, when it came');
  assert.deepEqual((await agent.call('view_design', { design: good.id })).review.found.map((f: any) => f.rule), ['free-wall'], 'and there to read in the design');
  const bad = await agent.open(await practiceDocument('u-kitchen')), all = (await agent.call('view_design', { design: bad.id })).review;
  assert.ok(all.found.length <= 5 && all.more > 0);
  assert.deepEqual(all.found.map((f: any) => f.severity), [...all.found.map((f: any) => f.severity)].sort().reverse(), 'warnings before advice');
  assert.ok(all.found.some((f: any) => f.rule === 'empty' && f.pieces.length === 8), 'one fault of many pieces is told once');
});

test('check and the Design check panel say the same, by the piece\'s mark, and none of it stops a design being built', async () => {
  const { input } = await practiceDesign('u-kitchen'), result = evaluate(S, buildModel(S, input)), said = result.findings.filter(f => f.pack === 'practice');
  const empty = said.filter(f => f.id.startsWith('practice:empty:'));
  assert.deepEqual(empty.map(f => f.pieces?.length), [8], 'one line for the eight of them');
  // The sink and the hob go on once the cabinets stand, so the cabinets after them are marked before them.
  assert.match(empty[0]!.title, /^K11, K15, .+: nothing inside$/);
  assert.ok(said.every(f => f.severity !== 'blocking' && f.why.length > 20));
  assert.equal(new Set(said.map(f => f.id)).size, said.length);
});
test('every rule says why, and where its number is from', () => {
  for (const rule of PRACTICE_RULES) {
    assert.match(rule.why, /^[A-Z].+\.$/, rule.key);
    assert.equal(rule.limit === undefined, rule.source === undefined, `${rule.key}: a number has a source`);
  }
});

test('a row that stops short of the corner cabinet: how far it runs on is said, below and above, a filler strip at its end or not', async () => {
  const fill = (purpose: string) => [{ do: 'fill', bay: 1, purpose }];
  const until = async (last: readonly object[]) => (await kitchen([{ unit: 'corner', against: 2, from: 0, width: 110 }, { unit: 'base', against: 1, from: 160, width: 60, steps: fill('food') }, ...last,
    { unit: 'upper', against: 2, from: 0, width: 100, height: 104, steps: fill('food') }, { unit: 'upper', against: 1, from: 230, width: 60, height: 104, steps: fill('dishes') }], { width: 380, depth: 320, height: 260 })).made.review?.found ?? [];
  for (const last of [[{ unit: 'base', against: 1, from: 220, width: 60, steps: fill('food') }, { unit: 'filler', against: 1, from: 280, width: 7 }], [{ unit: 'base', against: 1, from: 220, width: 67, steps: fill('food') }]]) {
    const found = await until(last), corner = found.filter((f: any) => f.rule === 'corner');
    assert.deepEqual(corner.map((f: any) => [f.pieces, f.measured]), [[[1], 35]], JSON.stringify(found));
    assert.match(corner[0].fix, /317/, 'where the row on wall 1 ends when it turns there');
    const over = found.filter((f: any) => f.rule === 'free-wall' && f.wall === 1 && /over/.test(f.says));
    assert.match(over[0]?.says ?? '', /290 to 340/, JSON.stringify(found));
  }
  const whole = await until([{ unit: 'base', against: 1, from: 220, width: 97, steps: fill('food') }]);
  assert.deepEqual(whole.filter((f: any) => f.rule === 'corner'), []);
});
test('a row that ends in a filler strip at the corner: only a cabinet turns it, and that is said with how far to run it', async () => {
  const fill = [{ do: 'fill', bay: 1, purpose: 'food' }];
  const { made } = await kitchen([{ unit: 'corner', against: 2, from: 0, width: 110 }, { unit: 'base', against: 1, from: 133, width: 80, steps: fill }, { unit: 'filler', against: 1, from: 213, width: 14 }], { width: 290, depth: 340, height: 255 });
  const corner = made.review.found.filter((f: any) => f.rule === 'corner');
  assert.deepEqual(corner.map((f: any) => f.pieces), [[1]], JSON.stringify(made.review));
  assert.match(corner[0].says, /filler strip/); assert.match(corner[0].fix, /piece 3 out/); assert.match(corner[0].fix, /227/);
});
