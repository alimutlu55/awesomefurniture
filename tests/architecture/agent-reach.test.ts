import '../helpers/install-platform';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PLATFORM_OFFER } from './platform-offer';
import { buildFromSpec } from '../../src/application/spec/build-from-spec';
import { SPEC_STEPS, MAX_SPEC_STEPS } from '../../src/application/spec/spec-steps';
import { NOT_REACHED, agentReach, personCan, reachNames } from '../../src/application/spec/agent-reach';
import { designSpecJsonSchema, parseDesignSpec } from '../../src/infrastructure/serialization/design-spec-codec';
import { platformKnownItems } from '../../src/domain/catalog/known-items';
import { deserializeProject, serializeProject } from '../../src/infrastructure/serialization/project-codec';
import { agentGuide } from '../../src/app/agent-design';
import { readFileSync } from 'node:fs';

/**
 * Agents do what a person does. The steps (spec-steps.ts) run the editor's own commands from a spec; the parity map
 * (agent-reach.ts) holds every tool a person has, every kind of furniture and every feature to a way an agent reaches
 * it, or names it as not reached. NOT_REACHED may only shrink: reach it, never add to it.
 */
const NOT_REACHED_AT_MOST = 29;

const known = platformKnownItems();
const build = (steps: readonly object[], wardrobe: object = { width: 200, height: 240, depth: 60 }) =>
  buildFromSpec(parseDesignSpec({ specVersion: 1, wardrobes: [{ ...wardrobe, steps }] }, known), 'p', { offer: PLATFORM_OFFER });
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
  const schema = designSpecJsonSchema(known) as { properties: Record<string, unknown> };
  const field = (path: string) => path.split('.').reduce<unknown>((at, key) => {
    const node = at as { properties?: Record<string, unknown>; items?: { properties?: Record<string, unknown> } } | undefined;
    return node?.properties?.[key] ?? node?.items?.properties?.[key];
  }, schema);
  const tools = readFileSync('src/app/agent-mcp.ts', 'utf8');
  for (const name of personCan()) for (const way of agentReach(name)) {
    if (way.by === 'spec') assert.ok(field(way.field), `${name}: the spec has no field ${way.field}`);
    if (way.by === 'tool') assert.ok(tools.includes(`name: '${way.tool}'`), `${name}: the server has no tool ${way.tool}`);
  }
  for (const step of SPEC_STEPS) assert.ok(step.tools.length, `${step.key} stands for no tool of a person's`);
  assert.equal(new Set(SPEC_STEPS.map(step => step.key)).size, SPEC_STEPS.length);
});

test('the guide lists every step with its fields, and what agents cannot do yet', () => {
  const guide = agentGuide({ priceEstimates: true, known, limits: PLATFORM_OFFER.limits });
  for (const step of SPEC_STEPS) {
    assert.ok(guide.includes(`- \`${step.key}\`:`), step.key);
    for (const name of Object.keys(step.fields)) assert.ok(guide.split(`- \`${step.key}\`:`)[1]!.split('\n')[0]!.includes('`' + name + '`'), `${step.key}.${name}`);
  }
  assert.match(guide, /What you cannot do yet/);
  assert.match(guide, /Kitchens .* are built in the editor only/);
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
  // The editor's own reason, where its command refuses: a copy goes above its fitting, and there is one there.
  assert.equal(refused([{ do: 'add-fitting', bay: 1, kind: 'drawer' }, { do: 'add-fitting', bay: 1, kind: 'drawer' }, { do: 'duplicate-fitting', bay: 1, fitting: 1 }])[0]!.message, 'No room above or beside this item');
  assert.equal(refused([{ do: 'add-fitting', bay: 1, kind: 'drawer' }, { do: 'remove-fitting', bay: 1, fitting: 2 }])[0]!.path, 'wardrobes[0].steps[1].fitting');
  assert.equal(refused([{ do: 'remove-board', board: 1 }])[0]!.message, 'There is no board there.');
  assert.match(refused([{ do: 'finish', part: 'carcass', decor: 'nope' }])[0]!.message, /not offered here/);
  assert.match(refused([{ do: 'add-fitting', bay: 1, kind: 'drawer', colour: 'red' }])[0]!.message, /takes "bay", "kind"/);
  // The editor's own reason: a door too wide for its leaves.
  assert.match(refused([{ do: 'bays', count: 2 }, { do: 'doors', layout: 'bay' }, { do: 'join-doors', door: '0.0', with: 'right' }])[0]!.message, /needs more than 2 leaves/);
  // A step that changes nothing says so rather than passing silently.
  assert.match(refused([{ do: 'bay-width', bay: 1, width: 60 }])[0]!.message, /Nothing changed/);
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
  assert.equal(serializeProject(one, known), serializeProject(two, known));
  // What steps build is saved and read like any design: no selection of a step's is left in it.
  assert.deepEqual(deserializeProject(serializeProject(one, known), known), one);
});
