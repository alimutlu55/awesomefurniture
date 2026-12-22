import assert from 'node:assert/strict';
import test from 'node:test';
import { everyAction } from '../../src/app/agent-actions';
import { practiceAgent } from '../helpers/practice-designs';

/** What a designer does in one move, an agent does in one action: a row made as long as its wall (`fit-to-wall`). */
const room = { width: 300, depth: 340, height: 260 };
async function design(spec: object) {
  const agent = practiceAgent(), made = await agent.call('start_design', { spec: { specVersion: 1, room, ...spec } });
  assert.equal(made.ok, true, JSON.stringify(made));
  let revision = made.revision as number;
  const apply = async (...actions: object[]) => {
    const said = await agent.call('apply', { design: made.design, revision, actions });
    if (said.ok) revision = said.revision;
    return said;
  };
  const view = async (what: object = {}) => agent.call('view_design', { design: made.design, ...what });
  /** Where every piece stands along its wall. */
  const spans = async (...pieces: number[]) => { const out: number[][] = []; for (const piece of pieces) { const p = await view({ piece }); out.push([p.from, p.to]); } return out; };
  return { apply, view, spans };
}
const unit = (kind: string, from: number, width: number, against = 1) => ({ unit: kind, against, from, width });

test('a row that stops short of its wall ends at it, and the wall cabinets over it follow', async () => {
  const { apply, spans } = await design({ kitchen: [unit('base', 0, 90), unit('drawers', 90, 90), unit('base', 180, 100), unit('upper', 0, 90), unit('upper', 90, 90), unit('upper', 180, 100)] });
  const said = await apply({ do: 'fit-to-wall', piece: 2 });
  assert.equal(said.ok, true, JSON.stringify(said));
  const [a, b, c, d, e, f] = await spans(1, 2, 3, 4, 5, 6);
  assert.deepEqual([a![0], c![1]], [0, 300]);
  assert.deepEqual([b![0], c![0]], [a![1], b![1]], 'side by side');
  assert.deepEqual([d, e, f], [a, b, c], 'the wall row stands over it');
  assert.ok(said.changed.pieces.length, 'the answer gives what changed');
});
test('a cabinet added in the same go is fitted by the number it gets', async () => {
  const { apply, spans } = await design({ kitchen: [unit('base', 0, 90), unit('base', 90, 90)] });
  const said = await apply({ do: 'fit-to-wall', piece: 3 }, { do: 'add', kitchen: unit('drawers', 180, 100) });
  assert.equal(said.ok, true, JSON.stringify(said));
  assert.equal((await spans(3))[0]![1], 300);
});
test('a wardrobe between two walls takes the whole stretch', async () => {
  const { apply, spans } = await design({ wardrobes: [{ against: 1, from: 40, width: 200, height: 240, depth: 60 }] });
  const said = await apply({ do: 'fit-to-wall', piece: 1 });
  assert.equal(said.ok, true, JSON.stringify(said));
  assert.deepEqual(await spans(1), [[0, 300]]);
});
test('a row that cannot be fitted is refused with why, and nothing changes', async () => {
  const full = await design({ kitchen: [unit('base', 0, 100), unit('base', 100, 100), unit('base', 200, 100)] }), there = await full.apply({ do: 'fit-to-wall', piece: 1 });
  assert.equal(there.ok, false);
  assert.equal(there.problems[0].path, 'actions[0]');
  assert.match(there.problems[0].message, /no free wall at either end/);
  const fixed = await design({ kitchen: [unit('dishwasher', 0, 60)] }), said = await fixed.apply({ do: 'fit-to-wall', piece: 1 });
  assert.equal(said.ok, false, 'an appliance keeps its width');
  assert.match(said.problems[0].message, /can make a kitchen from [\d.]+ to [\d.]+ cm long/);
  assert.deepEqual(await fixed.spans(1), [[0, 60]]);
  const none = await fixed.apply({ do: 'fit-to-wall', piece: 4 });
  assert.match(none.problems[0].message, /no piece 4/);
});
test('the actions tool offers it where it can be done, and says why where it cannot', async () => {
  type Offer = { actions: { do: string }[]; notNow: { do: string; why: string }[] };
  const offered = async (kitchen: object[], piece: number): Promise<Offer> => {
    const agent = practiceAgent(), made = await agent.call('start_design', { spec: { specVersion: 1, room, kitchen } });
    return agent.call('actions', { design: made.design, piece });
  };
  const short = await offered([unit('base', 0, 90), unit('base', 90, 90)], 1);
  assert.ok(short.actions.some(a => a.do === 'fit-to-wall'));
  const fixed = await offered([unit('dishwasher', 0, 60)], 1);
  assert.ok(!fixed.actions.some(a => a.do === 'fit-to-wall'));
  assert.match(fixed.notNow.find(a => a.do === 'fit-to-wall')!.why, /can make a kitchen from/);
  assert.ok(everyAction().some(a => a.do === 'fit-to-wall' && a.part === 'piece'), 'the guide lists it');
});
