import type { DrawingInput } from '../../src/furniture/domain/placed-piece';
import { PLATFORM_STUDIO } from '../helpers/platform-catalog';
import assert from 'node:assert/strict';
import { execSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { validateForManufacture } from '../../src/checks/domain/drawings/manufacturing-validation';
import { methodLimits } from '../../src/checks/domain/drawings/manufacturing-rules/method-limits';
import { placePieces } from '../../src/layout/domain/room-pieces';
import { constructionCases } from './construction-cases';
import { alone, goldenWardrobes, welcomeSpaces } from './rule-fixtures';
import { liveCheck, PASSES, passes, sceneWith } from './live-check-fixtures';

/** B32 on the public app (the platform catalog): the live check (D6) is the evaluation, the gate and the release, and
 * all three read a piece's settings against what its methods and hardware can build. */

const wardrobeAt = (plinthHeight?: number) => sceneWith(commands => {
  const added = commands.addCabinet();
  assert.ok(added);
  if (plinthHeight !== undefined) added.state.plinthHeight = plinthHeight;
}).input();

test('platform · a wardrobe at a 3 cm plinth is blocked by its method limit and its drilling clash, in all three', () => {
  const check = liveCheck(wardrobeAt(3), 1);
  const limit = 'W1 Plinth height 3 cm cannot be built on Plinth frame (5 cm or more; 0 for none)';
  assert.ok(check.blockers.includes('manufacturing:method-limit:W1:plinthHeight'), JSON.stringify(check.blockers));
  assert.ok(check.titles.includes(limit));
  assert.ok(check.blockers.some(id => /^drilling:W1:\d+:clash:/.test(id)), 'the plinth rail holes run into each other');
  assert.equal(check.gate, false);
  assert.equal(check.ready, false, 'no drawing set is issued for a piece the gate refuses');
  assert.ok(check.release.includes(limit), JSON.stringify(check.release));
  assert.ok(check.release.some(message => /^W1 Plinth rail: two holes run into each other/.test(message)), 'the drilling clash is BLOCKING on the check sheet');
});

for (const [name, value] of [['no plinth (0)', 0], ['the default plinth', undefined]] as const) {
  test(`platform · a wardrobe at ${name} passes all three`, () => {
    assert.deepEqual(passes(liveCheck(wardrobeAt(value), 1)), PASSES);
  });
}

test('platform · a kitchen run of three base units passes all three', () => {
  const { input } = sceneWith(commands => { for (let i = 0; i < 3; i++) assert.ok(commands.addKitchenUnit('base')); });
  for (const piece of [1, 2, 3]) assert.deepEqual(passes(liveCheck(input(), piece)), PASSES, `piece ${piece}`);
});


// The golden and welcome designs, every kitchen unit and preset, every shape and Auto design from 60 to 300 cm.
test('platform · every sound design keeps every setting inside its method limits', () => {
  const inputs: [string, DrawingInput][] = [
    ...goldenWardrobes().map(([name, design]): [string, DrawingInput] => ['golden ' + name, alone(design)]),
    ...welcomeSpaces().map(([name, input]): [string, DrawingInput] => ['welcome ' + name, input]),
    ...constructionCases.map(([name, design]): [string, DrawingInput] => [name, alone(design)]),
  ];
  for (const [name, input] of inputs) {
    assert.deepEqual(methodLimits(PLATFORM_STUDIO, input, placePieces(PLATFORM_STUDIO, input)), [], name);
    assert.deepEqual(validateForManufacture(PLATFORM_STUDIO, input).findings.filter(f => f.id.startsWith('method-limit:')), [], name);
  }
});

test('one source · the breach text is built once, in methodLimitBreach', () => {
  const files = execSync('git ls-files src', { encoding: 'utf8' }).split('\n').filter(file => /\.(ts|js)$/.test(file));
  const building = files.filter(file => /`[^`]*cannot be built on \$\{/.test(readFileSync(file, 'utf8')));
  assert.deepEqual(building, ['src/furniture/domain/construction/parameter-limits.ts']);
});
