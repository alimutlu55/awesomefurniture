import test from 'node:test';
import assert from 'node:assert/strict';
import { PARAMETERS } from '../../src/furniture/domain/construction/parameters';
import { PARAMETER_GROUPS, defineParameterGroup, parameterGroup } from '../../src/catalogue/domain/construction/parameter-groups';
import { FITTING_HEIGHT_PARAMETERS } from '../../src/furniture/domain/construction/fitting-size-parameters';
import { STARTING_PARAMETERS } from '../../src/furniture/domain/starting-size-parameters';
import { SIZE_LIMIT_PARAMETERS } from '../../src/furniture/domain/size-limit-parameters';

/** The parameter groups (B56): the sections of a business's form. Every parameter is in one; none is empty. */
test('parameter groups · every parameter names a known group, and every group has a parameter', () => {
  for (const p of PARAMETERS) assert.ok(parameterGroup(p.group), `${p.key}: its group ${p.group} is in PARAMETER_GROUPS`);
  for (const g of PARAMETER_GROUPS) assert.ok(PARAMETERS.some(p => p.group === g.key), `group ${g.key} has no parameter`);
});

test('parameter groups · the old catch-alls are gone', () => {
  for (const old of ['boards', 'kitchen']) assert.equal(parameterGroup(old), undefined, `${old} is not a group`);
});

test('parameter groups · each has a label, help and its own order; the list is in that order', () => {
  const orders = PARAMETER_GROUPS.map(g => g.order);
  assert.deepEqual(orders, [...orders].sort((a, b) => a - b));
  assert.equal(new Set(orders).size, orders.length);
  assert.equal(new Set(PARAMETER_GROUPS.map(g => g.label)).size, PARAMETER_GROUPS.length);
  for (const g of PARAMETER_GROUPS) assert.ok(g.label.trim() && g.help.trim(), `${g.key}: label and help`);
  assert.throws(() => defineParameterGroup({ key: 'nameless', label: ' ', order: 1, help: 'x' }), /label/);
  assert.throws(() => defineParameterGroup({ key: 'helpless', label: 'X', order: 1, help: '' }), /help/);
});

test('parameter groups · the generated parameters take their generator\'s group', () => {
  const groupsOf = (list: readonly { group: string }[]) => [...new Set(list.map(p => p.group))];
  assert.deepEqual(groupsOf(FITTING_HEIGHT_PARAMETERS), ['fittingHeights']);
  assert.deepEqual(groupsOf(STARTING_PARAMETERS), ['startingSizes']);
  assert.deepEqual(groupsOf(SIZE_LIMIT_PARAMETERS), ['sizeLimits']);
  // And nothing else is in those groups.
  const generated = new Set<string>([...FITTING_HEIGHT_PARAMETERS, ...STARTING_PARAMETERS, ...SIZE_LIMIT_PARAMETERS].map(p => p.key));
  for (const p of PARAMETERS) {
    if (['fittingHeights', 'startingSizes', 'sizeLimits'].includes(p.group)) assert.ok(generated.has(p.key), `${p.key} is generated`);
  }
});

test('parameter groups · the membership as built', () => {
  const byGroup = Object.fromEntries(PARAMETER_GROUPS.map(g => [g.key, PARAMETERS.filter(p => p.group === g.key).length]));
  assert.deepEqual(byGroup, {
    // The rail top's rail depth joined the carcass boards: 4. A piece's own top (thickness, two reaches, two edge numbers): 9.
    // The kitchen units: ten, and how high a hood hangs over each of three kinds of hob.
    carcass: 9, backs: 4, base: 2, wallStrips: 3, fronts: 6, interior: 5, kitchenUnits: 13, worktop: 2, stockSheet: 5, corners: 7,
    fittingHeights: FITTING_HEIGHT_PARAMETERS.length, startingSizes: STARTING_PARAMETERS.length, sizeLimits: SIZE_LIMIT_PARAMETERS.length,
  });
  assert.equal(Object.values(byGroup).reduce((a, b) => a + b, 0), PARAMETERS.length);
});
