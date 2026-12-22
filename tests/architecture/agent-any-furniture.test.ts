import assert from 'node:assert/strict';
import test from 'node:test';
import { practiceAgent } from '../helpers/practice-designs';

/**
 * What agents met designing furniture the guide never names (a hall with a bench, a library round a door with a desk), and
 * a kitchen, by the guide alone: a piece is built at the size asked for, stands where it is asked to at its own height, and
 * a refusal names what is in the way and what would do.
 */
const HALL = { width: 280, depth: 170, height: 250 }, STUDY = { width: 400, depth: 310, height: 270, openings: [{ kind: 'door', wall: 1, width: 80, from: 160 }] };
async function start(spec: object) { const agent = practiceAgent(); return { agent, made: await agent.call('start_design', { spec: { specVersion: 1, ...spec } }) }; }
const why = async (spec: object): Promise<string> => { const { made } = await start(spec); assert.equal(made.ok, false, 'refused'); return made.problems.map((p: { message: string }) => p.message).join(' '); };

test('a storage piece asked for at its own width is laid out at that width, so it can be built', async () => {
  for (const [piece, width] of [['desk', 120], ['desk', 160], ['desk', 200], ['storage-bench', 105], ['sideboard', 200]] as const) {
    const { agent, made } = await start({ room: { width: 500, depth: 400, height: 260 }, storage: [{ piece, against: 1, from: 50, width }] });
    assert.equal(made.ok, true, JSON.stringify(made.problems));
    const checked = await agent.call('check', { design: made.design });
    assert.equal(checked.counts.blocking, 0, `${piece} ${width}: ${checked.findings.map((f: { title: string }) => f.title).join('; ')}`);
    assert.ok(!made.pieces[0].empty, `${piece} ${width} keeps what it holds`);
  }
});

test('a storage piece whose inside does not go in the width asked for is refused with the reason and the nearest width it does', async () => {
  const room = { width: 500, depth: 400, height: 260 };
  for (const [piece, width, reason] of [['drinks-cabinet', 125, /at most 60 cm wide/], ['dressing-hanging', 90, /too narrow/]] as const) {
    const said = await why({ room, storage: [{ piece, against: 1, from: 50, width }] });
    assert.match(said, reason); assert.match(said, /"empty": true/);
    const nearest = Number(/Nearest width it goes in: ([\d.]+)/.exec(said)?.[1]);
    const { agent, made } = await start({ room, storage: [{ piece, against: 1, from: 50, width: nearest }] });
    assert.equal(made.ok, true, `${piece} ${nearest}: ${JSON.stringify(made.problems)}`);
    assert.equal((await agent.call('check', { design: made.design })).counts.blocking, 0, `${piece} ${nearest}`);
    assert.equal((await start({ room, storage: [{ piece, against: 1, from: 50, width, empty: true }] })).made.ok, true, 'its empty carcass goes at any width');
  }
});

// Put in by hand: a bookcase that comes with its shelves is set out so that they carry.
test('a shelf that spans too far, by a little or a lot, is mended by the action the check gives', async () => {
  for (const width of [95, 120]) {
    const { agent, made } = await start({ room: { width: 500, depth: 400, height: 260 }, storage: [{ piece: 'bookcase', empty: true, against: 1, from: 50, width, steps: [{ do: 'place-shelf', bay: 1, at: 80 }] }] });
    const checked = await agent.call('check', { design: made.design }), found = checked.findings.find((f: { severity: string }) => f.severity === 'blocking');
    assert.deepEqual(found.apply, [{ fix: 'Split the bay', actions: [{ do: 'split-bay', piece: 1, bay: 1 }] }], JSON.stringify(found));
    if (width === 95) assert.match(found.why, /Use 25 mm board/);
    const after = await agent.call('apply', { design: made.design, revision: made.revision, actions: found.apply[0].actions });
    assert.equal(after.ok, true, JSON.stringify(after.problems));
    assert.equal((await agent.call('check', { design: made.design })).counts.blocking, 0);
  }
});

test('a piece that hangs is tried where it hangs, not on the floor under it', async () => {
  const bookcase = (from: number) => ({ piece: 'bookcase', empty: true, against: 1, from, width: 153, height: 265, depth: 40 });
  const over = (from: number, more: object) => ({ piece: 'wall-cupboard', empty: true, against: 1, from, width: 90, height: 60, depth: 40, ...more });
  const { made } = await start({ room: STUDY, storage: [bookcase(0), bookcase(247), over(155, { bottom: 206 })] });
  assert.equal(made.ok, true, JSON.stringify(made.problems));
  const hung = made.walls[0].wallRow.find((p: { piece: number }) => p.piece === 3);
  assert.deepEqual([hung.from, hung.to, hung.bottom], [155, 245, 206]);
  // At its own height it is in front of the door: that is what is said, not that it stands on the floor.
  assert.match(await why({ room: STUDY, storage: [over(155, {})] }), /The door is there, from 160 to 240/);
});

test('a refusal names a fixture that is in the way', async () => {
  const said = await why({ room: { ...HALL, fixtures: [{ kind: 'coat-hooks', wall: 1, at: 57.5, type: 'rail', width: 105 }] }, wardrobes: [{ against: 1, from: 105, width: 100, height: 240, depth: 35 }] });
  assert.match(said, /The coat hooks are in the way, from 5 to 110 on wall 1/); assert.match(said, /Free on wall 1 at its height: from 110 to 280/);
});

test('what stands in the room is told along its wall, and the wall there is not free', async () => {
  const { made } = await start({ room: { width: 400, depth: 300, height: 250, fixtures: [{ kind: 'coat-hooks', wall: 1, at: 100, type: 'rail', width: 80 }], furnishings: [{ kind: 'bed', wall: 2, at: 150 }] } });
  assert.equal(made.ok, true, JSON.stringify(made.problems));
  const [one, two] = made.walls, [hooks] = one.standing, [bed] = two.standing;
  assert.deepEqual([hooks.what, hooks.from, hooks.to], ['coat hooks', 60, 140]);
  assert.deepEqual(one.freeAtWallCabinets.map((f: { from: number; to: number }) => [f.from, f.to]), [[0, 60], [140, 400]]);
  assert.match(bed.what, /bed/); assert.ok(!two.freeAtFloor.some((f: { from: number; to: number }) => f.from < 150 && f.to > 150), JSON.stringify(two.freeAtFloor));
  assert.equal(made.walls[2].standing, undefined, 'said only where something stands');
});

test('a piece too high for the room is refused for its height', async () => {
  assert.match(await why({ room: HALL, storage: [{ piece: 'bookcase', empty: true, against: 1, from: 0, width: 100, height: 260 }] }), /260 cm high.*the room is 250/);
});

test('a door on the next wall says how deep a piece may stand beside it, and that depth stands', async () => {
  const room = { ...HALL, openings: [{ kind: 'door', wall: 4, width: 90, from: 40 }] }, piece = (depth: number) => ({ against: 1, from: 0, width: 100, height: 200, depth });
  const said = await why({ room, wardrobes: [piece(45)] }), most = Number(/at most ([\d.]+) cm deep/.exec(said)?.[1]);
  assert.match(said, /The door on wall 4 is in the way/); assert.ok(most > 30 && most < 45, said);
  assert.equal((await start({ room, wardrobes: [piece(most)] })).made.ok, true);
});

test('two rows run into one corner: the refusal names each that is in the way, and where the one whose door is stopped would end', async () => {
  const room = { width: 380, depth: 320, height: 260 }, row = [{ unit: 'oven-under', against: 1, from: 260, width: 60 }, { unit: 'base', against: 1, from: 320, width: 60 }];
  const at = (from: number) => ({ room, kitchen: [...row, { unit: 'drawers', against: 2, from, width: 60 }] });
  assert.match(await why(at(63)), /The oven unit of this change is in the way, from 260 to 320 on wall 1: to open beside this one it has to end at 31\d(\.\d)? there\./);
  const both = await why(at(58));
  assert.match(both, /oven unit of this change.*from 260 to 320 on wall 1/); assert.match(both, /base cabinet of this change.*from 320 to 380 on wall 1/);
});

test('an action says of a part, by the names it takes, what it can be done to', async () => {
  const { agent, made } = await start({ room: HALL, wardrobes: [{ against: 1, from: 0, width: 80, steps: [{ do: 'place-fitting', bay: 1, kind: 'shoe', from: 0, height: 24 }] }] });
  const can = await agent.call('actions', { design: made.design, piece: 1, bay: 1, fitting: 1 }), change = can.actions.find((a: { do: string }) => a.do === 'change-fitting');
  assert.equal(change.fields.tiers, undefined, 'a shoe rack has no tiers to set');
  const finish = (await agent.call('actions', { design: made.design, piece: 1 })).actions.find((a: { do: string }) => a.do === 'finish');
  assert.match(finish.does, /backing/);
  const none = await why({ room: HALL, kitchen: [{ unit: 'base', against: 1, from: 0, width: 80 }, { unit: 'hob-top', against: 1, from: 12, width: 56, steps: [{ do: 'finish', part: 'worktop', decor: 'egger-w1100-st9' }] }] });
  assert.match(none, /no finish of its own: leave out this step/);
});
