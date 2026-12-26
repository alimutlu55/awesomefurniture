import assert from 'node:assert/strict';
import test from 'node:test';
import { DOOR_LIMITS } from '../../src/furniture/domain/wardrobe/door-leaf';
import { practiceAgent } from '../helpers/practice-designs';

/**
 * What an agent asked for a bedroom ran into on 2026-12-22 (93 calls): Auto design's plan thrown away because no door
 * hangs on a wardrobe as high as the ceiling, a rail tried at one height after another because nothing said why it was
 * not counted, a wardrobe grown across the room's door unsaid.
 */
const room = { width: 420, depth: 360, height: 265, openings: [{ kind: 'door', wall: 4, from: 10, width: 80 }] };
const want = { long: 25, short: 26, folded: 40, shoes: 20, small: 10 };
const start = async (wardrobe: Record<string, unknown>, more: Record<string, unknown> = {}) => {
  const agent = practiceAgent(), spec = { specVersion: 1, room: { ...room, ...more }, wardrobes: [{ against: 3, from: 0, width: 370, height: 262, depth: 60, ...wardrobe }] };
  // One planned by Auto design is a person's design the agent is given (agent-own-planning.test.ts).
  const made = await agent.start(spec);
  return { agent, made, view: async () => agent.call('view_design', { design: made.design, piece: 1 }) };
};
const rows = { do: 'doors', layout: 'rows' };
const KEPT = ['short', 'long', 'folded', 'shoes', 'small'] as const;

test('a wardrobe too tall for one door gets its doors in two rows in one step, and keeps what Auto design planned', async () => {
  const plain = await start({ for: want }), { agent, made, view } = await start({ for: want, steps: [rows] });
  assert.equal(made.ok, true, JSON.stringify(made.problems));
  const before = await plain.view(), piece = await view();
  assert.equal(piece.noDoor, undefined, 'no space is left open');
  const heights = piece.fronts.map((f: any) => f.up[1] - f.up[0]);
  assert.ok(Math.max(...heights) <= DOOR_LIMITS.height, `the tallest door is ${Math.max(...heights)} cm`);
  assert.deepEqual(KEPT.map(k => piece.roomFor[k]), KEPT.map(k => before.roomFor[k]), 'what it holds stays');
  assert.deepEqual(piece.inside.map((f: any) => [f.bay, f.keeps]), before.inside.map((f: any) => [f.bay, f.keeps]), 'every fitting stays, for what it keeps');
  // One line across the whole wardrobe.
  const upper = piece.fronts.filter((f: any) => f.up[1] > 250);
  assert.equal(new Set(upper.map((f: any) => f.up[0])).size, 1); assert.equal(new Set(upper.map((f: any) => f.door.split('.')[0])).size, piece.bays.length);
  assert.equal((await agent.call('check', { design: made.design })).ready, true);
});

test('hinged doors asked for with the wardrobe hang in two rows where one would be too tall', async () => {
  const { agent, made, view } = await start({ for: want, doors: 'hinged' });
  assert.equal(made.ok, true, JSON.stringify(made.problems));
  assert.ok(Math.max(...(await view()).fronts.map((f: any) => f.up[1] - f.up[0])) <= DOOR_LIMITS.height);
  assert.equal((await agent.call('check', { design: made.design })).ready, true);
});

test('one layout of tall doors refused names the one that hangs, and rows names the fitting in its way', async () => {
  const one = (await start({ width: 130, steps: [{ do: 'bays', count: 2 }, { do: 'doors', layout: 'bay' }] })).made;
  assert.equal(one.ok, false); assert.match(one.problems[0].message, /"rows"/);
  // A bay whose clothes hang through every height the line could stand at.
  const blocked = (await start({ width: 130, steps: [{ do: 'bays', count: 2 }, { do: 'place-fitting', bay: 1, kind: 'seasonal', from: 0, height: 40 },
    { do: 'place-fitting', bay: 2, kind: 'long', from: 60, height: 190 }, rows] })).made;
  assert.equal(blocked.ok, false); assert.match(blocked.problems[0].message, /bay 2.*long hang/i, JSON.stringify(blocked.problems));
  // Two bays that meet at two heights: both are said, so one bay can be brought to the other.
  const apart = (await start({ width: 160, steps: [{ do: 'bays', count: 2 }, { do: 'place-fitting', bay: 1, kind: 'short', from: 0, height: 90 }, { do: 'place-fitting', bay: 1, kind: 'short', from: 90, height: 90 },
    { do: 'place-fitting', bay: 1, kind: 'seasonal', from: 180, height: 60 }, { do: 'place-fitting', bay: 2, kind: 'long', from: 0, height: 170 }, { do: 'place-fitting', bay: 2, kind: 'seasonal', from: 170, height: 50 }, rows] })).made;
  assert.equal(apart.ok, false); assert.match(apart.problems[0].message, /Bay 1 takes it at 180, bay 2 at 170 or 220 to 226\.\d/, JSON.stringify(apart.problems));
});

test('one door per bay on what Auto design planned parts at the shelves it has', async () => {
  const { agent, made, view } = await start({ for: want, steps: [{ do: 'doors', layout: 'bay' }] }), piece = await view();
  assert.equal(made.ok, true, JSON.stringify(made.problems)); assert.equal(piece.noDoor, undefined, 'no space is left open');
  assert.ok(Math.max(...piece.fronts.map((f: any) => f.up[1] - f.up[0])) <= DOOR_LIMITS.height);
  assert.equal((await agent.call('check', { design: made.design })).ready, true);
});

test('a fitting asked to stand where the one beside it has put it already, or to be as high as it is, stops nothing', async () => {
  const { agent, made } = await start({ width: 80, steps: [{ do: 'place-fitting', bay: 1, kind: 'short', from: 0, height: 95 }, { do: 'place-fitting', bay: 1, kind: 'seasonal', from: 95, height: 40 }] });
  const seen = (await agent.call('view_design', { design: made.design, piece: 1 })).inside.find((f: any) => f.fitting === 2);
  const done = await agent.call('apply', { design: made.design, revision: made.revision, actions: [{ do: 'fitting-height', piece: 1, bay: 1, fitting: 2, height: 40 },
    { do: 'move-fitting', piece: 1, bay: 1, fitting: 2, from: 95 }, { do: 'fitting-height', piece: 1, bay: 1, fitting: 2, height: 35 }] });
  assert.equal(done.ok, true, JSON.stringify(done.problems)); assert.ok(seen);
  assert.equal((await agent.call('apply', { design: made.design, revision: done.revision, actions: [{ do: 'move-fitting', piece: 1, bay: 1, fitting: 2 }] })).ok, false, 'a move that names no place is refused still');
});

test('a rail or shelf that is not counted says why', async () => {
  const { made, view } = await start({ width: 63.6, steps: [{ do: 'place-fitting', bay: 1, kind: 'short', from: 0, height: 95 }, { do: 'place-fitting', bay: 1, kind: 'short', from: 95, height: 95 }] });
  const piece = await view();
  assert.deepEqual([made.pieces[0].roomFor, made.pieces[0].notCounted], [piece.roomFor, piece.notCounted], 'the answer that starts it says so too');
  assert.equal(piece.roomFor.short, 12);
  assert.equal(piece.notCounted.length, 1); assert.deepEqual([piece.notCounted[0].bay, piece.notCounted[0].fitting], [1, 2]);
  assert.match(piece.notCounted[0].why, /rail is 19\d(\.\d)? cm up.*185/);
  const low = await (await start({ width: 63.6, steps: [{ do: 'place-fitting', bay: 1, kind: 'long', from: 0, height: 150 }] })).view();
  assert.match(low.notCounted[0].why, /150 cm.*16\d/);
});

test('an answer to a change says what the wardrobe has room for now', async () => {
  const { agent, made } = await start({ width: 63.6, steps: [{ do: 'place-fitting', bay: 1, kind: 'long', from: 0, height: 150 }] });
  const done = await agent.call('apply', { design: made.design, revision: 1, actions: [{ do: 'fitting-height', piece: 1, bay: 1, fitting: 1, height: 175 }] });
  assert.equal(done.ok, true, JSON.stringify(done.problems));
  const piece = done.changed.pieces.find((p: any) => p.piece === 1);
  assert.equal(piece.roomFor.long, 7); assert.deepEqual(piece.notCounted, []);
});

test('made as wide as its wall, a wardrobe stops before the room’s door', async () => {
  const { agent, made } = await start({ width: 300 });
  const done = await agent.call('apply', { design: made.design, revision: 1, actions: [{ do: 'fit-to-wall', piece: 1 }] });
  assert.equal(done.ok, true, JSON.stringify(done.problems));
  assert.equal(done.changed.pieces[0].width, 365, 'and a filler strip short of the wall at its other end');
});

test('a piece that stands in front of the room’s door is said', async () => {
  const { agent, made } = await start({ width: 300 });
  const done = await agent.call('apply', { design: made.design, revision: 1, actions: [{ do: 'move', piece: 1, against: 3, from: 120 }] });
  assert.equal(done.ok, true, JSON.stringify(done.problems));
  const found = (done.review?.found ?? []).filter((f: any) => f.rule === 'doorway');
  assert.equal(found.length, 1, JSON.stringify(done.review)); assert.deepEqual([found[0].pieces, found[0].wall, found[0].severity], [[1], 4, 'warning']);
});

test('a bed given a place and a size of its own goes straight there', async () => {
  const beside = { against: 4, from: 110, width: 140, depth: 55 };
  const agent = practiceAgent(), made = await agent.call('start_design', { spec: { specVersion: 1, room, wardrobes: [{ against: 3, from: 0, width: 330, height: 262 }, { ...beside, height: 262 }, { against: 1, from: 0, width: 123, height: 262 }] } });
  assert.equal(made.ok, true, JSON.stringify(made.problems));
  const bed = { kind: 'bed', type: 'super-king', width: 180, depth: 205, place: { x: 104, z: 140, turn: 270 }, finish: { fabric: 'oatmeal' } };
  const done = await agent.call('apply', { design: made.design, revision: 1, actions: [{ do: 'add', furnishing: bed }] });
  assert.equal(done.ok, true, JSON.stringify(done.problems));
  const { room: read } = await agent.call('view_design', { design: made.design, part: 'room' });
  assert.deepEqual([read.furnishings[0].width, read.furnishings[0].depth, read.furnishings[0].x, read.furnishings[0].z], [180, 205, 104, 140]);
});

test('a finish given as one word is told how it is given', async () => {
  const { made } = await start({}, { furnishings: [{ kind: 'bed', finish: 'oatmeal' }] });
  assert.equal(made.ok, false); assert.match(made.problems[0].message, /\{"/); assert.doesNotMatch(made.problems[0].message, /expected record/);
});

test('what can be done to the room is a short answer: what can be added names its fields, and is set out when asked for', async () => {
  const { agent, made } = await start({}), all = await agent.call('actions', { design: made.design });
  assert.ok(JSON.stringify(all).length < 14_000, `${JSON.stringify(all).length} letters`);
  const adds = all.actions.filter((a: any) => a.do === 'add'), wardrobe = adds.find((a: any) => a.example.wardrobe);
  assert.ok(!wardrobe.fields.includes('for') && wardrobe.fields.includes('steps'));
  const one = await agent.call('actions', { design: made.design, add: 'wardrobe' });
  assert.equal(one.actions.length, 1); assert.equal(one.actions[0].fields.wardrobe.fields.width.type, 'number');
});

test('a bay with an upright from floor to top gets the line on both sides of it, and one door over the two', async () => {
  const agent = practiceAgent(), said = await agent.planned({ specVersion: 1, room: { width: 300, depth: 360, height: 262 }, wardrobes: [{ against: 1, from: 0, width: 300, height: 260,
    for: { long: 8, short: 30, folded: 30, shoes: 12, small: 10 }, steps: [{ do: 'doors', layout: 'rows' }] }] });
  assert.equal(said.ok, true, JSON.stringify(said.problems));
  assert.equal(said.pieces[0].noDoor, undefined, JSON.stringify(said.pieces[0].noDoor));
  const seen = await agent.call('view_design', { design: said.design, piece: 1 });
  assert.ok(seen.inside.some((f: { left?: number }) => f.left), 'its bays are still split');
  assert.equal((await agent.call('check', { design: said.design })).ready, true);
  for (const key of Object.keys(said.pieces[0].roomFor)) assert.ok(['short', 'long', 'pants', 'folded', 'shoes', 'small', 'seasonalBoxes'].includes(key), `${key} is something a wardrobe is asked to hold`);
});

test('two rows of doors go on what Auto design plans at any size: every bay closed, nothing it holds lost', async () => {
  for (const [width, height, wanted] of [[90, 245, { long: 12, shoes: 30, folded: 20 }], [160, 285, { short: 20, folded: 60, pants: 12, small: 20 }], [220, 245, want], [370, 262, { short: 20, folded: 60, pants: 12, small: 20 }]] as const) {
    const at = `${width} by ${height}`, agent = practiceAgent(), spec = (steps: object[]) => ({ spec: { specVersion: 1, room: { width: 400, depth: 380, height: height + 4 }, wardrobes: [{ against: 1, from: 0, width, height, for: wanted, steps }] } });
    const plain = await agent.start(spec([]).spec), made = await agent.start(spec([rows]).spec);
    assert.equal(made.ok, true, `${at}: ${JSON.stringify(made.problems)}`);
    assert.equal(made.pieces[0].noDoor, undefined, `${at}: ${JSON.stringify(made.pieces[0].noDoor)}`);
    const less = Object.entries<number>(plain.pieces[0].roomFor).filter(([key, n]) => key !== 'seasonalBoxes' && (made.pieces[0].roomFor[key] ?? 0) < n);
    assert.deepEqual(less, [], at);
    assert.equal((await agent.call('check', { design: made.design })).ready, true, at);
  }
});
