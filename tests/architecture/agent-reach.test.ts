import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PLATFORM_OFFER } from './platform-offer';
import { buildFromSpec } from '../../src/application/spec/build-from-spec';
import { AGENT_STEPS, SPEC_STEPS, MAX_SPEC_STEPS } from '../../src/application/spec/spec-steps';
import { NOT_REACHED, agentReach, personCan, reachNames } from '../../src/application/spec/agent-reach';
import { ROOM_STEPS } from '../../src/application/spec/room-steps';
import { createMakeReport } from '../../src/application/spec/make-report';
import { createEditorMapper } from '../../src/application/projects/editor-mapper';
import type { EditorScene } from '../../src/application/projects/editor-scene';
import { CREDIT_FEATURES } from '../../src/domain/credits/credit-catalog';
import { createDesignSpecJsonSchema, createDesignSpecCodec } from '../../src/infrastructure/serialization/design-spec-codec';
import { platformStudio } from '../../src/domain/catalog/studio-context';
import { createProjectCodec } from '../../src/infrastructure/serialization/project-codec';
import { agentGuide } from '../../src/app/agent-design';
import { readFileSync } from 'node:fs';

/**
 * Agents do what a person does. The steps (spec-steps.ts) run the editor's own commands from a spec; the parity map
 * (agent-reach.ts) holds every tool a person has, every kind of furniture and every feature to a way an agent reaches
 * it, or names it as not reached. NOT_REACHED holds only what a person pays for with credits (technical drawings, AI
 * images) and Auto design, a person's own by the owner's decision (2026-12-22), and may only shrink: reach a new tool, never add it there.
 */
const NOT_REACHED_AT_MOST = 5;

const known = platformStudio();
const { makeReport } = createMakeReport({ studioCtx: known });
const { projectToScene } = createEditorMapper({ studioCtx: known });
const { parseDesignSpec } = createDesignSpecCodec({ studioCtx: known });
const { serializeProject, deserializeProject } = createProjectCodec({ studioCtx: known });
const build = (steps: readonly object[], wardrobe: object = { width: 200, height: 240, depth: 60 }) =>
  buildFromSpec(parseDesignSpec({ specVersion: 1, wardrobes: [{ ...wardrobe, steps }] }), 'p', { offer: PLATFORM_OFFER });
const built = (steps: readonly object[], wardrobe?: object) => {
  const result = build(steps, wardrobe);
  if (result.ok === false) throw new Error(JSON.stringify(result.problems));
  return { project: result.project, wardrobe: result.report.wardrobes[0]! };
};
const refused = (steps: readonly object[], wardrobe?: object) => {
  const result = build(steps, wardrobe);
  if (result.ok === true) throw new Error('It was built: ' + JSON.stringify(steps));
  return result.problems;
};

test('every tool a person has, every kind of furniture and every feature is reached by an agent, or named as not reached', () => {
  const can = personCan();
  assert.ok(can.length > 80, 'the list is read from the registries');
  for (const name of can) {
    const ways = agentReach(name);
    assert.ok(ways.length, `${name}: a person can do this and the agents' map (agent-reach.ts) does not say how an agent does. Add a step to SPEC_STEPS that stands for it, or a way in agent-reach.ts.`);
    const missing = ways.some(way => way.by === 'nothing');
    assert.ok(!missing || ways.length === 1, `${name} is reached (${ways.map(w => w.by).join(', ')}): take it out of NOT_REACHED.`);
  }
  for (const name of reachNames()) assert.ok(can.includes(name), `${name} is in the agents' map and is not something a person can do: take it out.`);
});

test('what agents do not reach only shrinks', () => {
  const count = Object.keys(NOT_REACHED).length;
  assert.ok(count <= NOT_REACHED_AT_MOST, `NOT_REACHED grew to ${count}: reach the new tool, never list it.`);
  assert.equal(count, NOT_REACHED_AT_MOST, `NOT_REACHED shrank to ${count}: lower NOT_REACHED_AT_MOST to keep it.`);
});

test('a way names something that exists: a step, a field of the spec, a tool of the server', () => {
  const schema = createDesignSpecJsonSchema(known) as { properties: Record<string, unknown> };
  const field = (path: string) => path.split('.').reduce<unknown>((at, key) => {
    const node = at as { properties?: Record<string, unknown>; items?: { properties?: Record<string, unknown> } } | undefined;
    return node?.properties?.[key] ?? node?.items?.properties?.[key];
  }, schema);
  // The server's tools, and the page's own (the design shown is changed and saved there).
  const tools = readFileSync('src/app/agent-mcp.ts', 'utf8') + readFileSync('src/app/agent-api.ts', 'utf8');
  for (const name of personCan()) for (const way of agentReach(name)) {
    if (way.by === 'spec') assert.ok(field(way.field), `${name}: the spec has no field ${way.field}`);
    if (way.by === 'tool') assert.ok(tools.includes(`name: '${way.tool}'`), `${name}: the server has no tool ${way.tool}`);
  }
  // A step stands for a tool a person taps, or for what their hand does where no tool does (a drag, a typed size).
  for (const step of [...SPEC_STEPS, ...ROOM_STEPS]) assert.ok(step.tools.length || step.hand, `${step.key} stands for no tool of a person's and no hand`);
  assert.equal(new Set(SPEC_STEPS.map(step => step.key)).size, SPEC_STEPS.length);
});

test('the guide lists every step with its fields, and what agents cannot do yet', () => {
  const guide = agentGuide({ priceEstimates: true, studioCtx: known });
  for (const step of AGENT_STEPS) {
    const line = `- \`"do": "${step.key}"\`:`;
    assert.ok(guide.includes(line), step.key);
    for (const name of Object.keys(step.fields)) assert.ok(guide.split(line)[1]!.split('\n')[0]!.includes('`' + name + '`'), `${step.key}.${name}`);
  }
  for (const step of ROOM_STEPS) assert.ok(guide.includes('`' + step.key + '`'), step.key);
  assert.match(guide, /What only the person does/);
  assert.doesNotMatch(guide, /in the editor only(?!, with the person's credits)/, 'only what is paid for stays the person\'s');
  assert.equal(readFileSync('public/llms.txt', 'utf8').includes('## One change at a time'), true, 'run npm run agents:guide');
});

test('fittings are added, changed, sized, copied and taken out by the editor\'s commands', () => {
  const { wardrobe } = built([
    { do: 'bays', count: 3 },
    { do: 'add-fitting', bay: 1, kind: 'drawer' }, { do: 'add-fitting', bay: 1, kind: 'drawer' },
    { do: 'add-fitting', bay: 2, kind: 'short' },
    { do: 'fitting-height', bay: 1, fitting: 1, height: 28 },
    { do: 'change-fitting', bay: 1, fitting: 2, kind: 'sdrawer' },
    { do: 'duplicate-fitting', bay: 1, fitting: 2 },
    { do: 'remove-fitting', bay: 2, fitting: 1 },
  ]);
  assert.equal(wardrobe.sections.length, 3);
  const kinds = wardrobe.sections[0]!.fittings.map(f => f.kind);
  assert.deepEqual(kinds, ['drawer', 'sdrawer', 'sdrawer']);
  assert.equal(wardrobe.sections[0]!.fittings.find(f => f.kind === 'drawer')!.height, 28);
  assert.deepEqual(wardrobe.sections[1]!.fittings, []);
});

test('boards are added, moved, held, copied and taken out, and the report numbers them', () => {
  const { wardrobe } = built([
    { do: 'add-shelf', bay: 1 }, { do: 'add-shelf', bay: 1 },
    { do: 'move-board', board: 1, to: 60 }, { do: 'board-held', board: 1, held: 'pins' }, { do: 'duplicate-board', board: 2 },
  ]);
  assert.deepEqual(wardrobe.boards.map(b => [b.board, b.kind, b.bay]), [[1, 'shelf', 1], [2, 'shelf', 1], [3, 'shelf', 1]]);
  assert.deepEqual([wardrobe.boards[0]!.at, wardrobe.boards[0]!.held], [60, 'pins']);
  const after = built([{ do: 'add-partition', bay: 1 }, { do: 'remove-board', board: 1 }]).wardrobe;
  assert.deepEqual(after.boards, []);
});

test('doors are laid out, taken off, put on and given a type, and the report names their spaces', () => {
  const { wardrobe } = built([{ do: 'bays', count: 2 }, { do: 'doors', layout: 'bay' }, { do: 'door-off', door: '1.0' }]);
  assert.deepEqual(wardrobe.doors.map(d => [d.door, d.leaves > 0]), [['0.0', true], ['1.0', false]]);
  const back = built([{ do: 'bays', count: 2 }, { do: 'doors', layout: 'bay' }, { do: 'door-off', door: '1.0' }, { do: 'door-on', door: '1.0' }]).wardrobe;
  assert.ok(back.doors.every(d => d.leaves > 0));
  const fixed = built([{ do: 'doors', layout: 'bay' }, { do: 'door-type', door: '0.0', type: 'fixed' }], { width: 60, height: 200, depth: 60 }).wardrobe;
  assert.deepEqual(fixed.doors.map(d => [d.type, d.leaves]), [['fixed', 1]]);
});

test('a step the editor refuses is a problem at its path, with the reason, and nothing half-built comes back', () => {
  assert.deepEqual(refused([{ do: 'add-fitting', bay: 9, kind: 'drawer' }]), [{ path: 'wardrobes[0].steps[0].bay', message: 'Give a bay by number, 1 to 1.' }]);
  assert.match(refused([{ do: 'add-fitting', bay: 1, kind: 'oven' }])[0]!.message, /^Built-in oven: /);
  assert.match(refused([{ do: 'add-fitting', bay: 1, kind: 'wings' }])[0]!.message, /one of "drawer"/);
  // The editor's own reason, where its command refuses: nothing in a one-bay piece takes a second long hang.
  assert.equal(refused([{ do: 'add-fitting', bay: 1, kind: 'long' }, { do: 'duplicate-fitting', bay: 1, fitting: 1 }], { width: 90, height: 240, depth: 60 })[0]!.message, 'No room in this piece for another of this item');
  // A copy of the lower of two drawers goes on top of them both.
  assert.deepEqual(built([{ do: 'add-fitting', bay: 1, kind: 'drawer' }, { do: 'add-fitting', bay: 1, kind: 'drawer' }, { do: 'duplicate-fitting', bay: 1, fitting: 1 }]).wardrobe.sections[0]!.fittings.length, 3);
  assert.equal(refused([{ do: 'add-fitting', bay: 1, kind: 'drawer' }, { do: 'remove-fitting', bay: 1, fitting: 2 }])[0]!.path, 'wardrobes[0].steps[1].fitting');
  assert.equal(refused([{ do: 'remove-board', board: 1 }])[0]!.message, 'There is no board there.');
  assert.match(refused([{ do: 'finish', part: 'carcass', decor: 'nope' }])[0]!.message, /not offered here/);
  assert.match(refused([{ do: 'add-fitting', bay: 1, kind: 'drawer', colour: 'red' }])[0]!.message, /takes "bay", "kind"/);
  // The editor's own reason: a door too wide for its leaves.
  assert.match(refused([{ do: 'bays', count: 2 }, { do: 'doors', layout: 'bay' }, { do: 'join-doors', door: '0.0', with: 'right' }])[0]!.message, /needs more than 2 leaves/);
  // A step with nothing to change says why, and what to do instead.
  assert.match(refused([{ do: 'bay-width', bay: 1, width: 60 }])[0]!.message, /one bay, as wide as the piece: change the piece's width/);
  // The codec refuses a step it does not know, and more steps than a piece takes.
  assert.throws(() => build([{ do: 'fly' }]), /steps\.0\.do/);
  assert.throws(() => build(Array.from({ length: MAX_SPEC_STEPS + 1 }, () => ({ do: 'add-shelf', bay: 1 }))), /steps/);
});

test('steps follow Auto design and a drawn layout, and the same spec builds the same design', () => {
  const planned = { width: 200, height: 240, depth: 60, for: { short: 20, folded: 30 } };
  const before = built([], planned).wardrobe, after = built([{ do: 'clear-bay', bay: 1 }, { do: 'add-fitting', bay: 1, kind: 'sdrawer' }], planned).wardrobe;
  assert.ok(before.sections[0]!.fittings.length > 0);
  assert.deepEqual(after.sections[0]!.fittings.map(f => f.kind), ['sdrawer']);
  assert.deepEqual(after.sections.slice(1), before.sections.slice(1));
  const steps = [{ do: 'bays', count: 2 }, { do: 'add-fitting', bay: 1, kind: 'drawer' }, { do: 'add-shelf', bay: 2 }, { do: 'doors', layout: 'bay' }];
  const one = built(steps).project, two = built(steps).project;
  assert.equal(serializeProject(one), serializeProject(two));
  // What steps build is saved and read like any design: no selection of a step's is left in it.
  assert.deepEqual(deserializeProject(serializeProject(one)), one);
});

/** A whole spec built on the platform's offer, or onto a design already there. */
const design = (spec: object, onto?: Parameters<typeof buildFromSpec>[2]['onto']) => buildFromSpec(parseDesignSpec({ specVersion: 1, ...spec }), 'p', { offer: PLATFORM_OFFER, onto });
const made = (spec: object, onto?: Parameters<typeof buildFromSpec>[2]['onto']) => {
  const result = design(spec, onto);
  if (result.ok === false) throw new Error(JSON.stringify(result.problems));
  return result;
};
const problemsOf = (spec: object, onto?: Parameters<typeof buildFromSpec>[2]['onto']) => {
  const result = design(spec, onto);
  if (result.ok === true) throw new Error('It was built: ' + JSON.stringify(spec));
  return result.problems;
};
const ROOM = { width: 400, depth: 350 };

test('what agents do not reach is what a person pays for with credits, and Auto design, a person\'s own', () => {
  assert.equal(CREDIT_FEATURES.length + 1, new Set(Object.values(NOT_REACHED)).size, 'one reason for each paid feature, and one for Auto design');
  assert.deepEqual(Object.keys(NOT_REACHED).sort(), ['feature:ai-images', 'feature:auto-design', 'feature:drawings', 'piece:auto', 'piece:drawings']);
});

test('a storage piece is built from its preset at its own sizes, takes steps, and is held to its limits and the offer', () => {
  const { report } = made({ room: ROOM, storage: [{ piece: 'chest', against: 1, from: 20 }, { piece: 'sideboard', width: 160, steps: [{ do: 'doors', layout: 'none' }] }] });
  const [chest, sideboard] = report.wardrobes;
  assert.deepEqual([chest!.kind, chest!.against, chest!.from], ['chest', 1, 20]);
  assert.ok(chest!.sections[0]!.fittings.every(f => f.kind === 'drawer') && chest!.sections[0]!.fittings.length > 1, 'built as the preset builds it');
  assert.deepEqual([sideboard!.kind, sideboard!.width], ['sideboard', 160]);
  assert.equal(made({ storage: [{ piece: 'chest', empty: true }] }).report.wardrobes[0]!.sections[0]!.fittings.length, 0);
  assert.match(problemsOf({ storage: [{ piece: 'sideboard', width: 12 }] })[0]!.message, /A sideboard's width must be \d+–\d+ cm/);
  assert.throws(() => design({ storage: [{ piece: 'wardrobe-of-dreams' }] }), /storage\.0\.piece/);
});

test('kitchen units stand on their wall, join the run before them, take sizes, fittings, doors and finishes', () => {
  const { report, project } = made({ room: ROOM, kitchen: [
    { unit: 'base', against: 1, from: 0, width: 80, steps: [{ do: 'doors', layout: 'bay' }] },
    { unit: 'drawers' }, { unit: 'sink-top' }, { unit: 'upper', against: 1, from: 0 },
    { unit: 'tall', against: 2, from: 0 }, { unit: 'fridge' },
  ] });
  const units = report.wardrobes.map(w => [w.kind, w.against, w.from, w.width]);
  assert.deepEqual(units.slice(0, 2), [['kitchen:base', 1, 0, 80], ['kitchen:drawers', 1, 80, 60]], 'the second joins the first\'s run, reported by what it is');
  assert.deepEqual(units[3], ['kitchen:upper', 1, 0, 60], 'a wall unit hangs over the run');
  assert.deepEqual(units.slice(4), [['kitchen:tall', 2, 0, 60], ['kitchen:fridge', 2, 60, 60]], 'turned to face out of wall 2');
  assert.ok(report.wardrobes[0]!.doors.some(d => d.leaves > 0), 'the doors step hangs doors on a unit');
  assert.ok(report.wardrobes[0]!.doors.every(d => Number.isFinite(d.height) && d.height > 0), 'a door to the top has its height');
  assert.deepEqual(report.wardrobes[5]!.sections[0]!.fittings.map(f => f.kind), ['fridge']);
  // Make gives each door's details, as a person reads them on a door's Details.
  const fridge = makeReport(projectToScene(project)!).pieces.find(p => /Fridge/.test(p.name))!;
  assert.ok(fridge.doors.length > 0);
  for (const door of fridge.doors) assert.ok(door.width > 0 && door.height > 0 && door.hinges.count >= 2 && door.hinges.at.length === door.hinges.count, JSON.stringify(door));

  assert.match(problemsOf({ room: ROOM, kitchen: [{ unit: 'base', against: 1, width: 800 }] })[0]!.message, /A base cabinet's width is \d+–\d+ cm/);
  assert.deepEqual(problemsOf({ room: ROOM, kitchen: [{ unit: 'base', against: 1, from: 380 }] }).map(p => p.path), ['kitchen[0].from']);
  assert.deepEqual(problemsOf({ kitchen: [{ unit: 'base', against: 1 }] }).map(p => p.path), ['kitchen[0].against']);
  assert.match(problemsOf({ kitchen: [{ unit: 'filler', steps: [{ do: 'add-fitting', bay: 1, kind: 'drawer' }] }] })[0]!.message, /Drawer: /);
});

test('a kitchen unit takes its end panels as Size sets them, outside its width, and the next unit stands past them', () => {
  const { report, project } = made({ room: ROOM, kitchen: [
    { unit: 'tall', against: 1, from: 1.8, panels: { left: 1.8, right: 1.8 } }, { unit: 'base' },
  ] });
  const [tall, base] = projectToScene(project)!.wardrobes;
  assert.deepEqual([tall!.state.leftPanelThickness, tall!.state.rightPanelThickness], [1.8, 1.8]);
  assert.equal(base!.state.leftPanelThickness ?? 0, 0);
  assert.deepEqual(report.wardrobes.map(w => [w.from, w.width]), [[1.8, 60], [63.6, 60]], 'the base unit stands past the tall unit\'s panel');
  // A panel against a wall has no room there: refused with the Size field's reason, at the panel.
  assert.deepEqual(problemsOf({ room: ROOM, kitchen: [{ unit: 'base', against: 1, from: 0, panels: { left: 1.8 } }] }).map(p => p.path), ['kitchen[0].panels.left']);
  assert.throws(() => design({ room: ROOM, kitchen: [{ unit: 'base', panels: { left: -1 } }] }), /panels/);
});

test('the room is painted, its walls split and taken out, its ceiling flipped, by the room\'s own edits', () => {
  const { report } = made({ room: { ...ROOM, steps: [{ do: 'split-wall', wall: 1, at: 150 }, { do: 'remove-wall', wall: 3 }],
    paint: [{ color: '#637380' }, { wall: 2, color: '#ffffff', finish: 'satin' }] } });
  assert.deepEqual(report.room!.walls.map(w => [w.wall, w.length, w.color]), [[1, 150, '#637380'], [2, 356, '#ffffff'], [4, 356, '#637380'], [5, 250, '#637380']]);
  assert.deepEqual(problemsOf({ room: { ...ROOM, steps: [{ do: 'split-wall', wall: 9 }] } }).map(p => p.path), ['room.steps[0].wall']);
  assert.deepEqual(problemsOf({ room: { ...ROOM, steps: [{ do: 'split-wall', wall: 1, at: 399 }] } }).map(p => p.path), ['room.steps[0]']);
  assert.deepEqual(problemsOf({ room: { ...ROOM, paint: [{ wall: 7, color: '#ffffff' }] } }).map(p => p.path), ['room.paint[0].wall']);
  const flipped = (flip: boolean) => JSON.stringify(made({ room: ROOM, ceilings: [{ wall: 1, shape: 'stairs', flip }] }).report.ceilings);
  assert.notEqual(flipped(true), flipped(false), 'a staircase rises the other way');
  assert.deepEqual(problemsOf({ room: ROOM, ceilings: [{ wall: 1, shape: 'slope', flip: true }] }).map(p => p.path), ['ceilings[0].flip']);
});

test('fixtures go on a wall and furnishings on the floor: kind, type, setup, size, turn and finish, refused with the reason', () => {
  const { report } = made({ room: { ...ROOM,
    fixtures: [{ kind: 'toilet', wall: 2, at: 100, setup: 'back-to-wall' }, { kind: 'basin', wall: 2, at: 220, type: 'vanity', width: 80, finish: { front: 'oak' } }],
    furnishings: [{ kind: 'bed', wall: 3, type: 'king', finish: { fabric: 'sage' } }, { kind: 'rug', turn: 90 }, { kind: 'bedside' }] },
    wardrobes: [{ against: 1, for: { short: 10 } }] });
  assert.deepEqual(report.room!.fixtures.map(f => [f.kind, f.type, f.wall, f.at]), [['toilet', 'back-to-wall', 2, 100], ['basin', 'vanity', 2, 220]]);
  assert.equal(report.room!.fixtures[1]!.width, 80);
  assert.deepEqual(report.room!.furnishings.map(f => [f.kind, f.type]), [['bed', 'king'], ['rug', 'medium'], ['bedside', 'bedside']]);
  assert.equal(report.room!.furnishings[1]!.angle, 90);

  const paths = (room: object) => problemsOf({ room: { ...ROOM, ...room } }).map(p => p.path);
  assert.deepEqual(paths({ fixtures: [{ kind: 'jacuzzi', wall: 1 }] }), ['room.fixtures[0].kind']);
  assert.deepEqual(paths({ fixtures: [{ kind: 'toilet' }] }), ['room.fixtures[0].wall']);
  assert.deepEqual(paths({ fixtures: [{ kind: 'toilet', wall: 2, type: 'throne' }] }), ['room.fixtures[0].type']);
  assert.deepEqual(paths({ fixtures: [{ kind: 'basin', wall: 2, setup: 'wall-hung' }] }), ['room.fixtures[0].setup']);
  assert.deepEqual(paths({ fixtures: [{ kind: 'toilet', wall: 2, finish: { ceramic: 'gold' } }] }), ['room.fixtures[0].finish.ceramic']);
  assert.deepEqual(paths({ fixtures: [{ kind: 'toilet', wall: 2, at: 100 }, { kind: 'toilet', wall: 2, at: 105 }] }), ['room.fixtures[1].at'], 'never put somewhere else without saying so');
  assert.deepEqual(paths({ furnishings: [{ kind: 'bed', width: 500 }] }), ['room.furnishings[0].width']);
  assert.deepEqual(paths({ furnishings: [{ kind: 'rug', finish: { wood: 'oak' } }] }), ['room.furnishings[0].finish.wood']);
  assert.deepEqual(problemsOf({ room: { fixtures: [{ kind: 'toilet', wall: 1 }] } }).map(p => p.path), ['room']);
});

test('a design already there is changed in place: pieces edited, removed and added, its room kept, the original untouched', () => {
  const first = made({ room: ROOM, wardrobes: [{ against: 1, width: 200, for: { short: 10 } }], storage: [{ piece: 'chest', against: 3, from: 10 }] });
  const scene = projectToScene(first.project)!, before = JSON.stringify(scene);
  const { report } = made({
    edit: [{ piece: 1, width: 220, steps: [{ do: 'clear-bay', bay: 1 }] }, { piece: 2, remove: true }],
    kitchen: [{ unit: 'base', against: 2, from: 150 }], room: { paint: [{ color: '#223344' }], furnishings: [{ kind: 'rug' }] },
  }, scene);
  assert.deepEqual(report.wardrobes.map(w => [w.kind, w.width]), [['wardrobe', 220], ['kitchen:base', 60]]);
  assert.equal(report.wardrobes[0]!.sections[0]!.fittings.length, 0);
  assert.deepEqual([...new Set(report.room!.walls.map(w => w.color))], ['#223344']);
  assert.equal(report.room!.furnishings.length, 1);
  assert.equal(JSON.stringify(scene), before, 'the build works on a copy');

  assert.deepEqual(problemsOf({ edit: [{ piece: 9, remove: true }] }, scene).map(p => p.path), ['edit[0].piece']);
  assert.deepEqual(problemsOf({ room: { width: 300, depth: 300 } }, scene).map(p => p.path), ['room']);
  const narrow = problemsOf({ edit: [{ piece: 1, width: 60 }] }, scene)[0]!;
  assert.equal(narrow.path, 'edit[0].width');
  assert.ok(narrow.message.length > 10, 'the editor\'s own reason');
  assert.equal(problemsOf({ edit: [{ piece: 2, steps: [{ do: 'add-fitting', bay: 1, kind: 'oven' }] }] }, scene)[0]!.path, 'edit[0].steps[0].kind');

  // A piece moved to another wall, a window added, and what stands in the room changed or taken out by its number.
  const furnished = projectToScene(made({ room: { fixtures: [{ kind: 'basin', wall: 2, at: 100 }], furnishings: [{ kind: 'rug' }, { kind: 'armchair' }] } }, scene).project)!;
  const moved = made({ edit: [{ piece: 2, against: 4, from: 30 }], room: {
    openings: [{ wall: 2, kind: 'window', width: 90, from: 200 }],
    fixtures: [{ change: 1, type: 'pedestal' }], furnishings: [{ change: 1, remove: true }, { change: 2, finish: { fabric: 'sage' } }, { kind: 'bedside' }] } }, furnished).report;
  assert.deepEqual([moved.wardrobes[1]!.against, moved.wardrobes[1]!.from], [4, 30]);
  assert.deepEqual(moved.room!.walls.find(w => w.wall === 2)!.openings.map(o => [o.kind, o.from, o.width]), [['window', 200, 90]]);
  assert.deepEqual(moved.room!.fixtures.map(f => [f.kind, f.type]), [['basin', 'pedestal']]);
  assert.deepEqual(moved.room!.furnishings.map(f => f.kind), ['armchair', 'bedside'], 'numbers are the report\'s, whatever was taken out before');
  assert.deepEqual(problemsOf({ room: { furnishings: [{ change: 7, remove: true }] } }, furnished).map(p => p.path), ['room.furnishings[0].change']);
  assert.deepEqual(problemsOf({ room: { fixtures: [{ change: 1, wall: 3 }] } }, furnished).map(p => p.path), ['room.fixtures[0].wall'], 'a fixture moves along its own wall');
  assert.deepEqual(problemsOf({ edit: [{ piece: 1, against: 9 }] }, furnished).map(p => p.path), ['edit[0].against']);
});

test('the person a design is for: said in a spec, read back with the heights that follow, changed and taken off again', () => {
  const at = (report: any, kind: string) => report.wardrobes.find((w: any) => w.kind === kind).height;
  const { report, project } = made({ personHeight: 160, storage: [{ piece: 'desk' }], kitchen: [{ unit: 'base' }] }) as any;
  assert.deepEqual([report.person.height, report.person.maxReach, report.person.heights.worktop, report.person.heights.desk], [160, 174, 91, 71]);
  assert.deepEqual([at(report, 'desk'), at(report, 'kitchen:base')], [71, 87]);
  assert.equal(project.personHeight, 160);
  assert.equal('person' in made({ storage: [{ piece: 'desk' }] }).report, false, 'nothing is said of a person nobody named');
  assert.deepEqual((made({ maxReach: 200 }).report as any).person, { maxReach: 200 });
  assert.deepEqual((made({ personHeight: 180, maxReach: 200 }).report as any).person.maxReach, 200, 'a reach given wins over the one that follows');
  assert.throws(() => problemsOf({ personHeight: 90 }), /personHeight/);
  assert.deepEqual(problemsOf({ fitHeights: true }).map(p => p.path), ['fitHeights'], 'it takes the height of the person');
});

test('the kitchens, desks and benches a design has are set to the person\'s heights where that is asked, each as near as it goes', () => {
  const onto = (spec: Record<string, unknown>) => projectToScene(made(spec).project)!;
  const change = (scene: EditorScene, spec: Record<string, unknown>) => buildFromSpec(parseDesignSpec({ specVersion: 1, ...spec }), 'p', { offer: PLATFORM_OFFER, onto: scene });
  const plain = onto({ kitchen: [{ unit: 'base' }, { unit: 'drawers' }], storage: [{ piece: 'desk' }] });
  const heights = (built: ReturnType<typeof change>) => built.ok && built.report.wardrobes.map(w => w.height);
  assert.deepEqual(heights(change(plain, { personHeight: 160 })), [75, 86, 86], 'what is there does not move by itself');
  assert.deepEqual(heights(change(plain, { personHeight: 160, fitHeights: true })), [71, 87, 87]);
  const off = change(onto({ personHeight: 160 }), { personHeight: null });
  assert.equal(off.ok && 'person' in off.report, false);
  const washer = change(onto({ kitchen: [{ unit: 'dishwasher' }] }), { personHeight: 150, fitHeights: true });
  assert.deepEqual(heights(washer), [82], 'as near to the person as the dishwasher goes (a worktop at 86), as the editor offers');
});
