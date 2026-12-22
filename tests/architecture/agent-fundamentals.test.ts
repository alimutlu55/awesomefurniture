import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { handleAgentMcp } from '../../src/app/agent-mcp';
import { AGENT_MCP_PATH } from '../../src/infrastructure/business/entry-serving';
import { memoryDesignStores } from '../../src/application/spec/agent-design-store';
import { createSpecOffer } from '../../src/application/spec/build-from-spec';
import { COMMANDS_WITHOUT_STEP, ROOM_EDITS_WITHOUT_STEP } from '../../src/application/spec/agent-reach';
import { SPEC_STEPS } from '../../src/application/spec/spec-steps';
import { ROOM_STEPS } from '../../src/application/spec/room-steps';
import { createDesignCommands } from '../../src/application/commands/design-commands';
import { platformStudio } from '../../src/domain/catalog/studio-context';
import { createEditorState } from '../../src/application/projects/editor-state';
import { FURNIDRAW_BUSINESS } from './furnidraw-business';

/**
 * Agents are given the fundamentals, not ready-made operations: a wall between any two points, each wall its own
 * length, thickness, height and paint; a piece built board by board and fitting by fitting at exact places; anything
 * stood anywhere at any angle; and everything read back in the numbers it was given. Worked through `/mcp` as an agent
 * meets it. The last tests hold the map: every edit the editor has is run by a step or named with why it needs none.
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
/** A design worked on in order: each apply names the revision the last answer gave. */
async function working(spec: Record<string, unknown>) {
  const started = await ok('start_design', { spec: { specVersion: 1, ...spec } }), design = started.design as string;
  let revision = started.revision as number;
  const apply = async (...actions: unknown[]) => { const done = await ok('apply', { design, revision, actions }); revision = done.revision; return done; };
  /** The refusal of actions that must not be taken: nothing changes. */
  const refused = async (...actions: unknown[]) => {
    const { failed, value } = await answer('apply', { design, revision, actions });
    assert.equal(failed, true, `taken, not refused: ${JSON.stringify(actions)}`);
    return value.problems[0] as { path: string; message: string };
  };
  const room = async () => (await ok('view_design', { design, part: 'room' })).room;
  const piece = (n = 1) => ok('view_design', { design, piece: n });
  return { design, started, apply, refused, room, piece, view: (args: object = {}) => ok('view_design', { design, ...args }), actions: (ref: object = {}) => ok('actions', { design, ...ref }) };
}
/** A house of three rooms: its outer walls corner to corner, then the walls between rooms from point to point. */
const HOUSE = { height: 260, thickness: 20, outline: [[0, 0], [1200, 0], [1200, 900], [0, 900]],
  walls: [{ from: [400, 0], to: [400, 400], thickness: 10 }, { from: [0, 400], to: [400, 400], thickness: 10 },
    { from: [800, 900], to: [800, 500], thickness: 10 }, { from: [800, 500], to: [1200, 500], thickness: 10 }],
  openings: [{ kind: 'door', at: [400, 200] }, { kind: 'window', at: [600, 0], width: 200 }] };
const wall = (room: any, n: number) => room.walls.find((w: any) => w.wall === n);
const corner = (room: any, n: number) => { const c = room.corners.find((x: any) => x.corner === n); return [c.x, c.z]; };

test('a plan is drawn by its measurements: walls from point to point, joined where they meet, and the rooms they enclose read back', async () => {
  const { room } = await working({ room: HOUSE }), plan = await room();
  assert.deepEqual(plan.corners.slice(0, 4).map((c: any) => [c.x, c.z]), HOUSE.outline, 'the outline\'s corners are where they were given');
  assert.deepEqual([wall(plan, 5).from, wall(plan, 5).to, wall(plan, 5).thickness], [5, 6, 10], 'a drawn wall keeps its number, its ends and its own thickness');
  assert.deepEqual(corner(plan, 6), [400, 400], 'two walls drawn to one point share that corner');
  assert.equal(plan.walls.length, 12, 'an outer wall another wall ends on is two walls, joined there');
  assert.deepEqual(plan.rooms.map((r: any) => r.walls), [[1, 5, 6, 10], [2, 4, 5, 6, 7, 8, 9, 11], [3, 7, 8, 12]]);
  assert.deepEqual(plan.rooms.map((r: any) => r.area), [14.82, 72.64, 14.82], 'each room\'s floor inside its walls, in m²');
  assert.deepEqual([wall(plan, 5).front, wall(plan, 5).back], [1, 2], 'a wall between rooms says which room each face looks into');
  assert.deepEqual([wall(plan, 1).front, wall(plan, 1).back], [1, null]);
  assert.deepEqual(wall(plan, 5).openings.map((o: any) => [o.kind, o.x, o.z]), [['door', 400, 200]], 'an opening goes in the wall under its point');
  assert.deepEqual(wall(plan, 9).openings.map((o: any) => [o.kind, o.width, o.x]), [['window', 200, 600]]);
});

test('each wall and corner is its own: a wall added at any angle, a corner moved, a wall\'s thickness, height, length and paint set by its number', async () => {
  const { apply, refused, room } = await working({ room: HOUSE });
  await apply({ do: 'add-wall', from: [0, 900], to: [300, 600] });
  let plan = await room();
  assert.deepEqual([wall(plan, 13).faces, wall(plan, 13).length > 380], [45, true], 'a wall at 45 degrees');
  assert.deepEqual(corner(plan, 11), [300, 600]);
  await apply({ do: 'move-corner', corner: 6, to: [450, 400] });
  plan = await room();
  assert.deepEqual(corner(plan, 6), [450, 400]);
  assert.ok(Math.abs(wall(plan, 5).faces + 82.9) < .2, 'the walls that meet there turn with it');
  assert.equal(plan.rooms[0].area, 15.8, 'and the rooms on either side change size');
  await apply({ do: 'wall-size', wall: 7, thickness: 15, height: 240 }, { do: 'paint', wall: 6, color: '#aabbcc' });
  plan = await room();
  assert.deepEqual([wall(plan, 7).thickness, wall(plan, 7).height, wall(plan, 6).color, wall(plan, 5).color === '#aabbcc'], [15, 240, '#aabbcc', false]);
  await apply({ do: 'add-wall', from: [400, 650], to: [800, 650], thickness: 8 });
  plan = await room();
  assert.equal(plan.rooms.length, 3, 'a wall that closes nothing makes no room');
  assert.equal(plan.walls.at(-1).thickness, 8);
  assert.match((await refused({ do: 'move-corner', corner: 99, to: [0, 0] })).path, /corner$/);
  assert.equal((await refused({ do: 'wall-size', wall: 7, thickness: 900 })).path, 'actions[0].thickness');
});

test('a wall between two rooms has two faces: a piece stands on either and says which, and anything stands anywhere at any angle', async () => {
  const { apply, room, view, piece } = await working({ room: HOUSE });
  await apply({ do: 'add', wardrobe: { against: 6, from: 20, width: 120, height: 220, depth: 60 } },
    { do: 'add', wardrobe: { against: 6, side: 'back', from: 20, width: 120, height: 220, depth: 60 } },
    { do: 'add', storage: { piece: 'chest', place: { x: 600, z: 300, turn: 45 } } });
  const [front, back, chest] = (await view({ part: 'all' })).pieces;
  assert.deepEqual([front.against, front.side, front.turn], [6, undefined, 0]);
  assert.deepEqual([back.against, back.side, back.turn, back.from], [6, 'back', 180, 20], 'on the back face it faces the room behind the wall');
  assert.ok(front.z > 400 && back.z < 400, 'one on each side of the wall');
  assert.deepEqual([chest.against, chest.x, chest.z, chest.turn], [null, 600, 300, 45]);
  await apply({ do: 'move', piece: 3, place: { x: 700, z: 250, turn: -30 } });
  const moved = (await piece(3));
  assert.deepEqual([moved.x, moved.z, moved.turn], [700, 250, -30]);
  // What stands in the room moves too: a fixture along its wall, a furnishing anywhere.
  await apply({ do: 'add', fixture: { kind: 'basin', wall: 2, at: 100 } }, { do: 'add', furnishing: { kind: 'bed', place: { x: 1000, z: 720, turn: 90 } } });
  let plan = await room();
  assert.deepEqual([plan.fixtures[0].at, plan.furnishings[0].x, plan.furnishings[0].z, plan.furnishings[0].angle], [100, 1000, 720, 90]);
  await apply({ do: 'change-fixture', fixture: 1, at: 250 }, { do: 'change-furnishing', furnishing: 1, place: { x: 1010, z: 700, turn: 0 } });
  plan = await room();
  assert.deepEqual([plan.fixtures[0].at, plan.furnishings[0].x, plan.furnishings[0].angle], [250, 1010, 0]);
});

/** A piece's loose boards by their number, its fittings of a bay, and a part's size. */
const loose = (p: any) => p.boards.filter((b: any) => b.board).sort((a: any, b: any) => a.board - b.board), inBay = (p: any, bay: number) => p.inside.filter((f: any) => f.bay === bay);
const near = (v: number) => Math.round(v * 10) / 10, size = ([a, b]: [number, number]) => near(b - a);
const WARDROBE = { room: { width: 400, depth: 350, height: 250 }, wardrobes: [{ against: 1, from: 20, width: 200, height: 220, depth: 60, steps: [{ do: 'bays', count: 2 }] }] };

test('a piece is built board by board: a shelf, a partition and a fitting each at the place and size given, read back in the same numbers', async () => {
  const { apply, piece } = await working(WARDROBE);
  await apply({ do: 'place-shelf', piece: 1, bay: 1, at: 120 }, { do: 'place-fitting', piece: 1, bay: 1, kind: 'short', from: 20, height: 90 },
    { do: 'place-fitting', piece: 1, bay: 2, kind: 'drawer', from: 0, height: 20 });
  await apply({ do: 'place-partition', piece: 1, bay: 2, at: 50, level: 100 }, { do: 'place-shelf', piece: 1, bay: 2, at: 150, left: 10 });
  let built = await piece();
  assert.deepEqual(loose(built).map((b: any) => [b.kind, b.bay, b.at]), [['shelf', 1, 120], ['partition', 2, 50], ['shelf', 2, 150]]);
  assert.deepEqual(inBay(built, 1).map((f: any) => [f.what, f.from, size(f.up), f.left]), [['short', 20, 90, undefined]]);
  assert.deepEqual([near(loose(built)[1].up[0] - built.insideFloor), near(loose(built)[2].across[0] - built.bays[1][0]), size(loose(built)[2].across)], [20, 0, 49.1], 'the partition stands on the drawer; the shelf runs from the side to it');
  assert.equal(built.insideFloor > 0 && built.bays[1][0] > built.bays[0][1], true, 'where the inside floor and each bay are, to measure from');
  await apply({ do: 'fitting-width', piece: 1, bay: 1, fitting: 1, width: 60 }, { do: 'move-fitting', piece: 1, bay: 1, fitting: 1, left: 10 },
    { do: 'fitting-edge', piece: 1, bay: 1, fitting: 1, edge: 'top', to: 115 }, { do: 'board-height', piece: 1, board: 2, height: 80 },
    { do: 'board-width', piece: 1, board: 1, width: 50, open: 'right' });
  built = await piece();
  assert.deepEqual(inBay(built, 1).map((f: any) => [size(f.across), f.left, f.from, size(f.up)]), [[60, 10, 20, 95]], 'its top edge at 115 above the inside floor');
  assert.deepEqual([size(loose(built)[1].up), size(loose(built)[0].across), near(loose(built)[0].across[0] - built.bays[0][0])], [80, 50, 0]);
  await apply({ do: 'carcass-thickness', piece: 1, mm: 19 }, { do: 'board-thickness', piece: 1, board: 1, mm: 25 });
  built = await piece();
  assert.deepEqual([built.boardThicknessMm, loose(built)[0].thicknessMm, loose(built)[1].thicknessMm], [19, 25, undefined], 'one board thicker than the carcass it is in');
});

test('a block does exactly what was asked or nothing: the refusal says the nearest place it could take', async () => {
  const { apply, refused, piece } = await working(WARDROBE);
  await apply({ do: 'place-shelf', piece: 1, bay: 1, at: 120 }, { do: 'place-fitting', piece: 1, bay: 1, kind: 'short', from: 20, height: 90 });
  const before = JSON.stringify((await piece()).inside);
  assert.match((await refused({ do: 'fitting-edge', piece: 1, bay: 1, fitting: 1, edge: 'top', to: 200 })).message, /shelf board is in the way.*119\.1/);
  assert.match((await refused({ do: 'move-fitting', piece: 1, bay: 1, fitting: 1, from: 60 })).message, /does not fit there/);
  assert.match((await refused({ do: 'board-height', piece: 1, board: 1, height: 80 })).message, /board-width/, 'a shelf board has a width, not a height');
  assert.equal((await refused({ do: 'board-thickness', piece: 1, board: 1, mm: 7 })).path, 'actions[0].mm');
  assert.equal((await refused({ do: 'place-fitting', piece: 1, bay: 1, kind: 'oven', from: 0 })).path, 'actions[0].kind');
  assert.equal(JSON.stringify((await piece()).inside), before, 'nothing moved to somewhere near instead');
});

test('a door is hung over exactly the spaces named, with the leaves and on the side named; a sliding leaf and each of its panels take their own finish', async () => {
  const { apply, refused, piece } = await working({ ...WARDROBE, wardrobes: [{ ...WARDROBE.wardrobes[0], width: 120 }] });
  await apply({ do: 'place-shelf', piece: 1, bay: 1, at: 120 });
  assert.deepEqual((await piece()).noDoor.map((d: any) => d.door), ['0.0', '0.1', '1.0']);
  await apply({ do: 'door-across', piece: 1, door: '0.0', to: '0.1' }, { do: 'door-leaves', piece: 1, door: '0.0', leaves: 1 }, { do: 'door-hinge', piece: 1, door: '0.0', side: 'right' });
  let built = await piece();
  assert.deepEqual([built.fronts.map((f: any) => [f.door, f.hinges]), built.noDoor.map((d: any) => d.door)], [[['0.0.0', 'right']], ['1.0']], 'one door over both spaces of bay 1; bay 2 stays open');
  assert.match((await refused({ do: 'door-leaves', piece: 1, door: '0.0', leaves: 5 })).message, /cannot hang 5|from 0 to/);
  const wide = await working(WARDROBE);
  await wide.apply({ do: 'door-on', piece: 1, door: '0.0' });
  assert.match((await wide.refused({ do: 'door-leaves', piece: 1, door: '0.0', leaves: 1 })).message, /^One door here would be \d+ cm wide\. 60 at most\./, 'no leaf wider than hangs true');
  const mirror = (await ok('catalog', { topic: 'finishes', part: 'fronts', type: 'glass_mirror' })).items[0].id;
  assert.match((await wide.refused({ do: 'sliding-leaf-finish', piece: 1, leaf: 1, decor: mirror })).message, /do not slide/);
  await wide.apply({ do: 'door-kind', piece: 1, kind: 'sliding' }, { do: 'sliding', piece: 1, leaves: 3, build: 'aluminium' });
  await wide.apply({ do: 'sliding-leaf-finish', piece: 1, leaf: 2, decor: mirror }, { do: 'sliding-panels', piece: 1, leaf: 1, layout: 'two' },
    { do: 'sliding-panel-finish', piece: 1, leaf: 1, panel: 2, decor: mirror });
  built = await wide.piece();
  assert.deepEqual(built.dress.fronts.sliding.own, [{ leaf: 1, panels: [null, mirror] }, { leaf: 2, decor: mirror }]);
  assert.match((await wide.refused({ do: 'sliding-leaf-finish', piece: 1, leaf: 4, decor: mirror })).message, /3 sliding leaves/);
});

test('the design is drawn to check by eye: the plan from above and a piece from the front, every part labelled as an action names it', async () => {
  const { apply, view } = await working({ room: HOUSE, wardrobes: [{ against: 3, from: 20, width: 200, height: 220, depth: 60, steps: [{ do: 'bays', count: 2 }] }] });
  await apply({ do: 'place-shelf', piece: 1, bay: 1, at: 120 }, { do: 'place-fitting', piece: 1, bay: 2, kind: 'drawer', from: 0, height: 20 }, { do: 'door-on', piece: 1, door: '0.0' });
  const plan = (await view({ drawing: 'plan' })).svg as string, front = (await view({ piece: 1, drawing: 'front' })).svg as string;
  assert.match(plan, /^<svg [^>]*viewBox="-70 -70 1340 1040"/, 'one unit a centimetre, the plan\'s own x and z');
  for (const label of ['wall 1<', 'wall 12<', 'c6<', 'door 1<', 'window 2<', 'room 2: 72.64 m²', '>1</text>']) assert.ok(plan.includes(label), `the plan names ${label}`);
  for (const label of ['bay 2<', 'b1<', '2.1 drawer<', 'door 0.0']) assert.ok(front.includes(label), `the front names ${label}`);
  assert.equal((await answer('view_design', { design: (await working({ room: HOUSE })).design, drawing: 'front' })).failed, true, 'a front needs its piece');
});

test('an example the actions tool gives is written as the part takes it: never refused for a field, only by the design as it stands', async () => {
  const { design, apply, actions } = await working({ room: HOUSE, wardrobes: [{ against: 3, from: 20, width: 200, height: 220, depth: 60, steps: [{ do: 'bays', count: 2 }] }] });
  const made = await apply({ do: 'place-shelf', piece: 1, bay: 1, at: 120 }, { do: 'place-fitting', piece: 1, bay: 1, kind: 'short', from: 0, height: 90 },
    { do: 'door-on', piece: 1, door: '1.0' }, { do: 'add', furnishing: { kind: 'rug', place: { x: 600, z: 600, turn: 0 } } });
  let revision = made.revision as number, tried = 0;
  for (const ref of [{}, { wall: 5 }, { corner: 6 }, { opening: 1 }, { piece: 1 }, { piece: 1, bay: 1 }, { piece: 1, bay: 1, fitting: 1 }, { piece: 1, board: 1 }, { piece: 1, door: '1.0' }]) {
    for (const action of (await actions(ref)).actions as { do: string; example: Record<string, unknown> }[]) {
      const { failed, value } = await answer('apply', { design, revision, actions: [action.example] });
      tried++;
      // Refused by the design as it stands is fair; refused for a field left out or a value the field does not take is not.
      if (failed) assert.doesNotMatch(value.problems[0].message, /needs "|: one of |a number from |: give "|^Give the |^There is no /, `${JSON.stringify(action.example)}: ${JSON.stringify(value.problems[0])}`);
      else revision = (await ok('apply', { design, revision: value.revision, actions: [{ do: 'undo' }] })).revision;
    }
  }
  assert.ok(tried > 60, `${tried} examples tried`);
});

test('a setting made of parts that may each be left out still gives an example, and one the piece takes: its top, its handles, its working height', async () => {
  const { design, apply, actions } = await working({ room: { width: 500, depth: 400 }, wardrobes: [{ against: 1, from: 0, width: 120, height: 220, depth: 60 }],
    storage: [{ piece: 'desk', against: 2, from: 0 }, { piece: 'storage-bench', against: 3, from: 0 }], kitchen: [{ unit: 'base', against: 1, from: 200 }, { unit: 'drawers', against: 1, from: 260 }] });
  let revision = (await apply({ do: 'place-fitting', piece: 1, bay: 1, kind: 'drawer', from: 0, height: 20 }, { do: 'door-on', piece: 1, door: '0.0' })).revision as number;
  const tried = new Set<string>();
  for (const ref of [{ piece: 1 }, { piece: 1, door: '0.0' }, { piece: 1, bay: 1, fitting: 1 }, { piece: 2 }, { piece: 3 }, { piece: 4 }, { piece: 5 }]) {
    for (const { do: what, example } of (await actions(ref)).actions as { do: string; example: Record<string, unknown> }[]) {
      if (!['top', 'handle', 'leaf-handle', 'fitting-handle', 'working-height'].includes(what)) continue;
      const said = await ok('apply', { design, revision, actions: [example] });
      tried.add(`${what} ${ref.piece}`);
      revision = said.revision;
    }
  }
  for (const each of ['top 1', 'top 2', 'top 3', 'handle 1', 'leaf-handle 1', 'fitting-handle 1', 'working-height 2', 'working-height 3', 'working-height 4', 'working-height 5']) assert.ok(tried.has(each), `${each}: ${[...tried]}`);
});

test('every action of the room and of a piece says what it stands for: a tool a person taps, or what their hand does', () => {
  for (const step of [...SPEC_STEPS, ...ROOM_STEPS]) assert.ok(step.tools.length || step.hand, `${step.key} stands for no tool and no hand`);
});

const specSource = readdirSync('src/application/spec').filter(file => file.endsWith('.ts') && file !== 'agent-reach.ts').map(file => readFileSync('src/application/spec/' + file, 'utf8')).join('\n');
/** The map holds exactly the functions no step runs: a new one needs a step or a line, a line for one now run is stale. */
function held(names: readonly string[], run: (name: string) => boolean, map: Readonly<Record<string, { why: string }>>, what: string) {
  for (const name of names) if (!run(name)) assert.ok(map[name], `${what} "${name}" is run by no step: give it one (SPEC_STEPS, ROOM_STEPS), or name it in agent-reach.ts with why it needs none`);
  for (const name of Object.keys(map)) {
    assert.ok(names.includes(name), `${what} "${name}" is named in agent-reach.ts and does not exist`);
    assert.ok(!run(name), `${what} "${name}" is run by a step now: take its line out of agent-reach.ts`);
  }
}

test('every command of a piece is run by a step, or named with why it needs none; what an agent cannot do yet only shrinks', () => {
  const ctx = platformStudio(), offer = createSpecOffer(ctx), design = createEditorState(ctx);
  const commands = createDesignCommands(ctx, () => design, { report() { /* nothing is said to anyone here */ } }, { fittings: offer.fittingLimit, items: ctx, limits: offer.limits });
  held(Object.keys(commands), name => new RegExp(`commands\\.${name}\\b`).test(specSource), COMMANDS_WITHOUT_STEP, 'the command');
  const open = Object.entries(COMMANDS_WITHOUT_STEP).filter(([, entry]) => entry.why === 'open').map(([name]) => name);
  assert.deepEqual(open, [], 'what agents do not reach of a piece\'s commands may only shrink');
  // Auto design's own are a person's: nothing else is kept from an agent so. How high the person reaches is the design's own
  // (maxReach, personHeight), which comfort findings and furniture heights read too.
  assert.deepEqual(Object.keys(COMMANDS_WITHOUT_STEP).filter(name => COMMANDS_WITHOUT_STEP[name]!.why === 'person').sort(), ['applyProposal', 'setPreferences']);
});

test('every edit of the room is run by a step, or named with why it needs none', () => {
  const edits = ['studio-edit', 'studio-rooms'].flatMap(file => [...readFileSync(`src/domain/studio/${file}.ts`, 'utf8').matchAll(/^export function (\w+)/gm)].map(m => m[1]!));
  assert.ok(edits.length > 15);
  held(edits, name => new RegExp(`\\b${name}\\b`).test(specSource), ROOM_EDITS_WITHOUT_STEP, 'the room edit');
  assert.deepEqual(Object.values(ROOM_EDITS_WITHOUT_STEP).filter(entry => entry.why === 'open'), []);
});
