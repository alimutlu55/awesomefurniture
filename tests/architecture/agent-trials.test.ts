import assert from 'node:assert/strict';
import test from 'node:test';
import { practiceAgent } from '../helpers/practice-designs';

/**
 * What three agents ran into on 2026-12-22, given an L kitchen, a U kitchen and a bedroom and nothing else: each case is
 * theirs, cut to what it turned on. An answer that sent them round again was wrong, silent, or did not say where.
 */
const room = { width: 380, depth: 320, height: 260 };
const start = async (spec: Record<string, unknown>) => { const agent = practiceAgent(); return { agent, made: await agent.call('start_design', { spec: { specVersion: 1, room, ...spec } }) }; };
const upper = (against: number, from: number, width: number, ...steps: unknown[]) => ({ unit: 'upper', against, from, width, height: 104, steps: [{ do: 'fill', bay: 1, purpose: 'dishes' }, { do: 'doors', layout: 'bay' }, ...steps] });

test('the wall beside a corner wall cabinet is free: one wide enough to turn the corner needs its strip there, not its door’s swing', async () => {
  const { made } = await start({ kitchen: [
    { unit: 'corner', against: 4, from: 210, width: 110 }, { unit: 'drawers', against: 1, from: 63, width: 37 }, { unit: 'base', against: 1, from: 100, width: 60 },
    { unit: 'upper', against: 4, from: 210, width: 110, height: 104 }, { unit: 'upper', against: 1, from: 100, width: 60, height: 104 }] });
  assert.equal(made.ok, true, JSON.stringify(made.problems));
  const free = made.review.found.filter((f: any) => f.rule === 'free-wall' && f.wall === 1 && /over/.test(f.says));
  assert.equal(free.length, 1, JSON.stringify(made.review.found));
  assert.match(free[0].says, /over the row from 40 to 100/);
});

test('a corner cabinet’s door is measured where it opens, not against what stands further along the row beside it', async () => {
  const { agent, made } = await start({ kitchen: [
    { unit: 'corner', against: 4, from: 210, width: 110 }, { unit: 'drawers', against: 1, from: 63, width: 37 }, { unit: 'dishwasher', against: 1, from: 100, width: 60 }] });
  assert.equal(made.ok, true, JSON.stringify(made.problems));
  const corner = await agent.call('view_design', { design: made.design, piece: 1 });
  assert.ok(corner.roomInFront === undefined || corner.roomInFront > 200, 'the room is open in front of it');
  assert.deepEqual((corner.warnings ?? []).filter((w: string) => /cannot open/.test(w)), []);
});

test('a door hung by name on the side away from the corner is built as it is with no side named', async () => {
  const row = (...steps: unknown[]) => start({ kitchen: [upper(1, 285, 95, ...steps), upper(2, 40, 70)] });
  const named = (await row({ do: 'door-hang', side: 'left' })).made, plain = (await row()).made;
  assert.equal(plain.ok, true, JSON.stringify(plain.problems)); assert.equal(named.ok, true, JSON.stringify(named.problems));
});

test('a piece that would not work is named where it was asked for, with what is in its way', async () => {
  const wrong = (await start({ kitchen: [upper(1, 285, 95, { do: 'door-hang', side: 'right' }), upper(2, 40, 70)] })).made;
  assert.equal(wrong.ok, false);
  assert.deepEqual([wrong.problems[0].path, /door-hang left/.test(wrong.problems[0].message)], ['kitchen[0]', true], JSON.stringify(wrong.problems));
  // A cabinet with a pull-out behind the row that turns there: nobody reaches it, whatever its size.
  const shut = (await start({ kitchen: [{ unit: 'base', against: 1, from: 100, width: 60 }, { unit: 'base', against: 1, from: 335, width: 45, steps: [{ do: 'fill', bay: 1, purpose: 'cleaning' }] }, { unit: 'base', against: 2, from: 65, width: 55 }] })).made;
  assert.equal(shut.ok, false);
  assert.equal(shut.problems[0].path, 'kitchen[1]'); assert.match(shut.problems[0].message, /The row on the next wall stands in front of all of it/);
});

test('door-hang is never answered with nothing: a door turned for the corner turns with the rest, a pair says it has no side', async () => {
  const { agent, made } = await start({ kitchen: [upper(1, 285, 95), upper(2, 40, 70)] });
  assert.equal(made.ok, true, JSON.stringify(made.problems));
  const hang = (piece: number, side: string) => agent.call('apply', { design: made.design, revision: 1, actions: [{ do: 'door-hang', piece, side }] });
  const intoCorner = await hang(1, 'right');
  assert.equal(intoCorner.ok, false, JSON.stringify(intoCorner.changed)); assert.match(intoCorner.problems[0].message, /door-hang left/);
  const pair = await hang(2, 'left');
  assert.match(JSON.stringify(pair.changed), /Its doors hang in pairs/);
});

test('a door that meets something says how far it opens first', async () => {
  const { agent, made } = await start({ kitchen: [{ unit: 'upper', against: 1, from: 0, width: 50, steps: [{ do: 'fill', bay: 1, purpose: 'dishes' }, { do: 'doors', layout: 'bay' }, { do: 'door-hang', side: 'left' }] }] });
  const said = (await agent.call('check', { design: made.design })).findings.filter((f: any) => /door/.test(f.title) && /meets/.test(f.title));
  assert.equal(said.length, 1); assert.match(said[0].title, /door opens \d+° of \d+°, then meets wall/);
  const [opens, full] = said[0].title.match(/\d+(?=°)/g).map(Number);
  assert.ok(opens >= 85 && full === 90, said[0].title);
  // A third of one kitchen's calls went on a door that opened 97 degrees: a door by a wall is stopped square now, and nothing is
  // said of it. This one's handle meets the wall just before that: still open enough to use, and what it lacks is said, 4 cm.
  assert.equal(said[0].severity, 'advice'); assert.match(said[0].why, /open enough to use; a filler at least 40 mm wide/);
});
test('a door that stops short of square is a warning still', async () => {
  const { agent, made } = await start({ kitchen: [{ unit: 'upper', against: 2, from: 0, width: 100, steps: [{ do: 'fill', bay: 1, purpose: 'dishes' }, { do: 'doors', layout: 'bay' }] }, { unit: 'upper', against: 1, from: 260, width: 50 }] });
  assert.equal(made.ok, true, JSON.stringify(made.problems));
  const short = (await agent.call('check', { design: made.design })).findings.filter((f: any) => /door opens/.test(f.title) && Number(f.title.match(/\d+(?=°)/)[0]) < 80);
  assert.ok(short.length); assert.ok(short.every((f: any) => f.severity === 'warning'), JSON.stringify(short));
});

test('a finish asked of a hob or a sink says it has none; one asked of what is so already is no refusal', async () => {
  const bad = (await start({ kitchen: [{ unit: 'base', against: 1, from: 100, width: 60 }, { unit: 'hob-top', steps: [{ do: 'finish', part: 'fronts', decor: 'egger-w1100-st9' }] }] })).made;
  assert.equal(bad.ok, false); assert.equal(bad.problems.length, 1, JSON.stringify(bad.problems)); assert.match(bad.problems[0].message, /has no finish of its own/);
  const { agent, made } = await start({ wardrobes: [{ against: 1, from: 0, width: 100, steps: [{ do: 'add-fitting', bay: 1, kind: 'seasonal' }] }] });
  assert.equal(made.ok, true, JSON.stringify(made.problems));
  const keeps = (await agent.call('view_design', { design: made.design, piece: 1 })).inside[0].keeps;
  const same = await agent.call('apply', { design: made.design, revision: 1, actions: [{ do: 'change-fitting', piece: 1, bay: 1, fitting: 1, purpose: keeps }, { do: 'finish', piece: 1, part: 'fronts', decor: 'egger-u702-st9' }] });
  assert.equal(same.ok, true, JSON.stringify(same.problems));
});

test('a board that cannot move says what holds it', async () => {
  const { agent, made } = await start({ room: { width: 420, depth: 360, height: 265 }, wardrobes: [{ against: 3, from: 0, width: 100, height: 265, steps: [{ do: 'place-shelf', bay: 1, at: 213 }, { do: 'add-fitting', bay: 1, kind: 'seasonal' }, { do: 'add-fitting', bay: 1, kind: 'seasonal' }] }] });
  assert.equal(made.ok, true, JSON.stringify(made.problems));
  const v = await agent.call('view_design', { design: made.design, piece: 1 }), above = v.inside.find((f: any) => f.up[0] > 220);
  assert.ok(above, JSON.stringify(v.inside));
  const held = await agent.call('apply', { design: made.design, revision: 1, actions: [{ do: 'move-board', piece: 1, board: 1, to: 219 }] });
  assert.equal(held.ok, false, JSON.stringify(held.changed)); assert.match(held.problems[0].message, new RegExp(`fitting ${above.fitting}\\b.*above`), held.problems[0].message);
});

test('a wall that ends short of its corner says which door keeps the rest', async () => {
  const { made } = await start({ room: { width: 420, depth: 360, height: 265, openings: [{ kind: 'door', wall: 4, from: 10, width: 80 }] }, wardrobes: [{ against: 3, from: 0, width: 420, depth: 60 }] });
  assert.equal(made.ok, false);
  assert.match(made.problems[0].message, /The door on wall 4 is in the way/); assert.match(made.problems[0].message, /from 0 to 3\d\d/);
});

test('doors asked of a cabinet its drawers close is no refusal: it is closed; of an open one they are hung', async () => {
  const both = (purpose: string) => [{ do: 'fill', bay: 1, purpose }, { do: 'doors', layout: 'bay' }];
  const { made } = await start({ kitchen: [{ unit: 'base', against: 1, from: 0, width: 60, steps: both('utensils') }, { unit: 'base', against: 1, from: 60, width: 60, steps: [{ do: 'doors', layout: 'bay' }] }] });
  assert.equal(made.ok, true, JSON.stringify(made.problems));
  assert.equal(JSON.stringify(made).includes('noDoor'), false);
});

test('a wardrobe filled by hand says what it has room for, as one planned for counts does', async () => {
  const { agent, made } = await start({ wardrobes: [{ against: 1, from: 0, width: 200, steps: [{ do: 'bays', count: 2 }, { do: 'add-fitting', bay: 1, kind: 'long' }, { do: 'add-fitting', bay: 2, kind: 'shoe' }] }] });
  assert.equal(made.ok, true, JSON.stringify(made.problems));
  const { roomFor } = await agent.call('view_design', { design: made.design, piece: 1 });
  assert.ok(roomFor?.long > 0 && roomFor?.shoes > 0, JSON.stringify(roomFor));
});

test('the guide: the spec without the lists the catalog gives, what doors reach on a wardrobe, and what no review means', async () => {
  const agent = practiceAgent(), spec = await agent.text('guide', { topic: 'spec' }), design = await agent.text('guide', { topic: 'design' });
  assert.ok(spec.length < 55_000, `${spec.length} letters`);
  assert.match(spec, /catalog \{"topic": "rooms"\}/); assert.match(spec, /catalog \{"topic": "sets"\}/);
  assert.match(design, /hinged leaf is at most 240 high/); assert.match(design, /Sliding doors: 300 across, 260 high/);
  assert.match(design, /`review`.*none in an answer means none was found/s);
});

test('wall left free in a corner between two hung rows is for the cabinet beside it: one of its own there could not open', async () => {
  const row = (spec: object[]) => start({ room: { width: 290, depth: 340, height: 255 }, kitchen: [{ unit: 'base', against: 1, from: 63, width: 60 }, { unit: 'corner', against: 4, from: 230, width: 110 }, { unit: 'base', against: 4, from: 170, width: 60 }, ...spec] });
  const free = (made: any, wall: number) => (made.review?.found ?? []).filter((f: any) => f.rule === 'free-wall' && f.wall === wall && /over the row/.test(f.says));
  const { made } = await row([upper(1, 40, 55), upper(4, 230, 60)]);
  assert.equal(made.ok, true, JSON.stringify(made.problems));
  assert.match(free(made, 1)[0].fix, /^Run the wall cabinet beside it on to 0, so that it turns the corner/, JSON.stringify(made.review));
  // As it says, and as the old advice said.
  const turned = (await row([upper(1, 0, 95), upper(4, 230, 60)])).made;
  assert.equal(turned.ok, true, JSON.stringify(turned.problems));
  assert.deepEqual([...free(turned, 1), ...free(turned, 4)].filter((f: any) => / 0 to | to 340/.test(f.says)), []);
  const alone = await row([upper(1, 0, 40), upper(1, 40, 55), upper(4, 230, 60)]), said = (await alone.agent.call('check', { design: alone.made.design })).findings;
  assert.ok(said.some((f: any) => f.severity === 'warning' && Number(/door opens (\d+)°/.exec(f.title)?.[1] ?? 90) < 45), JSON.stringify(said));
  // Nothing hangs on the next wall: a cabinet of its own does.
  assert.match(free((await row([upper(4, 230, 60)])).made, 4)[0].fix, /^Hang wall cabinets there/);
});

test('a finish the back does not take is refused with the one it does, in the same colour', async () => {
  const { agent, made } = await start({ wardrobes: [{ against: 1, from: 0, width: 100 }] }), finish = (decor: string) => agent.call('apply', { design: made.design, revision: 1, actions: [{ do: 'finish', piece: 1, part: 'backing', decor }] });
  const said = (await finish('egger-u702-st9')).problems[0], named = /`(egger-u702-[\w-]+)`/.exec(said.message)?.[1];
  assert.equal(said.path, 'actions[0]'); assert.ok(named, said.message); assert.equal((await finish(named)).ok, true);
});
test('how wide a leaf may be is said where its number is chosen', async () => {
  const { agent, made } = await start({ kitchen: [upper(1, 0, 80)] }), can = await agent.call('actions', { design: made.design, piece: 1, door: '0.0' });
  assert.match(can.actions.find((a: any) => a.do === 'door-leaves').fields.leaves.what, /at most 60 cm wide/);
});
