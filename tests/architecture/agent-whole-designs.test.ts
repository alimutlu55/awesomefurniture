import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { practiceAgent } from '../helpers/practice-designs';

/** Whole designs written in one call come back with nothing to mend: a kitchen on two walls, a wardrobe wall to wall. */
const whole = (name: string) => JSON.parse(readFileSync(new URL(`../fixtures/practice/${name}.json`, import.meta.url), 'utf8'));

test('a whole kitchen in one call comes back with nothing to mend, every cabinet filled and no part overloaded', async () => {
  const agent = practiceAgent(), said = await agent.call('start_design', whole('whole-kitchen'));
  assert.equal(said.ok, true, JSON.stringify(said));
  const seen = await agent.call('view_design', { design: said.design }), check = await agent.call('check', { design: said.design });
  assert.equal(seen.review, undefined, JSON.stringify(seen.review));
  assert.equal(seen.pieces.some((p: { warnings?: string[] }) => p.warnings), false);
  assert.deepEqual(seen.pieces.filter((p: { empty?: boolean }) => p.empty).length, 1, 'only the one under the sink');
  assert.equal(check.ready, true);
  assert.deepEqual(check.findings.filter((f: { title: string }) => /1\d\d% of its limit/.test(f.title)), []);
});
test('a wardrobe is one call too: wall to wall and to the ceiling, its doors in two rows, with room for all it is asked to hold', async () => {
  const agent = practiceAgent(), asked = whole('whole-wardrobe');
  const said = await agent.call('start_design', asked), [piece] = said.pieces, room = asked.spec.room, wanted = { long: 8, short: 30, folded: 30, shoes: 10, small: 10 };
  assert.equal(said.ok, true, JSON.stringify(said));
  assert.ok(piece.to - piece.from >= room.width - 1 && piece.top >= room.height - 6, `${piece.to - piece.from} by ${piece.top} in ${room.width} by ${room.height}`);
  for (const [key, n] of Object.entries<number>(wanted)) assert.ok(piece.roomFor[key] >= n, `${key}: ${piece.roomFor[key]} of ${n}`);
  assert.equal(piece.notCounted, undefined, JSON.stringify(piece.notCounted)); assert.equal(said.review, undefined, JSON.stringify(said.review));
  const seen = await agent.call('view_design', { design: said.design, piece: 1 });
  assert.equal(seen.noDoor, undefined, JSON.stringify(seen.noDoor));
  assert.equal((await agent.call('check', { design: said.design })).ready, true);
});
