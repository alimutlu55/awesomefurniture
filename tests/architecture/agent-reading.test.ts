import assert from 'node:assert/strict';
import test from 'node:test';
import { createSceneDescriber } from '../../src/spec/application/describe-scene';
import { practiceAgent, practiceDesign, type PracticeDesign, practiceDocument } from '../helpers/practice-designs';
import { PLATFORM_STUDIO as S } from '../helpers/platform-catalog';

/** What view_design answers: the whole design in one exact text, short where a summary will do, and nothing said that is not so. */
async function opened(name: PracticeDesign) {
  const agent = practiceAgent(), kept = await agent.open(await practiceDocument(name));
  return { view: (args: object = {}) => agent.call('view_design', { design: kept.id, ...args }), today: createSceneDescriber({ studioCtx: S }).describeScene((await practiceDesign(name)).scene) };
}
const letters = (value: unknown) => JSON.stringify(value).length;
/** A piece's own value of one part of the dress, found as an agent finds it. */
const dressOf = (all: any, part: string, piece: number) => {
  const { pieces, ...rest } = all.dress[part].find((g: any) => g.pieces === 'all' || g.pieces.includes(piece));
  return 'value' in rest ? rest.value : rest;
};

test('the whole design in one answer is shorter than reading it piece by piece was, and has every piece with its inside', async () => {
  const { view, today } = await opened('good-u-kitchen'), all = await view({ part: 'all' });
  assert.equal(all.pieces.length, 24);
  assert.ok(letters(all) < 29224, `${letters(all)} letters`);
  assert.deepEqual(all.pieces.map((p: any) => p.inside.map((f: any) => f.what)), today.wardrobes.map((w, i) => all.pieces[i].fixture ? [] : w.sections.flatMap(s => s.fittings.map(f => f.kind))));
});
for (const name of ['good-u-kitchen', 'bedroom-wall'] as const) test(`${name}: every finish, handle, style and setting is in the one answer as each piece has it`, async () => {
  const { view, today } = await opened(name), all = await view({ part: 'all' });
  for (const [i, w] of today.wardrobes.entries()) for (const part of ['finishes', 'handle', 'metal', 'fronts', 'stand', 'drawerFronts', 'settings'] as const) {
    assert.deepEqual(dressOf(all, part, i + 1), JSON.parse(JSON.stringify(w[part])), `piece ${i + 1} ${part}`);
  }
});
test('the summary shows an empty cabinet as empty, and is no longer than the whole', async () => {
  const bad = await (await opened('u-kitchen')).view(), good = await (await opened('good-u-kitchen')).view();
  assert.deepEqual(bad.pieces.filter((p: any) => p.empty).map((p: any) => p.piece), [2, 13, 15, 16, 17, 19, 20, 21, 22]);
  assert.deepEqual(good.pieces.filter((p: any) => p.empty).map((p: any) => p.piece), [2]);
  assert.deepEqual([good.pieces[20].has, good.pieces[6].has], [{ shelf: 3 }, { drawer: 3 }]);
  assert.ok(good.walls.length === 4 && good.work.passage === 170);
  assert.ok(letters(good) < letters(await (await opened('good-u-kitchen')).view({ part: 'all' })) / 2);
});
test('one piece alone has everything of it: its inside in the numbers an action takes, and its dress whole', async () => {
  const { view, today } = await opened('good-u-kitchen'), piece = await view({ piece: 7 });
  assert.deepEqual(piece.inside.map((f: any) => [f.fitting, f.what, Math.round(f.from * 10) / 10]), today.wardrobes[6]!.sections[0]!.fittings.map((f, j) => [j + 1, f.kind, f.from]));
  assert.deepEqual([piece.dress.finishes, piece.dress.settings], [today.wardrobes[6]!.finishes, today.wardrobes[6]!.settings]);
  assert.equal(piece.boardThicknessMm, today.wardrobes[6]!.boardThicknessMm);
});
test('a door is only said to lack room where it does, by its own width', async () => {
  for (const name of ['good-u-kitchen', 'u-kitchen', 'l-kitchen', 'bedroom-wall'] as const) {
    const all = await (await opened(name)).view({ part: 'all' });
    for (const p of all.pieces) for (const w of p.warnings ?? []) assert.doesNotMatch(w, /hinged doors need 60 cm/);
  }
});
test('the 55 cm in front of a wardrobe stops a 60 cm door and not a 45 cm one', async () => {
  const warned = async (width: number) => {
    const agent = practiceAgent(), { design } = await agent.call('start_design', { spec: { specVersion: 1, room: { width: 300, depth: 115, height: 260 },
      wardrobes: [{ against: 1, from: 50, width, height: 220, depth: 60, steps: [{ do: 'doors', layout: 'bay' }] }] } });
    return ((await agent.call('view_design', { design, piece: 1 })).warnings ?? []).join();
  };
  assert.match(await warned(60), /55 cm in front: its 59\.8 cm door cannot open/);
  assert.equal(await warned(45), '');
});
test('an installation strip has no bays, and an opening with no door is given as a place a door can go', async () => {
  const good = await (await opened('good-u-kitchen')).view({ part: 'all' }), bad = await (await opened('u-kitchen')).view({ part: 'all' });
  assert.deepEqual([good.pieces[10].bays, good.pieces[10].noDoor], [undefined, undefined]);
  const open = [...good.pieces, ...bad.pieces].filter((p: any) => p.noDoor);
  for (const p of open) for (const d of p.noDoor) assert.ok(!p.fronts.some((f: any) => f.door?.startsWith(d.door + '.')) && d.across[1] > d.across[0] && d.up[1] > d.up[0]);
  const wardrobe = practiceAgent(), made = await wardrobe.call('start_design', { spec: { specVersion: 1, wardrobes: [{ width: 120 }] } });
  assert.deepEqual((await wardrobe.call('view_design', { design: made.design, piece: 1 })).noDoor.map((d: any) => d.door), ['0.0']);
});

test('one piece says what is round it by number, the size of each part, how far it can go, and its finishes by name', async () => {
  const { view } = await opened('u-kitchen'), base = await view({ piece: 2 });
  assert.deepEqual([base.around.left, base.around.right], [{ piece: 1, what: 'kitchen:corner', away: 0 }, { piece: 4, what: 'kitchen:cargo', away: 0 }]);
  assert.deepEqual(base.around.above.map((o: any) => [o.piece ?? o.opening, o.what, o.away]), [[3, 'sink', 3.8], [1, 'window', 9], [16, 'kitchen:upper', 56]]);
  // Its doors were asked for after the sink: they hang under the fixed front the sink came with.
  assert.deepEqual([base.fronts[0].width, base.fronts[0].height, base.leafCanBe.width], [49.7, 58.1, { most: 60 }]);
  assert.deepEqual(base.fronts.filter((f: any) => f.name).map((f: any) => [f.name, f.opens, f.width, f.height]), [['False front', 'fixed', 99.7, 19.3]]);
  assert.deepEqual(base.canBe.width, [15, 150]);
  assert.equal(base.colours[base.dress.finishes.fronts].hex, '#16402b');
  for (const f of (await view({ piece: 9 })).inside) assert.ok(f.heightCanBe[0] <= f.height && f.height <= f.heightCanBe[1], JSON.stringify(f));
  const slid = await (await opened('bedroom-wall')).view({ piece: 1 });
  assert.equal(slid.leafCanBe.opens, 'slide', 'a sliding leaf has limits of its own');
  assert.deepEqual(slid.around.front, { piece: 3, what: 'wardrobe', away: 5 });
});
test('a door and a window say what stands before them and beside them', async () => {
  const { room } = await (await opened('u-kitchen')).view({ part: 'room' }), [window] = room.walls.flatMap((w: any) => w.openings).filter((o: any) => o.kind === 'window');
  assert.deepEqual(window.around.before.map((o: any) => [o.piece, o.across]), [[3, [10, 90]], [16, [80, 100]]]);
  assert.equal(window.around.under[0].piece, 2);
});
