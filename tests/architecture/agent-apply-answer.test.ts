import assert from 'node:assert/strict';
import test from 'node:test';
import { practiceAgent, type PracticeDesign, practiceDocument } from '../helpers/practice-designs';

/** apply answers with what the change changed, on any piece and any wall, and nothing else. */
async function working(name: PracticeDesign) {
  const agent = practiceAgent(), kept = await agent.open(await practiceDocument(name));
  let revision = kept.revision;
  const apply = async (...actions: object[]) => {
    const answer = await agent.call('apply', { design: kept.id, revision, actions });
    assert.equal(answer.ok, true, JSON.stringify(answer));
    revision = answer.revision;
    return answer;
  };
  return { apply, view: (args: object) => agent.call('view_design', { design: kept.id, ...args }) };
}
const letters = (value: unknown) => JSON.stringify(value).length;
const numbers = (list: any[]) => list.map(p => p.piece);

test('a finish set on one cabinet answers with that cabinet and no wall, in a few lines', async () => {
  const { apply } = await working('good-u-kitchen'), { changed, ...rest } = await apply({ do: 'finish', piece: 10, part: 'fronts', decor: 'egger-u963-st9' });
  assert.deepEqual([numbers(changed.pieces), changed.walls, changed.gone, changed.work], [[10], undefined, undefined, undefined]);
  assert.equal(changed.pieces[0].dress.finishes.fronts, 'egger-u963-st9');
  assert.deepEqual(Object.keys(rest).slice(0, 3), ['ok', 'design', 'revision']);
  assert.ok(letters(changed) < 1500, `${letters(changed)} letters`);
});
test('a cabinet taken out answers with what is gone, the new numbers after it, and the stretch now free', async () => {
  const { apply } = await working('good-u-kitchen'), { changed } = await apply({ do: 'remove', piece: 21 });
  assert.deepEqual(changed.gone, [21]);
  assert.deepEqual(changed.renumbered, [{ was: 22, now: 21 }, { was: 23, now: 22 }, { was: 24, now: 23 }]);
  assert.deepEqual(changed.walls.map((w: any) => [w.wall, w.freeAtWallCabinets.map((f: any) => [f.from, f.to])]), [[2, [[200, 260]]]]);
  assert.deepEqual(changed.pieces.map((p: any) => [p.piece, Object.keys(p).slice(2), Object.keys(p.openEnds)]), [[20, ['openEnds'], ['right']], [21, ['openEnds'], ['left']]],
    'its two neighbours show the side it stood against; the others are as they were');
});
test('a cabinet added answers with it by its number, whole, and its wall', async () => {
  const { apply } = await working('u-kitchen'), { changed } = await apply({ do: 'add', kitchen: { unit: 'upper', against: 3, from: 67, width: 38 } });
  const hung = changed.pieces.at(-1);
  assert.deepEqual([numbers(changed.pieces), hung.against, hung.from], [[10, 11, 23], 3, 67], 'the tall cabinets at both ends have less room in front of them');
  assert.deepEqual(changed.pieces[0], { piece: 10, kind: 'kitchen:larder', roomInFront: 9 });
  assert.ok(hung.dress.finishes && hung.open.length === 1);
  assert.deepEqual(changed.walls.map((w: any) => w.wall), [3]);
});
test('a move that changes another piece brings that piece too', async () => {
  const { apply } = await working('good-u-kitchen'), { changed } = await apply({ do: 'remove', piece: 4 });
  assert.ok(numbers(changed.pieces).length >= 1, 'the corner cabinet next to it opens differently now');
  const { changed: undone } = await apply({ do: 'undo' });
  assert.ok(numbers(undone.pieces).includes(4), 'undone, it is back');
  assert.deepEqual(undone.renumbered?.at(-1), { was: 23, now: 24 });
});
test('every number that differs in the whole text is in the answer: what it leaves out is as it was', async () => {
  const { apply, view } = await working('good-u-kitchen'), before = await view({ part: 'all' });
  const { changed } = await apply({ do: 'resize', piece: 9, width: 50 }, { do: 'finish', piece: 23, part: 'carcass', decor: 'egger-u963-st9' });
  const after = await view({ part: 'all' }), said = new Set(numbers(changed.pieces));
  for (const p of after.pieces) if (JSON.stringify(p) !== JSON.stringify(before.pieces[p.piece - 1])) assert.ok(said.has(p.piece), `piece ${p.piece} changed and is not in the answer`);
  assert.ok(said.has(23));
  for (const [i, w] of after.walls.entries()) if (JSON.stringify(w) !== JSON.stringify(before.walls[i])) assert.ok(changed.walls.some((q: any) => q.wall === w.wall), `wall ${w.wall}`);
});
test('the room changed answers with the room', async () => {
  const { apply } = await working('bedroom-wall'), { changed } = await apply({ do: 'add', furnishing: { kind: 'rug' } });
  assert.equal(changed.room.furnishings.at(-1).kind, 'rug');
  assert.equal(changed.pieces, undefined);
});
