import assert from 'node:assert/strict';
import test from 'node:test';
import { everyAction } from '../../src/assistants/app/agent-actions';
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
  return { apply, view, spans, check: () => agent.call('check', { design: made.design }) };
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
test('a wardrobe between two walls takes the whole stretch, less a filler strip at each wall', async () => {
  const { apply, spans } = await design({ wardrobes: [{ against: 1, from: 40, width: 200, height: 240, depth: 60 }] });
  const said = await apply({ do: 'fit-to-wall', piece: 1 });
  assert.equal(said.ok, true, JSON.stringify(said));
  assert.deepEqual(await spans(1), [[5, 295]]);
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

/** `fill`: a cabinet fitted out for what it keeps. */
type Inside = { fittings: { kind: string; from: number; height: number }[]; shelves: number[] };
async function filled(kitchen: object[], piece: number, purpose: string, bay = 1) {
  const at = await design({ kitchen }), said = await at.apply({ do: 'fill', piece, bay, purpose });
  return { ...at, said, inside: async (): Promise<Inside> => {
      const p = await at.view({ piece }), of = <T extends { bay: number }>(list: T[]) => list.filter(q => q.bay === bay);
      return { fittings: of<{ bay: number; what: string; from: number; up: number[] }>(p.inside).map(q => ({ kind: q.what, from: q.from, height: q.up[1]! - q.up[0]! })), shelves: of<{ bay: number; at: number }>(p.boards).map(b => b.at) };
    },
    review: async () => ((await at.view()).review?.found ?? []).filter((f: { pieces?: number[] }) => f.pieces?.includes(piece)) };
}
test('pots in a base cabinet go in drawers that fill it, the lowest the deepest', async () => {
  const { said, inside, review } = await filled([unit('base', 100, 80)], 1, 'cookware');
  assert.equal(said.ok, true, JSON.stringify(said));
  const { fittings, shelves } = await inside();
  assert.equal(shelves.length, 0);
  assert.ok(fittings.length >= 2 && fittings.every(f => f.kind === 'drawer'), JSON.stringify(fittings));
  assert.ok(fittings[0]!.from === 0 && fittings[0]!.height >= 25);
  assert.ok(Math.abs(fittings.reduce((sum, f) => sum + f.height, 0) - 72.4) < 2.5, 'floor to top');
  assert.ok(!(await review()).some((f: { says: string }) => /nothing in/.test(f.says)));
});
test('plates in a wall cabinet stand on shelves, evenly apart', async () => {
  const { said, inside, view } = await filled([unit('upper', 100, 60)], 1, 'dishes');
  assert.equal(said.ok, true, JSON.stringify(said));
  const { fittings, shelves: at } = await inside();
  assert.equal(fittings.length, 0);
  assert.equal(at.length, 2);
  assert.ok(Math.abs(at[1]! - 2 * at[0]!) < 1.2, JSON.stringify(at));
  assert.deepEqual((await view({ piece: 1 })).boards.map((b: { held: string }) => b.held), ['pins', 'pins'], 'they can be moved');
});
test('one door closes a cabinet filled with shelves, hung before it is filled or after', async () => {
  const steps = [{ do: 'doors', layout: 'bay' }, { do: 'fill', bay: 1, purpose: 'dishes' }];
  for (const order of [steps, [...steps].reverse()]) {
    const { view } = await design({ kitchen: [{ ...unit('upper', 100, 45), steps: order }] }), p = await view({ piece: 1 });
    assert.equal(p.fronts.length, 1, JSON.stringify(p.fronts));
    assert.deepEqual(p.fronts[0].up, [142.15, 211.85]);
    assert.equal(p.noDoor, undefined);
  }
  // A pair stays a pair, and over drawers it closes what is above them.
  const { view } = await design({ kitchen: [{ ...unit('tall', 100, 80), steps: [{ do: 'doors', layout: 'bay' }, { do: 'door-leaves', door: '0.0', leaves: 2 }, { do: 'fill', bay: 1, purpose: 'cookware' }] }] });
  const p = await view({ piece: 1 }), doors = p.fronts.filter((f: { opens: string }) => f.opens === 'side');
  assert.equal(doors.length, 2, JSON.stringify(p.fronts));
  assert.ok(doors.every((d: { up: number[] }) => Math.abs(d.up[0]! - 100.2) < .5 && Math.abs(d.up[1]! - 214.85) < .1), JSON.stringify(doors));
});
test('a shelf too long for its board is made of a thicker one, and one no board carries is refused with the way out', async () => {
  const wide = await filled([unit('upper', 100, 90)], 1, 'dishes');
  assert.equal(wide.said.ok, true, JSON.stringify(wide.said));
  assert.equal((await wide.check()).ready, true);
  const long = await filled([unit('base', 100, 120)], 1, 'cleaning');
  assert.match(long.said.problems[0].message, /116\.4 cm.*two bays.*bays/);
  assert.equal((await long.apply({ do: 'bays', piece: 1, count: 2 }, { do: 'fill', piece: 1, bay: 1, purpose: 'cleaning' }, { do: 'fill', piece: 1, bay: 2, purpose: 'cleaning' })).ok, true);
  assert.equal((await long.check()).ready, true);
});
test('a kitchen shelf takes the thickness the check asks for, and what cannot be set is refused, never "ok"', async () => {
  const { apply, check } = await design({ kitchen: [{ ...unit('upper', 100, 90), steps: [{ do: 'place-shelf', bay: 1, at: 33 }] }] });
  assert.equal((await check()).ready, false);
  assert.equal((await apply({ do: 'board-thickness', piece: 1, board: 1, mm: 25 })).ok, true);
  assert.equal((await check()).ready, true);
  assert.equal((await apply({ do: 'carcass-thickness', piece: 1, mm: 25 })).ok, false);
});
test('food in a narrow base cabinet takes the pull-out made for it, in a tall one the larder', async () => {
  const slim = await filled([unit('base', 100, 30)], 1, 'food');
  assert.equal(slim.said.ok, true, JSON.stringify(slim.said));
  assert.deepEqual((await slim.inside()).fittings.map(f => f.kind), ['cargo']);
  const tall = await filled([unit('tall', 100, 60)], 1, 'food');
  assert.equal(tall.said.ok, true, JSON.stringify(tall.said));
  assert.deepEqual((await tall.inside()).fittings.map(f => f.kind), ['pantry']);
});
test('a pull-out goes only where its frame carries what it keeps; wider, the same food goes in drawers and the bins on shelves', async () => {
  for (const [purpose, width, holds] of [['food', 30, 'cargo'], ['food', 45, 'drawer'], ['cleaning', 40, 'cargo'], ['cleaning', 50, 'shelf']] as const) {
    const { view, check } = await filled([unit('base', 100, width)], 1, purpose);
    assert.deepEqual(Object.keys((await view()).pieces[0].has), [holds], `${purpose} in ${width} cm`);
    assert.deepEqual((await check()).findings.filter((f: { title: string }) => /1\d\d% of its limit/.test(f.title)), [], `${purpose} in ${width} cm`);
  }
});
test('the cabinet that turns the corner takes the corner pull-out, not drawers that cannot come out', async () => {
  const { said, inside } = await filled([unit('base', 0, 100), unit('base', 217, 60, 4)], 1, 'cookware');
  assert.equal(said.ok, true, JSON.stringify(said));
  assert.deepEqual((await inside()).fittings.map(f => f.kind), ['corner']);
});
test('what cannot be kept there is refused with why', async () => {
  const cutlery = await filled([unit('upper', 100, 60)], 1, 'utensils');
  assert.equal(cutlery.said.problems[0].path, 'actions[0]');
  assert.match(cutlery.said.problems[0].message, /drawers.*stands on the floor/);
  const full = await filled([unit('drawers', 100, 60)], 1, 'dishes');
  assert.match(full.said.problems[0].message, /Bay 1 holds something already.*clear-bay/);
  const sink = await filled([unit('base', 100, 80), { unit: 'sink-top', against: 1, from: 112, width: 56 }], 1, 'cleaning');
  assert.match(sink.said.problems[0].message, /under the sink/);
  const over = await filled([unit('base', 100, 80), { unit: 'sink-top', against: 1, from: 112, width: 56 }, unit('upper', 100, 60)], 3, 'dishes');
  assert.equal(over.said.ok, true, 'the wall cabinet over a sink is not under it');
});
test('a cabinet is added and filled in one action', async () => {
  const { apply, view } = await design({ kitchen: [] });
  const said = await apply({ do: 'add', kitchen: { ...unit('base', 100, 80), steps: [{ do: 'fill', bay: 1, purpose: 'cookware' }] } });
  assert.equal(said.ok, true, JSON.stringify(said));
  assert.ok((await view({ piece: 1 })).inside.length >= 2);
});
test('whatever is kept wherever: it can be built and nothing is found wrong with it, or it is refused with a reason', async () => {
  let built = 0;
  for (const [kind, widths] of [['base', [30, 45, 60, 90, 120]], ['upper', [30, 60, 90]], ['tall', [40, 60, 90]], ['bar-counter', [60]]] as const) for (const width of widths) {
    for (const purpose of ['dishes', 'utensils', 'cookware', 'food', 'cleaning']) {
      const { said, view, review, check } = await filled([unit(kind, 100, width)], 1, purpose), what = `${purpose} in ${kind} ${width}`;
      if (!said.ok) { assert.ok(said.problems[0].message.length > 30, what + ': ' + JSON.stringify(said)); continue; }
      built++;
      assert.deepEqual((await review()).map((f: { says: string }) => f.says), [], what);
      assert.equal((await view({ piece: 1 })).warnings, undefined, what);
      assert.equal((await check()).ready, true, what);
    }
  }
  assert.ok(built > 45, String(built));
});
