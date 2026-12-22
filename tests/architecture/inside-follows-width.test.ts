import assert from 'node:assert/strict';
import test from 'node:test';
import { practiceAgent } from '../helpers/practice-designs';

/**
 * What is inside a piece goes with its sides when the piece or a bay is made wider or narrower: a shelf that reached the
 * side reaches it still. On 2026-12-22 a wardrobe made as wide as its wall kept eighteen shelves and rails 3 cm short of
 * the side, and a wall cabinet with shelves could not be made narrower at all.
 */
const room = { width: 300, depth: 360, height: 262 }, want = { long: 8, short: 30, folded: 30, shoes: 12, small: 10 };
const upper = { room, kitchen: [{ unit: 'upper', against: 1, from: 0, width: 70, steps: [{ do: 'fill', bay: 1, purpose: 'dishes' }] }] };
const wardrobe = (width: number, ...steps: object[]) => ({ room, wardrobes: [{ against: 1, from: 0, width, height: 260, for: want, steps }] });
type Part = { kind?: string; what?: string; across: [number, number]; up: [number, number] };

/** The shelf boards and fittings that end in the open: neither at a side of their bay nor at an upright. */
const inTheOpen = (piece: { bays: [number, number][]; boards: Part[]; inside?: Part[] }) => {
  const edges = [...piece.bays.flat(), ...piece.boards.filter(b => b.kind === 'partition').flatMap(b => b.across)], held = (x: number) => edges.some(e => Math.abs(e - x) < .8);
  return [...piece.boards.filter(b => b.kind === 'shelf'), ...piece.inside ?? []].filter(p => !held(p.across[0]) || !held(p.across[1])).map(p => `${p.what ?? p.kind} ${p.across}`);
};
async function changed(spec: object, action: object) {
  const agent = practiceAgent(), made = await agent.start({ specVersion: 1, ...spec });
  assert.equal(made.ok, true, JSON.stringify(made.problems));
  const view = () => agent.call('view_design', { design: made.design, piece: 1 }), before = await view();
  assert.deepEqual(inTheOpen(before), [], 'nothing stood in the open before');
  const done = await agent.call('apply', { design: made.design, revision: made.revision, actions: [{ piece: 1, ...action }] });
  assert.equal(done.ok, true, JSON.stringify(done.problems));
  return { before, after: await view(), ready: (await agent.call('check', { design: made.design })).ready };
}

for (const width of [80, 60]) {
  test(`the shelves of a 70 cm wall cabinet made ${width} reach both sides`, async () => {
    const { before, after, ready } = await changed(upper, { do: 'resize', width });
    assert.equal(after.to - after.from, width);
    assert.equal(after.boards.length, before.boards.length); assert.deepEqual(inTheOpen(after), []);
    assert.equal(ready, true);
  });
}
test('a shelf made too long for its board is said, not left short', async () => {
  const { after, ready } = await changed(upper, { do: 'resize', width: 90 });
  assert.deepEqual(inTheOpen(after), []); assert.equal(ready, false);
});
test('everything in a planned wardrobe reaches its sides once it is as wide as its wall', async () => {
  const { before, after, ready } = await changed(wardrobe(278), { do: 'fit-to-wall' });
  assert.equal(after.to - after.from, 290, 'the wall, less a filler strip at each end');
  assert.equal(after.inside.length, before.inside.length); assert.deepEqual(inTheOpen(after), []);
  assert.equal(ready, true);
});
test('a wardrobe with split bays and doors in two rows is made narrower with all that is in it', async () => {
  const { before, after, ready } = await changed(wardrobe(300, { do: 'doors', layout: 'rows' }), { do: 'resize', width: 290 });
  assert.equal(after.inside.length, before.inside.length); assert.deepEqual(inTheOpen(after), []);
  assert.equal(ready, true);
});
test('one bay made wider takes its shelves along, and so do the bays that give way', async () => {
  const { before, after } = await changed(wardrobe(300), { do: 'bay-width', bay: 1, width: 80 });
  assert.equal(Math.round(after.bays[0][1] - after.bays[0][0]), 80);
  assert.equal(after.inside.length, before.inside.length); assert.deepEqual(inTheOpen(after), []);
});
