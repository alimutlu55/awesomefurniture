import assert from 'node:assert/strict';
import test from 'node:test';
import { practiceAgent, practiceDocument } from '../helpers/practice-designs';

/** Where a piece goes, in one action: its size, its place and how high it hangs are taken together, and a place that is
 * taken is refused with the piece that takes it and the room there is. */
const room = { width: 400, depth: 350, height: 260 };
async function design(kitchen: readonly object[], size: object = room) {
  const agent = practiceAgent(), made = await agent.call('start_design', { spec: { specVersion: 1, room: size, kitchen } });
  assert.equal(made.ok, true, JSON.stringify(made));
  let revision = made.revision as number;
  const apply = async (...actions: object[]) => {
    const said = await agent.call('apply', { design: made.design, revision, actions });
    if (said.ok) revision = said.revision;
    return said;
  };
  const piece = async (n: number) => agent.call('view_design', { design: made.design, piece: n });
  return { apply, piece };
}
const base = (from: number, more: object = {}) => ({ unit: 'base', against: 1, from, ...more });

test('a new width and a new place go together: only where both fit does it have to fit', async () => {
  const { apply, piece } = await design([base(0), base(60)]);
  const said = await apply({ do: 'resize', piece: 1, width: 90 }, { do: 'move', piece: 1, against: 1, from: 120 });
  assert.equal(said.ok, true, JSON.stringify(said));
  const p = await piece(1);
  assert.deepEqual([p.from, p.to], [120, 210]);
});
test('a cabinet added with its own height and place is only judged there', async () => {
  // An island takes the middle of the floor, where a new cabinet is first put.
  const { apply, piece } = await design([{ unit: 'base', place: { x: 0, z: 175 }, width: 120 }]);
  const said = await apply({ do: 'add', kitchen: { unit: 'tall', against: 3, from: 100, height: 250, width: 90 } });
  assert.equal(said.ok, true, JSON.stringify(said));
  const p = await piece(2);
  assert.deepEqual([p.against, p.from, p.to, p.top], [3, 100, 190, 250]);
});
test('a piece that cannot grow where it stands hears which piece stops it, and how wide it can be', async () => {
  const { apply } = await design([base(0), base(75)]), said = await apply({ do: 'resize', piece: 1, width: 90 });
  assert.equal(said.ok, false);
  assert.match(said.problems[0].message, /Piece 2 is in the way, from 75 to 135 on wall 1\./);
  assert.match(said.problems[0].message, /It has from 0 to 75 there, so 75 cm wide at the most\./);
  assert.equal((await apply({ do: 'resize', piece: 1, width: 75 })).ok, true, 'and that is true');
});
test('a taken place is refused with the piece that takes it and what is free on that wall', async () => {
  const { apply } = await design([base(0), base(100)]), said = await apply({ do: 'add', kitchen: base(50) });
  assert.equal(said.ok, false);
  assert.equal(said.problems[0].path, 'actions[0].kitchen.from');
  assert.match(said.problems[0].message, /Piece 1 is in the way, from 0 to 60 on wall 1\./);
  assert.match(said.problems[0].message, /Free on wall 1 at its height: from 60 to 100, from 160 to 400\./);
});
test('where only a narrower one fits, it says how wide', async () => {
  const { apply } = await design([base(0, { width: 80 }), base(120, { width: 80 })], { width: 200, depth: 350, height: 260 });
  const said = await apply({ do: 'add', kitchen: base(80) });
  assert.match(said.problems[0].message, /Free on wall 1 at its height: from 80 to 120, so 40 cm wide at the most\./);
  assert.equal((await apply({ do: 'add', kitchen: base(80, { width: 40 }) })).ok, true, 'and that is true');
});
test('a stretch a cabinet of the next wall opens into is given without the strip that must stay clear', async () => {
  const { apply } = await design([{ unit: 'base', against: 4, from: 290 }]), said = await apply({ do: 'add', kitchen: base(10) });
  assert.equal(said.ok, false, JSON.stringify(said));
  const from = Number(/Free on wall 1 at its height: from ([\d.]+) to 400/.exec(said.problems[0].message)?.[1]);
  assert.ok(from > 58 && from < 70, said.problems[0].message);
  assert.equal((await apply({ do: 'add', kitchen: base(from) })).ok, true, 'and it fits there');
});

test('a whole row moves along in one go, whichever is named first', async () => {
  const { apply, piece } = await design([base(0), base(60), base(120)]);
  const said = await apply(...[1, 2, 3].map(n => ({ do: 'move', piece: n, against: 1, from: n * 60 - 40 })));
  assert.equal(said.ok, true, JSON.stringify(said));
  assert.deepEqual([(await piece(1)).from, (await piece(2)).from, (await piece(3)).from], [20, 80, 140]);
});
test('a piece goes where one taken out in the same go stood', async () => {
  const { apply, piece } = await design([base(0), base(60)]);
  const said = await apply({ do: 'move', piece: 2, against: 1, from: 0 }, { do: 'remove', piece: 1 });
  assert.equal(said.ok, true, JSON.stringify(said));
  assert.equal((await piece(1)).from, 0);
});
test('a piece made too high for the room is refused at its new place too', async () => {
  const { apply } = await design([{ unit: 'tall', against: 1, from: 0 }], { width: 400, depth: 350, height: 230 });
  const said = await apply({ do: 'resize', piece: 1, height: 240 }, { do: 'move', piece: 1, against: 1, from: 100 });
  assert.equal(said.problems[0].path, 'actions[0].height');
  assert.match(said.problems[0].message, /230 cm/);
});

test('a wall cabinet is hung at a height, when it is added and after', async () => {
  const { apply, piece } = await design([base(0)]);
  assert.equal((await apply({ do: 'add', kitchen: { unit: 'upper', against: 1, from: 0, bottom: 150 } })).ok, true);
  assert.equal((await piece(2)).bottom, 150);
  assert.equal((await apply({ do: 'move', piece: 2, bottom: 160 })).ok, true);
  const p = await piece(2);
  assert.deepEqual([p.bottom, p.from], [160, 0], 'and stays where it was along the wall');
});
test('one hung too high, or into what is under it, hears how high it can go; one that stands is not hung', async () => {
  const { apply } = await design([base(0), { unit: 'upper', against: 1, from: 0 }]);
  const high = await apply({ do: 'move', piece: 2, bottom: 230 });
  assert.equal(high.problems[0].path, 'actions[0].bottom');
  assert.match(high.problems[0].message, /190 cm at the most under the ceiling/);
  assert.match((await apply({ do: 'move', piece: 2, bottom: 60 })).problems[0].message, /Piece 1 is in the way, up to 90 cm/, 'with its worktop');
  assert.match((await apply({ do: 'move', piece: 2, bottom: 88 })).problems[0].message, /Piece 1 is in the way, up to 90 cm/);
  assert.equal((await apply({ do: 'move', piece: 2, bottom: 90 })).ok, true, 'and that is true');
  assert.match((await apply({ do: 'move', piece: 1, bottom: 20 })).problems[0].message, /stands on the floor/);
});
test('the actions tool offers the height of a piece that hangs, and only there', async () => {
  const agent = practiceAgent(), good = await agent.open(await practiceDocument('good-u-kitchen'));
  const move = async (piece: number) => (await agent.call('actions', { design: good.id, piece })).actions.find((a: any) => a.do === 'move').fields.bottom;
  assert.equal((await move(21)).type, 'number');
  assert.equal(await move(2), undefined);
});
test('a wardrobe and a storage piece hear the same: what is in the way, what is free', async () => {
  const { apply } = await design([base(0), base(100)]);
  const wardrobe = await apply({ do: 'add', wardrobe: { against: 1, from: 50, width: 150, height: 240, depth: 60 } });
  assert.equal(wardrobe.problems[0].path, 'actions[0].wardrobe.from');
  assert.match(wardrobe.problems[0].message, /Piece 1 is in the way, from 0 to 60 on wall 1\. Piece 2 is in the way, from 100 to 160 on wall 1\. Free on wall 1 at its height: from 60 to 100, from 160 to 400\./);
  const chest = await apply({ do: 'add', storage: { piece: 'chest', against: 1, from: 20 } });
  assert.match(chest.problems[0].message, /Piece 1 is in the way/);
});
test('a storage piece that hangs is hung at a height as it is added', async () => {
  const { apply, piece } = await design([base(0)]);
  const said = await apply({ do: 'add', storage: { piece: 'wall-shelves', against: 2, bottom: 120 } });
  assert.equal(said.ok, true, JSON.stringify(said));
  assert.equal((await piece(2)).bottom, 120);
});
test('a field that does not exist is named in the action that gave it', async () => {
  const { apply } = await design([base(0)]);
  const said = await apply({ do: 'resize', piece: 1, width: 70 }, { do: 'move', piece: 1, against: 1, elevation: 20 });
  assert.match(said.problems[0].path, /^actions\[[01]\]$/);
  assert.match(said.problems[0].message, /elevation/);
  assert.equal((await apply({ do: 'resize', piece: 1, width: 'wide' })).problems[0].path, 'actions[0].width');
});
const corner = { width: 290, depth: 340, height: 255 };
test('a cabinet that turns the corner hears where the other wall\'s row has to stop, and it is so', async () => {
  const { apply } = await design([base(172)], corner), turns = { do: 'add', kitchen: { unit: 'base', against: 2, from: 0, width: 70 } };
  const said = await apply(turns);
  assert.match(said.problems[0].message, /Piece 1 is in the way: this one turns the corner, so piece 1 has to end at ([\d.]+) on wall 1, not at 232\./);
  const end = Number(/has to end at ([\d.]+)/.exec(said.problems[0].message)![1]);
  const both = await apply({ do: 'move', piece: 1, against: 1, from: end - 60 }, turns);
  assert.equal(both.ok, true, JSON.stringify(both));
});
test('a cabinet beside one too narrow for its corner hears how wide that one has to be, and it is so', async () => {
  const { apply } = await design([base(167), { unit: 'base', against: 2, from: 0, width: 60 }], corner);
  const beside = (from: number) => ({ do: 'add', kitchen: { unit: 'base', against: 2, from, width: 60 } }), said = await apply(beside(60));
  const wide = Number(/Piece 2 turns the corner and has to be ([\d.]+) cm wide for a cabinet beside it\./.exec(said.problems[0].message)?.[1]);
  assert.ok(wide > 65 && wide <= 67, said.problems[0].message);
  const both = await apply({ do: 'resize', piece: 2, width: wide }, beside(wide));
  assert.equal(both.ok, true, JSON.stringify(both));
});
test('what is said to be free is taken: both ends of every stretch, in rooms with corners, windows and tall cabinets', async () => {
  const rooms = [[base(172)], [base(167), { unit: 'base', against: 2, from: 0, width: 60 }], [{ unit: 'tall', against: 2, from: 280 }, base(230)],
    [{ unit: 'upper', against: 1, from: 172 }, { unit: 'upper', against: 2, from: 100 }]];
  let asked = 0;
  for (const kitchen of rooms) for (const unit of ['base', 'upper', 'tall']) for (const against of [1, 2]) {
    const probe = await design(kitchen, corner);
    for (const from of [0, 60, 120, 230]) {
      const said = await probe.apply({ do: 'add', kitchen: { unit, against, from, width: 60 } });
      if (said.ok) { await probe.apply({ do: 'undo' }); continue; }
      const spans = [...(/at its height: ([^.]*(?:\.\d[^.]*)*)/.exec(said.problems[0].message)?.[1] ?? '').matchAll(/from ([\d.]+) to ([\d.]+)/g)].map(m => [Number(m[1]), Number(m[2])] as const);
      for (const [a, b] of spans) for (const at of new Set([a, b - Math.min(60, b - a)])) {
        const width = Math.min(60, Math.round((b - a) * 10) / 10);
        if (width < 30) continue;
        const { apply } = await design(kitchen, corner), there = await apply({ do: 'add', kitchen: { unit, against, from: Math.round(at * 10) / 10, width } });
        assert.equal(there.ok, true, `${unit} ${width} at ${at} on wall ${against}, said free by: ${said.problems[0].message}\nbut ${there.problems?.[0].message}`);
        asked++;
      }
    }
  }
  assert.ok(asked > 20, String(asked));
});
test('a wardrobe too near a door hears from where it is free, and it is so', async () => {
  const agent = practiceAgent(), door = { ...room, openings: [{ kind: 'door', wall: 4, from: 10, width: 80 }] };
  const start = (from: number) => agent.call('start_design', { spec: { specVersion: 1, room: door, wardrobes: [{ against: 4, from, width: 200, height: 240, depth: 60 }] } });
  const said = await start(92), from = Number(/Free on wall 4 at its height: from ([\d.]+) to 350/.exec(said.problems[0].message)?.[1]);
  assert.ok(from > 92 && from < 100, said.problems[0].message);
  assert.equal((await start(from)).ok, true);
});

// On 2026-12-22 a wall cabinet from 230 to 300 was refused as in the way of one it did not touch, beside "Free from 225 to 340".
test('a row that ends too near the corner is told where it may end, and both places are taken', async () => {
  const room = { width: 290, depth: 340, height: 255 };
  const two = (own: object, wall1 = { from: 40, width: 55 }) => ({ specVersion: 1, room, kitchen: [{ unit: 'upper', against: 1, ...wall1 }, { unit: 'upper', against: 4, ...own }] });
  const agent = practiceAgent(), refused = await agent.call('start_design', { spec: two({ from: 230, width: 70 }) });
  assert.equal(refused.ok, false);
  const said = refused.problems[0].message as string, [, end] = said.match(/ends at 300 on wall 4, too near the corner for its door.*End it at ([\d.]+) or before, or run it on to 340/) ?? [];
  assert.ok(end, said); assert.doesNotMatch(said, /is in the way/);
  assert.equal((await practiceAgent().call('start_design', { spec: two({ from: 230, width: Number(end) - 230 }) })).ok, true, `it may end at ${end}`);
  assert.equal((await practiceAgent().call('start_design', { spec: two({ from: 230, width: 110 }) })).ok, true, 'it may turn the corner');
  const wider = Math.round((Number(end) - 230 + .5) * 10) / 10;
  assert.equal((await practiceAgent().call('start_design', { spec: two({ from: 230, width: wider }) })).ok, false, 'and no further than said');
});
test('the same at a wall\'s left end', async () => {
  const room = { width: 290, depth: 340, height: 255 };
  const two = (own: object) => ({ specVersion: 1, room, kitchen: [{ unit: 'upper', against: 1, from: 195, width: 55 }, { unit: 'upper', against: 2, ...own }] });
  const said = (await practiceAgent().call('start_design', { spec: two({ from: 40, width: 70 }) })).problems[0].message as string;
  const [, start] = said.match(/starts at 40 on wall 2, too near the corner for its door.*Start it at ([\d.]+) or after, or at 0/) ?? [];
  assert.ok(start, said);
  assert.equal((await practiceAgent().call('start_design', { spec: two({ from: Number(start), width: 60 }) })).ok, true);
  assert.equal((await practiceAgent().call('start_design', { spec: two({ from: 0, width: 110 }) })).ok, true);
});
