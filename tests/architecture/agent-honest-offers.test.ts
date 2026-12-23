import assert from 'node:assert/strict';
import type { EditorDesign } from '../../src/design/domain/wardrobe/editor-design';
import test from 'node:test';
import { createDesignCommands } from '../../src/planner/application/commands/design-commands';
import { createProjectCodec } from '../../src/saving/infrastructure/serialization/project-codec';
import { createEditorState } from '../../src/furniture/application/projects/editor-state';
import { createWardrobeGeometry } from '../../src/furniture/domain/geometry/wardrobe-geometry.js';
import { practiceAgent } from '../helpers/practice-designs';
import { PLATFORM_STUDIO } from '../helpers/platform-catalog';
import { worked } from '../helpers/worked';

/**
 * What an agent is offered can be done, what cannot be done says why, and what a piece carries and shows is told where the
 * piece is (seen by an agent that built a kitchen on the live site, December 2026).
 */
const ROOM = { width: 420, depth: 340, height: 260 };
async function design(spec: object) {
  const agent = practiceAgent(), made = await agent.call('start_design', { spec: { specVersion: 1, room: ROOM, ...spec } });
  assert.equal(made.ok, true, JSON.stringify(made));
  let revision = made.revision as number;
  const send = async (...actions: object[]) => { const said = await agent.call('apply', { design: made.design, revision, actions }); if (said.ok) revision = said.revision; return said; };
  const apply = async (...actions: object[]) => { const said = await send(...actions); assert.equal(said.ok, true, JSON.stringify(said)); return said; };
  const ask = (tool: string) => (what: object = {}) => agent.call(tool, { design: made.design, ...what });
  return { send, apply, view: ask('view_design'), actions: ask('actions'), check: ask('check'), document: agent.document };
}
const unit = (kind: string, from: number, width: number, against = 1) => ({ unit: kind, against, from, width });
const why = (said: any) => said.problems?.map((p: any) => p.message).join(' ') ?? '';
const named = (list: any[]) => list.map(a => a.do);
const notNow = (said: any, key: string) => said.notNow.find((a: any) => a.do === key)?.why;

test('a partition in a full cabinet is refused with what it needs, and the design still opens', async () => {
  const { send, actions, document } = await design({ kitchen: [unit('drawers', 0, 90)] });
  for (const step of [{ do: 'add-partition', piece: 1, bay: 1 }, { do: 'place-partition', piece: 1, bay: 1, at: 40 }]) {
    assert.match(why(await send(step)), /No open space in this bay is big enough for a partition: it needs one 15 cm high/);
  }
  const offered = await actions({ piece: 1, bay: 1 });
  for (const key of ['add-partition', 'place-partition', 'add-fitting', 'place-fitting']) assert.ok(!named(offered.actions).includes(key) && notNow(offered, key), key);
  assert.ok(createProjectCodec({ studioCtx: PLATFORM_STUDIO }).parseProject(structuredClone(document())));
});
test('the editor\'s own divider: never a board of no height, and with no space chosen it goes where there is room', () => {
  const shelf = (y: number) => ({ i: 0, orientation: 'horizontal', y, x0: 0, x1: 96.4 });
  /** A bay 100 cm wide with shelves at these heights over its inside floor, a divider added to it: what stands in it now and what was said. */
  const add = (shelves: number[], chosen?: number) => {
    const state = { ...createEditorState(PLATFORM_STUDIO), w: 100, h: 200, d: 60, n: 1, doors: 'none', dividers: shelves.map(shelf) } as unknown as EditorDesign, said: string[] = [];
    state.secs[0] = [];
    const rules = createWardrobeGeometry(PLATFORM_STUDIO, () => state), top = rules.ih(0) as number;
    const space = chosen === undefined ? null : { i: 0, x: 50, y: rules.interiorFloor() + chosen };
    createDesignCommands(PLATFORM_STUDIO, worked(() => state, { space }), { report: m => { said.push(m); } }, { fittings: undefined, items: PLATFORM_STUDIO, limits: PLATFORM_STUDIO.limits }).addSpaceDivider();
    const upright = (state.dividers ?? []).filter(d => d.orientation !== 'horizontal');
    return { said, top, upright: upright.map(d => [d.y0 ?? 0, d.y1 ?? top] as const) };
  };
  const { top } = add([]), low = add([top - 10]);
  assert.equal(low.upright.length, 1, JSON.stringify(low));
  assert.ok(low.upright[0]![0] < 1 && low.upright[0]![1] < top - 9, `it stands under the shelf, not in the few cm over it: ${JSON.stringify(low)}`);
  // The space a person chose is the one it goes in, or nothing does.
  const chosen = add([top - 10], top - 3);
  assert.deepEqual([chosen.upright, chosen.said], [[], ['A divider needs at least 15 cm of height here.']]);
});
test('a piece already at the place asked is checked there too: two cabinets never share a place', async () => {
  const { send, view } = await design({ kitchen: [unit('base', 123, 90, 2), unit('cargo', 213, 45, 2), unit('base', 258, 82, 2)] });
  // Widened first, piece 3 comes out with its left side just where the move asks for it: over piece 2.
  const said = await send({ do: 'resize', piece: 2, width: 30 }, { do: 'move', piece: 3, against: 2, from: 243 }, { do: 'resize', piece: 3, width: 97 });
  assert.equal(said.ok, false);
  assert.match(why(said), /Piece 2 is in the way, from 220\.5 to 250\.5 on wall 2/);
  assert.deepEqual([(await view({ piece: 2 })).to, (await view({ piece: 3 })).from], [258, 258], 'nothing was changed');
});
test('a resized piece keeps its middle, its back and its underside, as the action says; a wall makes it grow the other way', async () => {
  const { apply, view, actions } = await design({ wardrobes: [{ against: 1, from: 100, width: 100, height: 220, depth: 60 }, { against: 3, from: 0, width: 100, height: 220, depth: 60 }] });
  assert.match((await actions({ piece: 1 })).actions.find((a: any) => a.do === 'resize').does, /Its middle, its back and its underside stay where they are; where a wall stops it .* it grows the other way/);
  await apply({ do: 'resize', piece: 1, width: 60, depth: 45, height: 200 }, { do: 'resize', piece: 2, width: 140 });
  const [one, two] = [await view({ piece: 1 }), await view({ piece: 2 })];
  assert.deepEqual([one.from, one.to, one.bottom, one.z - one.depth / 2], [120, 180, 0, 0]);
  assert.deepEqual([two.from, two.to], [0, 140]);
});

const KITCHEN = { room: { ...ROOM, openings: [{ kind: 'window', wall: 1, from: 150, width: 120, height: 110, sill: 100 }, { kind: 'door', wall: 3, from: 40, width: 90, height: 205 }] },
  kitchen: [unit('drawers', 0, 90), unit('base', 90, 80), unit('base', 170, 90), unit('upper', 0, 90), unit('sink-top', 95, 70)] };
const WARDROBE = { room: { ...ROOM, width: 400 }, wardrobes: [{ against: 1, from: 0, width: 400, height: 240, depth: 60, steps: [{ do: 'bays', count: 4 },
  { do: 'place-fitting', bay: 1, kind: 'drawer', from: 0, height: 20 }, { do: 'add-shelf', bay: 2 }, { do: 'add-fitting', bay: 3, kind: 'long' }, { do: 'door-kind', kind: 'hinged' }] }] };
for (const [name, spec, parts] of [
  ['a kitchen\'s cabinets', KITCHEN, [{ piece: 1, bay: 1 }, { piece: 1, bay: 1, fitting: 1 }, { piece: 2 }, { piece: 2, bay: 1 }, { piece: 3, bay: 1 }, { piece: 4 }, { opening: 1 }, { opening: 2 }, { wall: 1 }]],
  ['a wardrobe', WARDROBE, [{ piece: 1 }, { piece: 1, bay: 1 }, { piece: 1, bay: 1, fitting: 1 }, { piece: 1, bay: 3 }, { piece: 1, bay: 3, fitting: 1 }, { piece: 1, board: 1 }, { piece: 1, door: '0.0' }, { piece: 1, door: '3.0' }]],
] as const) {
  test(`every example offered for ${name} is taken as it is written`, async () => {
    const { send, actions } = await design(spec), refused: string[] = [];
    for (const part of parts) for (const { example } of (await actions(part)).actions) {
      const said = await send(example);
      if (said.ok) assert.equal((await send({ do: 'undo' })).ok, true);
      // A set is as long as its rows are made: the only one here whose least length the wall cannot be asked for.
      else if (!('set' in example)) refused.push(`${JSON.stringify(example)}: ${why(said)}`);
    }
    assert.deepEqual(refused, []);
  });
}
test('nothing is offered for the cabinet under the sink but what it can take, and a room\'s steps name only the parts that take them', async () => {
  const { actions } = await design(KITCHEN);
  assert.match(notNow(await actions({ piece: 2, bay: 1 }), 'fill'), /under the sink/);
  const room = await actions(), of = (key: string) => room.actions.find((a: any) => a.do === key);
  assert.deepEqual(of('door-opens').fields.opening.values, [2]);
  assert.deepEqual(of('door-opens').fields.opening.notNow, { 1: 'Only a door has hinges.' });
  assert.equal(notNow(await actions({ opening: 1 }), 'door-opens'), 'Only a door has hinges.');
  assert.match(notNow(await actions({ wall: 1 }), 'step-wall'), /door or window/);
});
test('a drawer says what it holds and what it is made to hold, as check does; a change that overloads one says so at once', async () => {
  const { apply, view, check } = await design({ kitchen: [unit('drawers', 0, 90)] });
  const drawers = (await view({ piece: 1 })).inside;
  assert.ok(drawers.length && drawers.every((f: any) => f.load.kg > 0 && f.load.limitKg > 0), JSON.stringify(drawers));
  const { changed } = await apply({ do: 'resize', piece: 1, width: 120 });
  const after = (await view({ piece: 1 })).inside.filter((f: any) => f.load.kg > f.load.limitKg).map((f: any) => ({ bay: f.bay, fitting: f.fitting, ...f.load }));
  assert.ok(after.length, 'a drawer this wide holds more than its runners carry');
  assert.deepEqual(changed.pieces[0].overloaded, after);
  assert.match(JSON.stringify(await check()), /runner/i);
});
test('a side nothing stands against is told with the heights it is seen at and its finish; one against a wall or a cabinet is not', async () => {
  const { apply, view } = await design({ kitchen: [unit('base', 0, 90), unit('base', 90, 80)] });
  await apply({ do: 'finish', piece: 2, part: 'fronts', decor: 'egger-u638-st9' });
  const [one, two] = [await view({ piece: 1 }), await view({ piece: 2 })];
  assert.equal(one.openEnds, undefined);
  assert.deepEqual(Object.keys(two.openEnds), ['right']);
  assert.deepEqual(two.openEnds.right.up, [[two.bottom, two.top]]);
  assert.equal(two.openEnds.right.finish, two.dress.finishes.carcass);
  assert.notEqual(two.openEnds.right.finish, two.dress.finishes.fronts);
  const { changed } = await apply({ do: 'add', kitchen: unit('tall', 170, 60) });
  assert.deepEqual(changed.pieces.find((p: any) => p.piece === 2).openEnds, null, 'the tall cabinet covers it');
  const tall = await view({ piece: 3 });
  assert.ok(tall.openEnds.left.up[0][0] >= two.top && tall.openEnds.left.up[0][1] === tall.top, 'the tall one is seen over the worktop');
});
