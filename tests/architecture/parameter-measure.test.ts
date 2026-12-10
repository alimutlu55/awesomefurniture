import test from 'node:test';
import assert from 'node:assert/strict';
import { PARAMETERS, parameter } from '../../src/domain/construction/parameters';
import { numberField } from '../../src/domain/construction/field-descriptors';
import { BOARD_STOCK_ROLES } from '../../src/domain/make/make-construction';

/** How a value is shown (B56): a board stock thickness in whole millimetres in every unit (D4), everything else a length
 * in the studio's unit. Decided from the board-stock role an entry names (`stock`), not from a list of keys. */
test('measure · the stock thicknesses are the entries saved in whole mm that name a board-stock role', () => {
  const stock = PARAMETERS.filter(p => p.measure === 'stock').map(p => p.key);
  assert.deepEqual(stock, ['endPanelDefaultThickness', 'carcassThickness', 'shelfThickness', 'drawerThickness', 'backThickness']);
  for (const p of PARAMETERS) {
    assert.ok(p.measure === 'length' || p.measure === 'stock', `${p.key}: a measure`);
    if (p.measure === 'stock') assert.ok(p.unit === 'mm' && p.stock && BOARD_STOCK_ROLES.includes(p.stock), `${p.key}: stock is whole mm of a board role`);
    else assert.ok(!p.stock || p.unit !== 'mm', `${p.key}: a mm entry with a stock role is shown as stock`);
  }
  for (const role of BOARD_STOCK_ROLES) assert.ok(PARAMETERS.some(p => p.stock === role), `the ${role} board's stock has a parameter`);
});

test('measure · the kitchen front stays a length: a cm field that follows the length unit today', () => {
  assert.equal(parameter('frontThickness').stock, 'front');
  assert.equal(parameter('frontThickness').measure, 'length');
});

test('measure · the number field carries it, and the only stock fields are the board rows', () => {
  assert.equal(numberField(parameter('carcassThickness')).measure, 'stock');
  assert.equal(numberField(parameter('plinthHeight')).measure, 'length');
  assert.deepEqual(PARAMETERS.filter(p => p.field && p.measure === 'stock').map(p => p.key), ['carcassThickness', 'shelfThickness', 'drawerThickness']);
});
