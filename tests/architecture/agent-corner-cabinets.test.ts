import assert from 'node:assert/strict';
import test from 'node:test';
import { practiceAgent } from '../helpers/practice-designs';

/** A cabinet in the corner of two rows: the row on the next wall stands in front of part of it, and its door closes and opens the rest. */
const room = { width: 350, depth: 300, height: 255 }, doors = { do: 'doors', layout: 'bay' }, food = { do: 'fill', bay: 1, purpose: 'food' };
async function made(kitchen: object[]) {
  const agent = practiceAgent(), said = await agent.call('start_design', { spec: { specVersion: 1, room, kitchen } });
  return { said, view: (piece: number) => agent.call('view_design', { design: said.design, piece }), check: () => agent.call('check', { design: said.design }),
    apply: (...actions: object[]) => agent.call('apply', { design: said.design, revision: said.revision, actions }) };
}
const corner = (width: number, steps: object[], unit = 'upper') => ({ unit, against: 2, from: 0, width, steps });
const beside = (steps: object[] = [doors]) => ({ unit: 'upper', against: 1, from: 227, width: 83, steps });
type Front = { door?: string; opens: string; hinges?: string; across: number[] };
const swings = (p: { fronts: Front[] }) => p.fronts.filter(f => f.opens === 'side');

test('a door beside the corner strip keeps the joint every door keeps, so it opens', async () => {
  const { said, view } = await made([corner(80, [doors, { do: 'door-leaves', door: '0.0', leaves: 1 }, { do: 'door-hang', side: 'right' }]), beside()]);
  assert.equal(said.ok, true, JSON.stringify(said));
  // 35 cm is behind the other row, 5 cm the strip that closes the corner: the door from there, half a 3 mm joint in.
  assert.deepEqual(swings(await view(1))[0]!.across.map(v => Math.round(v * 100) / 100), [40.15, 79.85]);
});
test('with nothing said of its side, the door in a corner is one leaf hung away from it, on either hand', async () => {
  const left = await made([corner(100, [food, doors]), beside()]);
  assert.equal(left.said.ok, true, JSON.stringify(left.said));
  assert.deepEqual(swings(await left.view(1)).map(f => f.hinges), ['right']);
  assert.equal((await left.check()).ready, true);
  const right = await made([{ unit: 'upper', against: 1, from: 250, width: 100, steps: [food, doors] }, { unit: 'upper', against: 2, from: 40, width: 60, steps: [doors] }]);
  assert.equal(right.said.ok, true, JSON.stringify(right.said));
  assert.deepEqual(swings(await right.view(1)).map(f => f.hinges), ['left']);
});
test('a cabinet hung round the corner later turns the door already there, and leaves every other as it was', async () => {
  const { said, apply, view } = await made([corner(100, [doors]), { unit: 'upper', against: 2, from: 100, width: 80, steps: [doors] }]);
  assert.equal(swings(await view(1)).length, 2, JSON.stringify(said));
  const before = JSON.stringify(swings(await view(2)));
  const added = await apply({ do: 'add', kitchen: beside() });
  assert.equal(added.ok, true, JSON.stringify(added));
  assert.deepEqual(swings(await view(1)).map(f => f.hinges), ['right']);
  assert.equal(JSON.stringify(swings(await view(2))), before);
});
test('a door hung against the corner on purpose, in the way of its shelves, is refused with the way out', async () => {
  const { said } = await made([corner(80, [food, doors, { do: 'door-leaves', door: '0.0', leaves: 1 }, { do: 'door-hang', side: 'left' }]), beside()]);
  assert.equal(said.ok, false);
  assert.match(said.problems[0].message, /row on the next wall.*40 cm.*door-hang.*right/);
});
test('the door in a corner is measured as it opens, not as wide as its cabinet', async () => {
  // 85 cm between the corner cabinet and the row opposite: a 60 cm door opens there, one as wide as the cabinet would not.
  const agent = practiceAgent(), said = await agent.call('start_design', { spec: { specVersion: 1, room: { width: 120, depth: 300, height: 255 },
    kitchen: [corner(100, [food, doors]), { unit: 'upper', against: 1, from: 0, width: 80, steps: [doors] }] } });
  assert.equal(said.ok, true, JSON.stringify(said));
  const seen = await agent.call('view_design', { design: said.design, piece: 1 });
  assert.deepEqual(swings(seen).map(f => Math.round((f.across[1]! - f.across[0]!) * 10) / 10), [59.7]);
  assert.equal((seen.warnings ?? []).some((w: string) => /door cannot open/.test(w)), false, JSON.stringify(seen.warnings));
});
test('where the row leaves more than one door carries, or next to nothing, the refusal says what works, and it does', async () => {
  const pair = await made([corner(120, [doors]), beside()]);
  assert.equal(pair.said.ok, true, JSON.stringify(pair.said));
  assert.deepEqual(swings(await pair.view(1)).map(f => f.hinges), ['left', 'right'], 'two doors close what one cannot');
  // The door on the corner's side hangs on a post of its own, and a shelf as wide as the cabinet runs into it.
  const wide = await made([corner(120, [{ do: 'add-shelf', bay: 1 }, doors]), beside()]);
  assert.equal(wide.said.ok, false);
  assert.match(wide.said.problems[0].message, /leaves 80 cm.*more than one door \(60 cm\).*two bays/);
  const bays = [{ do: 'bays', count: 2 }, food, { ...food, bay: 2 }, doors], two = await made([corner(120, bays), beside()]);
  assert.equal(two.said.ok, true, JSON.stringify(two.said));
  assert.equal((await two.check()).ready, true);
  const sliver = await made([corner(90, bays), beside()]);
  assert.equal(sliver.said.ok, false);
  assert.match(sliver.said.problems[0].message, /leaves 5 cm.*one bay/);
});
