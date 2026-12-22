/**
 * What an agent is told is so. Each of these was read wrongly by an agent designing a home office (2026-12-22): a door
 * said to be blocked by what stood before another bay, an example refused as given, a size that took a piece off its
 * wall, a piece told under another's number, a filter that did nothing without a word.
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { practiceAgent } from '../helpers/practice-designs';

const room = { width: 360, depth: 300, height: 255 };
type Agent = ReturnType<typeof practiceAgent>;
async function started(spec: object): Promise<{ agent: Agent; m: any }> {
  const agent = practiceAgent(), m = await agent.call('start_design', { spec: { specVersion: 1, room, ...spec } });
  assert.notEqual(m.ok, false, JSON.stringify(m.problems));
  return { agent, m };
}
async function applied(agent: Agent, m: any, ...actions: object[]) {
  const next = await agent.call('apply', { design: m.design, revision: m.revision, actions });
  assert.notEqual(next.ok, false, JSON.stringify(next.problems));
  return next;
}
const blocked = async (agent: Agent, m: any) => ((await agent.call('view_design', { design: m.design, piece: 1 })).warnings ?? []).filter((w: string) => /cannot open/.test(w));
/** Along the whole left wall, facing right: a door on each bay but the one named, a drawer unit on the back wall before the last bay. */
const lowPiece = (doors: readonly string[]) => ({ storage: [
  { piece: 'sideboard', empty: true, against: 4, from: 0, width: 300, height: 75, depth: 47, steps: [{ do: 'bays', count: 5 }, { do: 'bay-width', bay: 5, width: 107.3 }, ...doors.map(door => ({ do: 'door-on', door }))] },
  { piece: 'chest', empty: true, against: 1, from: 50, width: 60, height: 75, depth: 70 },
] });

test('what stands before an open bay stops no other bay\'s door, and what stands before a door is said', async () => {
  const open = await started(lowPiece(['0.0', '1.0', '2.0', '3.0']));
  assert.deepEqual(await blocked(open.agent, open.m), []);
  const { agent, m } = await started({ storage: [{ piece: 'sideboard', empty: true, against: 4, from: 150, width: 150, height: 75, depth: 47, steps: [{ do: 'bays', count: 3 }, { do: 'door-on', door: '2.0' }] },
    { piece: 'chest', empty: true, against: 1, from: 50, width: 60, height: 75, depth: 70 }] });
  assert.equal((await blocked(agent, m)).length, 1, 'the door in the corner meets the chest');
});

test('a shelf\'s example is taken as given in a low bay, and a bay with no room for one says what it needs', async () => {
  const { agent, m } = await started({ storage: [{ piece: 'sideboard', empty: true, against: 1, from: 0, width: 200, height: 75 }] });
  const offered = await agent.call('actions', { design: m.design, piece: 1, bay: 1 });
  const example = offered.actions.find((a: any) => a.do === 'place-shelf').example;
  const next = await applied(agent, m, example);
  const after = await agent.call('actions', { design: m.design, piece: 1, bay: 1 });
  let last = next;
  for (let at = after; at.actions.some((a: any) => a.do === 'place-shelf');) {
    last = await applied(agent, last, at.actions.find((a: any) => a.do === 'place-shelf').example);
    at = await agent.call('actions', { design: m.design, piece: 1, bay: 1 });
  }
  const refused = await agent.call('apply', { design: m.design, revision: last.revision, actions: [{ do: 'place-shelf', piece: 1, bay: 1, at: 10 }] });
  assert.match(refused.problems[0].message, /it needs one [\d.]+ cm high and 25 cm wide/);
});

test('a piece made shallower stays against its wall', async () => {
  const { agent, m } = await started({ storage: [{ piece: 'sideboard', against: 1, from: 20, width: 200 }, { piece: 'wall-cupboard', against: 1, from: 20, width: 80, bottom: 150 }] });
  await applied(agent, m, { do: 'resize', piece: 1, depth: 35 }, { do: 'resize', piece: 2, depth: 28 });
  for (const piece of [1, 2]) {
    const seen = await agent.call('view_design', { design: m.design, piece });
    assert.deepEqual([seen.against, seen.from, seen.gaps?.back ?? 0], [1, 20, 0]);
  }
});

test('a piece keeps its number when it is made on its own, and a change names the pieces it dressed', async () => {
  const { agent, m } = await started({ storage: [0, 90, 180].map(from => ({ piece: 'bookcase', against: 1, from, width: 80 })) });
  const made = await agent.call('make', { design: m.design, piece: 3 });
  assert.deepEqual(made.pieces.map((p: any) => p.piece), [3]);
  const decor = 'egger-h3165-st12', next = await applied(agent, m, ...[1, 3].map(piece => ({ do: 'finish', piece, part: 'carcass', decor })));
  assert.deepEqual(next.changed.dress.finishes.map((f: any) => f.pieces), [[1, 3]]);
});

test('a filter the catalog does not have is said, with the ones it has', async () => {
  const { agent } = await started({}), asked = await agent.call('catalog', { topic: 'sets', words: 'desk' });
  assert.match(asked.ignored, /no "words".*search/);
  assert.equal('ignored' in await agent.call('catalog', { topic: 'sets', search: 'laundry' }), false);
});
