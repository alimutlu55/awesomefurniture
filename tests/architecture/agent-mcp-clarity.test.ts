import { test } from 'node:test';
import { existsSync } from 'node:fs';
import assert from 'node:assert/strict';
import { handleAgentMcp } from '../../src/app/agent-mcp';
import { AGENT_MCP_PATH } from '../../src/infrastructure/business/entry-serving';
import { memoryDesignStores } from '../../src/application/spec/agent-design-store';
import { studioContext } from '../../src/domain/catalog/studio-context';
import { AGENT_STEPS } from '../../src/application/spec/spec-steps';
import { ROOM_STEPS } from '../../src/application/spec/room-steps';
import { fixAsActions } from '../../src/application/spec/fix-actions';
import { STUDIO_TEMPLATES } from '../../src/domain/studio/studio-templates';
import type { BoardDecorSKU } from '../../src/domain/materials/decor-types';
import { FURNIDRAW_BUSINESS } from './furnidraw-business';

/**
 * What an agent is told at `/mcp`, checked as an agent meets it: every answer says what was built, not what was asked;
 * a range an action offers is one the design takes; a refusal names what would fit; and the guide leaves nothing to
 * find out by trying. Each test is a thing an agent got wrong, or had to guess, working a design through the tools.
 */
const ORIGIN = 'https://furnidraw.com', env = { CREDITS_MODE: 'test' }, kept = memoryDesignStores();

async function answer(name: string, args: unknown) {
  const response = await handleAgentMcp(new Request(ORIGIN + AGENT_MCP_PATH, { method: 'POST',
    headers: { 'content-type': 'application/json', accept: 'application/json, text/event-stream' },
    body: JSON.stringify({ jsonrpc: '2.0', id: 7, method: 'tools/call', params: { name, arguments: args } }) }), env,
  { business: FURNIDRAW_BUSINESS, allowTest: true, designs: kept });
  const body = JSON.parse(await response.text());
  assert.ok(body.result, `${name}: ${JSON.stringify(body.error)}`);
  return { failed: body.result.isError as boolean, value: body.result.structuredContent as any, text: body.result.content?.[0]?.text as string };
}
async function ok(name: string, args: unknown) {
  const { failed, value } = await answer(name, args);
  assert.equal(failed, false, `${name}: ${JSON.stringify(value)}`);
  return value;
}
const ROOM = { width: 400, depth: 350, height: 250 };
const wardrobeIn = (wardrobe: Record<string, unknown>) => {
  const spec = { specVersion: 1, room: ROOM, wardrobes: [{ against: 1, from: 60, width: 150, ...wardrobe }] };
  // One planned by Auto design comes from a person's link: an assistant cannot ask for one (agent-own-planning.test.ts).
  return ok('start_design', wardrobe.for ? { from: `${ORIGIN}/editor#spec=${encodeURIComponent(JSON.stringify(spec))}` } : { spec });
};
const decors = () => studioContext(FURNIDRAW_BUSINESS.catalog).offered('materials').map(entry => entry.item as BoardDecorSKU & { id: string });
const frontDecor = (category: string) => decors().find(d => d.category === category && (d.allowedZones as readonly string[]).includes('fronts'))!.id;

test('start_design opens a ready-made room by the id the catalog lists, and an empty room by its shape', async () => {
  const rooms = (await ok('catalog', { topic: 'rooms' })).items as { id: string }[];
  assert.ok(rooms.length, 'the studio offers ready-made rooms');
  const made = await ok('start_design', { template: rooms.find(r => r.id === 'kitchen-corner')?.id ?? rooms[0]!.id });
  assert.ok(made.pieces.length > 0, 'a ready-made room comes with its furniture');
  const empty = await ok('start_design', { template: STUDIO_TEMPLATES[0].id });
  assert.equal(empty.pieces.length, 0);
  const refused = await answer('start_design', { template: 'no-such-room' });
  assert.equal(refused.failed, true);
  const said = refused.value.problems[0].message as string;
  assert.match(said, /"topic": ?"rooms"/, 'it points at the catalog\'s ready-made rooms');
  for (const shape of STUDIO_TEMPLATES) assert.ok(said.includes(`"${shape.id}"`), `it names the room shape ${shape.id}`);
});

test('a door style the fronts\' finish is not made in is said: as a warning, as what it is made as, and before it is chosen', async () => {
  const design = await wardrobeIn({ width: 200, for: { short: 20, folded: 20 } });
  const wood = frontDecor('wood_melamine'), plain = frontDecor('unicolor_matte');
  const styled = await ok('apply', { design: design.design, revision: design.revision, actions: [
    { do: 'finish', piece: 1, part: 'fronts', decor: wood }, { do: 'doors', piece: 1, layout: 'bay' }, { do: 'door-style', piece: 1, style: 'shaker' }] });
  assert.ok((styled.changed.pieces[0].warnings ?? []).some((w: string) => /shaker/i.test(w) && /slab/i.test(w)), JSON.stringify(styled.changed.pieces[0].warnings));
  const piece = await ok('view_design', { design: design.design, piece: 1 });
  assert.equal(piece.dress.fronts.style, 'shaker');
  assert.equal(piece.dress.fronts.madeAs, 'slab', 'the report says what the fronts are made as');
  const offered = await ok('actions', { design: design.design, piece: 1 });
  const style = offered.actions.find((a: any) => a.do === 'door-style').fields.style;
  assert.match(style.notes.shaker, /slab/i, 'the action says which styles this finish is not made in');
  assert.equal(style.notes.slab, undefined);
  const made = await ok('apply', { design: design.design, revision: styled.revision, actions: [{ do: 'finish', piece: 1, part: 'fronts', decor: plain }] });
  assert.ok(!(made.changed.pieces[0].warnings ?? []).some((w: string) => /shaker/i.test(w)), 'in a finish it is made in, nothing is said');
  assert.equal((await ok('view_design', { design: design.design, piece: 1 })).dress.fronts.madeAs, undefined);
});

test('a piece\'s height is offered, and refused, by the room it stands in', async () => {
  const design = await wardrobeIn({ height: 230 });
  const resize = (await ok('actions', { design: design.design, piece: 1 })).actions.find((a: any) => a.do === 'resize');
  assert.ok(resize.fields.height.max <= ROOM.height, `height is offered to ${resize.fields.height.max} in a ${ROOM.height} cm room`);
  const refused = await answer('apply', { design: design.design, revision: design.revision, actions: [{ do: 'resize', piece: 1, height: 270 }] });
  assert.equal(refused.failed, true);
  assert.equal(refused.value.problems[0].path, 'actions[0].height');
  assert.match(refused.value.problems[0].message, new RegExp(String(ROOM.height)), 'the refusal names the room\'s height');
});

test('actions counts fittings once per bay, and tells the spaces a door can go from the doors hung', async () => {
  const design = await wardrobeIn({ width: 200, for: { short: 20, folded: 20 } });
  const { inside } = await ok('actions', { design: design.design, piece: 1 });
  assert.equal(inside.fittings.length, inside.bays);
  assert.ok(inside.doorSpaces.length > 0);
  assert.deepEqual(inside.doors, [], 'a wardrobe starts open: no door hangs');
  const piece = await ok('view_design', { design: design.design, piece: 1 });
  assert.ok(piece.noDoor.length > 0 && !piece.fronts.some((f: any) => f.opens === 'side'), 'its openings are given as places a door can go');
  const hung = await ok('apply', { design: design.design, revision: design.revision, actions: [{ do: 'doors', piece: 1, layout: 'bay' }] });
  assert.ok(hung);
  assert.ok((await ok('actions', { design: design.design, piece: 1 })).inside.doors.length > 0);
  assert.ok((await ok('view_design', { design: design.design, piece: 1 })).fronts.some((f: any) => f.door === '0.0.0' && f.opens === 'side'));
});

test('the catalog says what each door style is, in its own words', async () => {
  const styles = ((await ok('catalog', { topic: 'door-styles' })).items as any[]).filter(item => item.type !== 'overlay');
  const said = new Map(styles.map(s => [s.id, s.description as string]));
  for (const [id, description] of said) assert.ok(description.length > 10, `${id} is described`);
  assert.notEqual(said.get('profiled'), said.get('slab'), 'a profiled edge is not described as a plain slab');
  assert.equal(new Set(said.values()).size, said.size, 'no two styles share a description');
});

test('the studio lists the editor previews, compatible finishes and selectable sizes for new fronts and pulls', async () => {
  const { design } = await wardrobeIn({ width: 100 });
  const { actions } = await ok('actions', { design, piece: 1 });
  const fields = (key: string) => actions.find((a: any) => a.do === key).fields;
  const board = (await ok('catalog', { topic: 'finishes', part: 'fronts', search: 'egger-u963-st9' })).items[0];
  for (const [topic, keys, choices] of [
    ['door-styles', ['slim', 'fluted', 'slatted', 'arched'], fields('door-style').style.values],
    ['handles', ['bridge', 'bow', 'tbar'], fields('handle').kind.values],
    ['handle-colours', ['satin_nickel', 'dark_bronze'], fields('handle').finish.values],
  ] as const) {
    const { items } = await ok('catalog', { topic });
    for (const key of keys) {
      const item = items.find((i: any) => i.id === key);
      assert.ok(item && choices.includes(key), key);
      if (topic === 'handle-colours') { assert.match(item.hex, /^#[0-9a-f]{6}$/i); continue; }
      if (topic === 'handles') assert.deepEqual(fields('handle').size.by.kind[key], item.sizes.map(String));
      else assert.ok(board.doorStyles.includes(key) && item.finishTypes.includes(board.type), key);
      assert.ok(item.picture?.startsWith(ORIGIN + '/'), key);
      assert.ok(existsSync('public' + new URL(item.picture).pathname), item.picture);
    }
  }
});

test('apply takes catalog handle sizes and round-trips the new styles through view_design and make', async () => {
  const { design, revision } = await wardrobeIn({ width: 100 });
  const changed = await ok('apply', { design, revision, actions: [
    { do: 'finish', piece: 1, part: 'fronts', decor: 'egger-u963-st9' }, { do: 'doors', piece: 1, layout: 'bay' },
    { do: 'door-style', piece: 1, style: 'fluted' }, { do: 'handle', piece: 1, kind: 'bridge', size: 192, finish: 'dark_bronze' }] });
  const piece = await ok('view_design', { design, piece: 1 });
  assert.equal(piece.dress.fronts.style, 'fluted');
  assert.equal(piece.dress.fronts.madeAs, undefined);
  assert.deepEqual(piece.dress.handle, { kind: 'bridge', size: 192, finish: 'dark_bronze' });
  assert.match(JSON.stringify((await ok('make', { design, piece: 1 })).hardware), /bridge pull 192 mm .*dark bronze/i);
  const ref = { piece: 1, door: '0.0.0' };
  const styled = await ok('apply', { design, revision: changed.revision, actions: [
    { do: 'door-style', piece: 1, style: 'slim' }, { do: 'leaf-style', ...ref, style: 'arched' },
    { do: 'leaf-handle', ...ref, kind: 'bow', size: '128', finish: 'satin_nickel' }] });
  const own = (await ok('view_design', { design, piece: 1 })).dress.fronts;
  assert.equal(own.style, 'slim');
  assert.deepEqual(own.own[ref.door], { style: 'arched', handle: 'bow 128 satin_nickel' });
  assert.match(JSON.stringify((await ok('make', { design, piece: 1 })).hardware), /bow pull 128 mm .*satin nickel/i);
  await ok('apply', { design, revision: styled.revision, actions: [
    { do: 'leaf-style', piece: 1, door: '0.0', style: 'slatted' }, { do: 'leaf-handle', ...ref, kind: 'tbar' }] });
  const after = await ok('view_design', { design, piece: 1 });
  assert.equal(after.dress.fronts.own['0.0'].style, 'slatted');
  assert.equal(after.dress.fronts.own[ref.door].handle, 'tbar satin_nickel');
  assert.equal(after.dress.finishes.fronts, 'egger-u963-st9');
});

test('a size-only handle edit is visible on the chosen leaf and in the purchase list', async () => {
  const { design, revision } = await wardrobeIn({ width: 100 });
  const door = '0.0.0';
  await ok('apply', { design, revision, actions: [
    { do: 'doors', piece: 1, layout: 'bay' }, { do: 'handle', piece: 1, kind: 'bridge', size: 192, finish: 'satin_nickel' },
    { do: 'leaf-handle', piece: 1, door, size: 320 }] });
  const piece = await ok('view_design', { design, piece: 1 });
  assert.equal(piece.dress.fronts.own[door].handle, 'bridge 320');
  const { hardware } = await ok('make', { design, piece: 1 });
  const handles = hardware.filter((line: any) => line.Item === 'Handle');
  assert.deepEqual(handles.map((line: any) => line.Size).sort(), ['Bridge pull 192 mm · satin nickel', 'Bridge pull 320 mm · satin nickel']);
  assert.ok(handles.every((line: any) => Number(line.Qty) === 1));
});

test('one door’s finish determines its style notes and its own pull determines which sizes it accepts', async () => {
  const { design, revision } = await wardrobeIn({ width: 100 });
  const ref = { piece: 1, door: '0.0.0' }, wood = frontDecor('wood_melamine');
  const set = await ok('apply', { design, revision, actions: [
    { do: 'finish', piece: 1, part: 'fronts', decor: 'egger-u963-st9' }, { do: 'doors', piece: 1, layout: 'bay' },
    { do: 'leaf-finish', ...ref, decor: wood }, { do: 'handle', piece: 1, kind: 'tbar' },
    { do: 'leaf-handle', ...ref, kind: 'bridge' }, { do: 'leaf-handle', ...ref, size: 320 }] });
  const { actions } = await ok('actions', { design, ...ref });
  const styles = actions.find((a: any) => a.do === 'leaf-style').fields.style;
  assert.ok(styles.notes.fluted.includes(wood));
  assert.equal(styles.notes.slim, undefined);
  const own = (await ok('view_design', { design, piece: 1 })).dress.fronts.own[ref.door];
  assert.deepEqual(own, { handle: 'bridge 320', finish: wood });
  for (const action of [{ do: 'leaf-handle', ...ref, size: 999 }, { do: 'leaf-style', piece: 1, door: '8.0.0', style: 'arched' }]) {
    const refused = await answer('apply', { design, revision: set.revision, actions: [action] });
    assert.equal(refused.failed, true, JSON.stringify(action));
  }
});

test('a set too long for its wall is refused with the wall\'s length, and the catalog says the floor each set takes', async () => {
  const refused = await answer('start_design', { spec: { specVersion: 1, room: { width: 320, depth: 320, height: 250 }, sets: [{ set: 'kitchen-l', against: 1, from: 0 }] } });
  assert.equal(refused.failed, true);
  assert.equal(refused.value.problems.length, 1, JSON.stringify(refused.value.problems));
  assert.equal(refused.value.problems[0].path, 'sets[0].against');
  assert.match(refused.value.problems[0].message, /320/);
  assert.match(refused.value.problems[0].message, /cm long/);
  const sets = (await ok('catalog', { topic: 'sets' })).items as any[];
  for (const set of sets) {
    assert.ok(set.floor.width > 0 && set.floor.depth > 0, `${set.id} says the floor it takes`);
    assert.ok(set.rows.every((row: any) => row.least <= row.usual && row.usual <= row.most), `${set.id} says how long each row may be`);
  }
  const l = sets.find(s => s.id === 'kitchen-l');
  assert.ok(l.floor.width > 320, 'the L kitchen is longer than the wall it was refused on');
});

test('a kitchen unit raised out of its run is warned of, and a corner unit is not told its own corner is in its way', async () => {
  const kitchen = await ok('start_design', { spec: { specVersion: 1, room: { width: 420, depth: 380, height: 260 }, sets: [{ set: 'kitchen-l', against: 1, from: 0 }] } });
  const corner = kitchen.pieces.find((p: any) => p.kind === 'kitchen:corner');
  assert.ok(!(corner.warnings ?? []).some((w: string) => /in front/.test(w)), JSON.stringify(corner.warnings));
  const base = kitchen.pieces.find((p: any) => p.kind === 'kitchen:base');
  const plinth = (await ok('actions', { design: kitchen.design, piece: base.piece })).actions.find((a: any) => a.do === 'plinth-height');
  assert.match(plinth.does, /this unit/i, 'the action says it changes one unit');
  const settings = (await ok('view_design', { design: kitchen.design, piece: base.piece })).dress.settings;
  const raised = await ok('apply', { design: kitchen.design, revision: kitchen.revision, actions: [{ do: 'plinth-height', piece: base.piece, value: settings['plinth-height'] + 4 }] });
  const now = raised.changed.pieces.find((p: any) => p.piece === base.piece);
  assert.ok((now.warnings ?? []).some((w: string) => /worktop/i.test(w) && /4 cm/.test(w)), JSON.stringify(now.warnings));
});

test('the room view numbers each fixture and furnishing and says where it stands', async () => {
  const design = await ok('start_design', { room: ROOM });
  await ok('apply', { design: design.design, revision: design.revision, actions: [
    { do: 'add', furnishing: { kind: 'bed', type: 'double', wall: 3 } }, { do: 'add', fixture: { kind: 'basin', wall: 2, at: 100 } }] });
  const { room } = await ok('view_design', { design: design.design, part: 'room' });
  const bed = room.furnishings[0], basin = room.fixtures[0];
  assert.equal(bed.furnishing, 1);
  assert.equal(basin.fixture, 1);
  assert.equal(bed.wall, 3, 'a bed put against wall 3 is reported by that wall');
  assert.ok(Number.isFinite(bed.at) && Number.isFinite(bed.off), JSON.stringify(bed));
  assert.ok(bed.off >= 0 && bed.off < 5, 'its back stands at the wall');
});

test('check names the piece of each finding, carries each piece\'s warnings, and gives a fix as an action where one is', async () => {
  const design = await wardrobeIn({ from: 0, width: 200, for: { short: 20, folded: 20 }, doors: 'hinged' });
  const check = await ok('check', { design: design.design });
  const swing = check.findings.find((f: any) => /meets wall/.test(f.title));
  assert.ok(swing, JSON.stringify(check.findings.map((f: any) => f.title)));
  assert.equal(swing.piece, 1);
  assert.ok(Array.isArray(check.warnings));
  // A fix the editor applies in one tap is an action an agent applies.
  assert.deepEqual(fixAsActions({ kind: 'set-size', piece: 9, axis: 'd', value: 55 }, 2), [{ do: 'resize', piece: 2, depth: 55 }]);
  assert.deepEqual(fixAsActions({ kind: 'set-sliding', piece: 9, sliding: { leaves: 3 } }, 2), [{ do: 'sliding', piece: 2, leaves: 3 }]);
  assert.deepEqual(fixAsActions({ kind: 'set-construction', piece: 9, construction: { joints: 'cam' } }, 2), [{ do: 'build-method', piece: 2, family: 'joints', method: 'cam' }]);
  assert.equal(fixAsActions({ kind: 'select-piece', piece: 9 }, 2), null);
});

test('two pieces too close to walk between: check says so with the move as an action, and applying it opens the way', async () => {
  const start = await ok('start_design', { room: { width: 500, depth: 500 } });
  const design = await ok('apply', { design: start.design, revision: start.revision, actions: [
    { do: 'add', storage: { piece: 'chest', against: 1, from: 100 } }, { do: 'add', storage: { piece: 'chest', place: { x: -110, z: 127.5, turn: 180 } } }] });
  const narrow = async () => (await ok('check', { design: design.design })).findings.filter((f: { area: string }) => f.area === 'clearance');
  const [finding, ...more] = await narrow();
  assert.equal(more.length, 0);
  assert.match(finding.title, /^60 cm between W1 and W2/);
  assert.deepEqual(finding.apply, [{ fix: 'Move W2 back 30 cm', actions: [{ do: 'move', piece: 2, place: { x: -110, z: 157.5, turn: 180 } }] }]);
  await ok('apply', { design: design.design, revision: design.revision, actions: finding.apply[0].actions });
  assert.deepEqual(await narrow(), []);
});

test('a shelf over its limit comes with both fixes as actions, and applying the first clears the finding', async () => {
  const shelves = (await wardrobeIn({ width: 80, height: 120, steps: [30, 60].map(from => ({ do: 'place-fitting', bay: 1, kind: 'folded', from })) }));
  const about = async () => (await ok('check', { design: shelves.design })).findings.filter((f: { title: string }) => /Shelf bends/.test(f.title));
  const [finding] = await about();
  assert.deepEqual(finding?.apply, [{ fix: 'Thicker shelves', actions: [{ do: 'thicker-shelves', piece: 1, bay: 1 }] }, { fix: 'Split the bay', actions: [{ do: 'split-bay', piece: 1, bay: 1 }] }]);
  await ok('apply', { design: shelves.design, revision: shelves.revision, actions: finding.apply[0].actions });
  assert.deepEqual(await about(), []);
});

test('a door layout a piece cannot take now is listed with the reason, in actions and in the refusal', async () => {
  const design = await wardrobeIn({});
  const offered = await ok('actions', { design: design.design, piece: 1 });
  const layout = offered.actions.find((a: { do: string }) => a.do === 'doors').fields.layout;
  assert.ok(!layout.values.includes('bay'), 'one door does not go over a bay 146 cm wide');
  assert.match(layout.notNow.bay, /partition/, 'the reason says what to do first');
  const refused = await answer('apply', { design: design.design, revision: design.revision, actions: [{ do: 'doors', piece: 1, layout: 'bay' }] });
  assert.equal(refused.failed, true);
  assert.match(refused.value.problems[0].message, /partition/);
});

test('a wardrobe with drawers behind its doors takes a door layout, and its hinge packers are not a finding', async () => {
  const open = await wardrobeIn({ width: 200, for: { short: 20, folded: 20 } });
  const offered = await ok('actions', { design: open.design, piece: 1 });
  assert.ok(offered.actions.find((a: { do: string }) => a.do === 'doors').fields.layout.values.includes('bay'), 'a door per bay is offered');
  const shut = await wardrobeIn({ width: 200, for: { short: 20, folded: 20 }, doors: 'hinged' });
  const check = await ok('check', { design: shut.design });
  assert.deepEqual(check.findings.filter((f: { title: string }) => /spacer/i.test(f.title)).map((f: { title: string }) => f.title), [],
    'a packer strip is screwed to the upright, not joined with the carcass connector');
});

test('each thing the room can add is offered with its own fields, so the whole spec need not be read to add one', async () => {
  const design = await ok('start_design', { room: ROOM });
  const named = (await ok('actions', { design: design.design })).actions.filter((a: { do: string }) => a.do === 'add');
  const adds = (await Promise.all(named.map(async (a: { example: Record<string, unknown>; fields: string[] }) => {
    const what = Object.keys(a.example).find(k => k !== 'do')!, [one] = (await ok('actions', { design: design.design, add: what })).actions;
    assert.deepEqual(a.fields, Object.keys(one.fields[what].fields), `${what}: the room's list names the same fields`);
    return one;
  })));
  assert.deepEqual(adds.map((a: { example: Record<string, unknown> }) => Object.keys(a.example).find(k => k !== 'do')),
    ['wardrobe', 'storage', 'kitchen', 'set', 'fixture', 'furnishing', 'opening', 'ceiling']);
  for (const add of adds) {
    const what = Object.keys(add.example).find(k => k !== 'do')!, fields = add.fields[what].fields;
    assert.ok(fields && Object.keys(fields).length > 3, `${what} lists its fields`);
    for (const key of Object.keys(add.example[what])) assert.ok(fields[key], `${what}: the example's "${key}" is a listed field`);
    for (const [name, field] of Object.entries<{ what?: string }>(fields)) assert.ok(field.what, `${what}.${name} says what it is`);
  }
  const of = (what: string) => adds.find((a: { example: Record<string, unknown> }) => what in a.example).fields[what].fields;
  assert.match(of('wardrobe').against.what, /wall/i);
  assert.ok(of('wardrobe').steps, 'its inside is set out in the same call');
  assert.equal(of('storage').piece.required, true);
  assert.deepEqual(of('opening').kind.values, ['door', 'window', 'archway']);
  assert.equal(of('furnishing').change, undefined, 'changing one already there is its own action, not a field of add');
});

test('undo takes back the whole last apply, and a second undo puts it back', async () => {
  const design = await wardrobeIn({});
  const look = async () => { const p = await ok('view_design', { design: design.design, piece: 1 }); return [p.dress.finishes.carcass, p.width]; };
  const [before] = await look(), wood = decors().find(d => d.id !== before && (d.allowedZones as readonly string[]).includes('carcass'))!.id;
  const changed = await ok('apply', { design: design.design, revision: design.revision, actions: [{ do: 'finish', piece: 1, part: 'carcass', decor: wood }, { do: 'resize', piece: 1, width: 160 }] });
  assert.deepEqual(await look(), [wood, 160]);
  const undone = await ok('apply', { design: design.design, revision: changed.revision, actions: [{ do: 'undo' }] });
  assert.deepEqual(await look(), [before, 150], 'both actions of the apply are taken back');
  await ok('apply', { design: design.design, revision: undone.revision, actions: [{ do: 'undo' }] });
  assert.deepEqual(await look(), [wood, 160], 'a second undo puts the apply back');
});

test('the guide leaves nothing to find out by trying: one change at a time, what undo takes back, the units, every action there is', async () => {
  const guide = (await answer('guide', {})).text;
  assert.match(guide, /one (apply|change) at a time/i);
  assert.match(guide, /undo[^.]*whole/i, 'undo takes back the whole last apply');
  assert.match(guide, /millimetres/i, 'check and make measure in millimetres');
  assert.match(guide, /cannot/i, 'it says what these tools do not do');
  const actions = (await answer('guide', { topic: 'actions' })).text;
  for (const step of [...AGENT_STEPS, ...ROOM_STEPS]) assert.ok(actions.includes('`' + step.key + '`'), `the list of actions names ${step.key}`);
  for (const own of ['add', 'paint', 'resize', 'move', 'fit-to-wall', 'remove', 'undo']) assert.ok(actions.includes('`' + own + '`'), `the list of actions names ${own}`);
});

test('an agent says who the design is for before it adds, and can set what is there to their heights', async () => {
  const design = await ok('start_design', { spec: { specVersion: 1, room: ROOM, kitchen: [{ unit: 'base', against: 1, from: 0 }] } });
  assert.equal(design.person, undefined);
  const offered = (await ok('actions', { design: design.design })).actions.find((a: any) => a.do === 'person');
  assert.deepEqual([offered.fields.height.min, offered.fields.height.max], [120, 215]);
  const said = await ok('apply', { design: design.design, revision: design.revision, actions: [{ do: 'person', height: 160 }, { do: 'add', storage: { piece: 'desk', against: 2 } }] });
  const tops = async () => (await ok('view_design', { design: design.design })).pieces.map((p: any) => p.top);
  assert.deepEqual([said.changed.person.height, said.changed.person.heights.worktop, await tops()], [160, 91, [86, 71]]);
  const fitted = await ok('apply', { design: design.design, revision: said.revision, actions: [{ do: 'person', fit: true }] });
  assert.deepEqual([fitted.changed.person, await tops()], [undefined, [87, 71]], 'the person is as they were');
  assert.equal((await ok('view_design', { design: design.design })).person.height, 160);
  const refused = await answer('apply', { design: design.design, revision: fitted.revision, actions: [{ do: 'person', tall: 160 }] });
  assert.match(refused.value.problems[0].message, /"height", "reach", "fit"/);
  const low = await answer('apply', { design: design.design, revision: fitted.revision, actions: [{ do: 'person', height: 90 }] });
  assert.equal(low.value.problems[0].path, 'actions[0].height');
});
